"""Auth API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()

@router.get("/api/auth/smtp-config-status")
def smtp_config_status():
    cfg = smtp_config()
    provider = mail_provider()
    configured = smtp_ready() if provider == "smtp" else brevo_ready() if provider == "brevo" else sendgrid_ready() if provider == "sendgrid" else mailjet_ready() if provider == "mailjet" else elasticemail_ready() if provider == "elasticemail" else False
    return {
        "provider": provider,
        "configured": configured,
        "smtpConfigured": smtp_ready(),
        "brevoConfigured": brevo_ready(),
        "sendgridConfigured": sendgrid_ready(),
        "mailjetConfigured": mailjet_ready(),
        "elasticEmailConfigured": elasticemail_ready(),
        "server": cfg["server"],
        "port": cfg["port"],
        "useTLS": cfg["use_tls"],
        "useSSL": cfg["use_ssl"],
        "username": cfg["username"],
        "passwordSet": bool(cfg["password"]) and cfg["password"] not in EMAIL_PLACEHOLDERS,
        "defaultSender": cfg["default_sender"],
    }

@router.post("/api/auth/register")
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    ensure_applicant_portal_open(db, "registrationOpen")
    service_number = payload.serviceNumber.strip()
    email = str(payload.email).strip().lower()
    password = (payload.password or "").strip()
    confirm_password = (payload.confirmPassword or password).strip()
    if not service_number:
        raise HTTPException(status_code=400, detail="Service number is required.")
    if not password:
        raise HTTPException(status_code=400, detail="Password is required for applicant login.")
    if password != confirm_password:
        raise HTTPException(status_code=400, detail="Passwords do not match. Please re-enter your password.")
    if len(password) < 8:
        raise HTTPException(status_code=400, detail="Applicant password must be at least 8 characters long.")
    if not password_is_strong(password):
        raise HTTPException(status_code=400, detail="Applicant password must contain upper case, lower case, and a number.")
    is_nok_claim = str(payload.personnelType or "").strip() == "Next of Kin / Deceased Personnel"
    listed = db.query(RetirementSignal).filter(RetirementSignal.service_number == service_number).first()
    if is_nok_claim:
        if not listed or str(listed.category or "").strip() != "Deceased Personnel":
            audit(db, "APPLICANT", service_number, "Blocked NOK account creation - deceased service number not on PMG deceased personnel signal list", "user", None, service_number)
            db.commit()
            raise HTTPException(status_code=403, detail="Deceased personnel service number not found on PMG Deceased Personnel Signal List. Please contact 051 PMG for verification before proceeding.")
    else:
        if not listed or str(listed.category or "").strip() == "Deceased Personnel":
            audit(db, "APPLICANT", service_number, "Blocked account creation - service number not on PMG retirement signal list", "user", None, service_number)
            db.commit()
            raise HTTPException(status_code=403, detail="Service number not found on PMG Retirement Signal List. Please confirm your service number or contact 051 PMG.")
    existing_service = db.query(User).filter(User.service_number == service_number).first()
    if existing_service:
        raise HTTPException(status_code=409, detail="This service number already has an applicant account. Please login instead.")
    existing_email = db.query(User).filter(User.email == email).first()
    if existing_email:
        raise HTTPException(status_code=409, detail="Email address already exists. Use another email or login to your existing account.")
    user = User(
        service_number=service_number,
        email=email,
        password=hash_password(password),
        authority_type=payload.authorityType,
        signal_authority=payload.signalAuthority,
        personnel_type=payload.personnelType,
        is_verified=False,
    )
    db.add(user)
    db.commit(); db.refresh(user)
    demo_link = send_applicant_verification_email(db, user, request, "Applicant verification email sent after registration")
    if mail_provider() == "demo":
        return {
            "message": "Account created successfully. Demo verification mode is active. Use the verification link shown on the next page to verify before login.",
            "email": user.email,
            "mailSent": False,
            "demoMode": True,
            "verificationToken": user.verification_token,
            "verificationLink": demo_link,
        }
    return {"message": "Account created successfully. A real verification link has been sent to your email. Please verify before login.", "email": user.email, "mailSent": True}

@router.get("/verify-email")
def verify_email_from_link(token: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.verification_token == token).first()
    if not user:
        return RedirectResponse(url="/verify-email?status=invalid")
    if user.verification_sent_at and datetime.utcnow() - user.verification_sent_at > timedelta(hours=24):
        audit(db, "APPLICANT", user.service_number, "Expired email verification link attempted", "user", user.id, user.email)
        db.commit()
        return RedirectResponse(url="/verify-email?status=expired")
    user.is_verified = True
    user.verification_token = None
    db.commit()
    audit(db, "APPLICANT", user.service_number, "Applicant email verified", "user", user.id, user.email)
    db.commit()
    return RedirectResponse(url="/verify-email?status=success")

@router.post("/api/auth/verify-email")
def verify_email(payload: VerifyRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.verification_token == payload.token).first()
    if not user:
        raise HTTPException(status_code=400, detail="Invalid verification token")
    if user.verification_sent_at and datetime.utcnow() - user.verification_sent_at > timedelta(hours=24):
        audit(db, "APPLICANT", user.service_number, "Expired email verification token attempted", "user", user.id, user.email)
        db.commit()
        raise HTTPException(status_code=400, detail="Verification link has expired. Please request a new verification email.")
    user.is_verified = True
    user.verification_token = None
    db.commit()
    audit(db, "APPLICANT", user.service_number, "Applicant email verified", "user", user.id, user.email)
    db.commit()
    return {"message": "Email verified successfully. You can now login."}

@router.post("/api/auth/resend-verification")
def resend_verification(payload: ResendVerificationRequest, request: Request, db: Session = Depends(get_db)):
    query = db.query(User).filter(User.email == str(payload.email).strip().lower())
    if payload.serviceNumber:
        query = query.filter(User.service_number == payload.serviceNumber.strip())
    user = query.first()
    # Neutral response prevents email/account enumeration.
    neutral = {"message": "If the account exists and is not verified, a new verification email has been sent."}
    if not user:
        audit(db, "APPLICANT", str(payload.email), "Verification resend requested for unknown email", "user", None, client_ip(request))
        db.commit()
        return neutral
    if user.is_verified:
        return {"message": "This email is already verified. Please login."}
    if user.verification_sent_at and datetime.utcnow() - user.verification_sent_at < timedelta(minutes=2):
        raise HTTPException(status_code=429, detail="Please wait at least 2 minutes before requesting another verification email.")
    demo_link = send_applicant_verification_email(db, user, request, "Applicant verification email resent")
    if mail_provider() == "demo":
        return {
            "message": "Demo verification mode is active. Use the verification link shown below to verify your account.",
            "demoMode": True,
            "verificationToken": user.verification_token,
            "verificationLink": demo_link,
        }
    return neutral

@router.post("/api/auth/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    ensure_applicant_portal_open(db, "loginOpen")
    user = db.query(User).filter(User.service_number == payload.serviceNumber.strip(), User.email == str(payload.email).strip().lower()).first()
    if not user:
        raise HTTPException(status_code=404, detail="No applicant account found with the provided service number and email.")
    if not bool(getattr(user, "is_active", True)):
        raise HTTPException(status_code=403, detail="This applicant account has been disabled by PMG Admin")
    if not getattr(user, "password", ""):
        raise HTTPException(status_code=403, detail="This applicant account does not have a password yet. Please contact PMG or recreate the account if permitted.")
    assert_applicant_not_locked(user)
    if not verify_password(user.password, payload.password):
        record_applicant_login_failure(db, user, request)
        raise HTTPException(status_code=401, detail="Incorrect password. Please try again.")
    reset_applicant_login_failures(user)
    if not user.is_verified:
        raise HTTPException(status_code=403, detail="Please verify your email before login")
    user.auth_token = secrets.token_urlsafe(32)
    user.last_login_at = datetime.utcnow()
    user.last_login_ip = client_ip(request)
    audit(db, "APPLICANT", user.service_number, "Applicant login", "user", user.id, user.last_login_ip)
    db.commit()
    return {"access_token": user.auth_token, "token_type": "bearer", "user": serialize_user(user)}

@router.get("/api/me")
def me(user: User = Depends(get_current_user)):
    return {"user": serialize_user(user)}


