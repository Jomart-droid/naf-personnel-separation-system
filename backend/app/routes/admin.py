"""Admin API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()


DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100

def _page_values(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, max_page_size: int = MAX_PAGE_SIZE):
    page = max(1, int(page or 1))
    page_size = min(max(1, int(page_size or DEFAULT_PAGE_SIZE)), max_page_size)
    return page, page_size

def _pagination_meta(page: int, page_size: int, total: int):
    return {"page": page, "pageSize": page_size, "total": total, "pages": max(1, (total + page_size - 1) // page_size)}

def _paginate_items(items, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, max_page_size: int = MAX_PAGE_SIZE):
    page, page_size = _page_values(page, page_size, max_page_size)
    total = len(items)
    start = (page - 1) * page_size
    return items[start:start + page_size], _pagination_meta(page, page_size, total)

def _paginate_query(query, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, max_page_size: int = MAX_PAGE_SIZE):
    page, page_size = _page_values(page, page_size, max_page_size)
    total = query.count()
    rows = query.offset((page - 1) * page_size).limit(page_size).all()
    return rows, _pagination_meta(page, page_size, total)

@router.get("/api/admin/queries")
def staff_query_inbox(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    rows, meta = _paginate_query(db.query(QueryTicket).order_by(QueryTicket.created_at.desc()), page, page_size)
    return {"queries": [serialize_query(r) for r in rows], "pagination": meta}

@router.post("/api/admin/queries/{query_id}/decision")
def staff_query_decision(query_id: int, payload: QueryDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    ticket = db.query(QueryTicket).filter(QueryTicket.id == query_id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Query not found")
    app_row = get_application_or_404(ticket.application_id, db)
    if payload.decision == "Resolve":
        ticket.status = "Resolved"
        ticket.resolved_at = datetime.utcnow()
        app_row.status = "Submitted"
        app_row.pmg_status = "Pending Review"
        message = "Query resolved by PMG"
    else:
        ticket.status = "Pending Applicant Response"
        if payload.note:
            ticket.message = payload.note
        app_row.status = "Query Raised"
        app_row.pmg_status = "Returned with Query"
        message = "Query rejected and returned to applicant"
    touch_application(app_row)
    audit(db, staff.role, staff.display_name, "Decided PMG query", "query_ticket", ticket.id, message)
    db.commit()
    return {"message": message, "query": serialize_query(ticket), "application": build_application(app_row, db)}


def application_is_editable(row: Application) -> bool:
    """Applicant may edit drafts and rejected applications."""
    if str(getattr(row, "status", "") or "").lower() == "rejected" or getattr(row, "rejected_at", None):
        return True
    locked_statuses = {
        "Under PMG Review",
        "Form 9B Generated",
        "Released to Applicant",
        "Applicant Approved",
        "Final Approved",
        "Sent to PAG",
        "Sent to PIG",
    }
    return (row.pmg_status or "") not in locked_statuses and (row.form9b_status or "Pending") in {
        "Pending",
        "Draft",
        "Available",
        "Not Started",
        "",
    }

@router.post("/api/admin/login")
def staff_login(payload: StaffLoginRequest, request: Request, db: Session = Depends(get_db)):
    seed_staff(db)
    ip = client_ip(request)
    username = payload.username.lower().strip()
    staff = db.query(StaffUser).filter(StaffUser.username == username).first()
    if not staff:
        raise HTTPException(status_code=401, detail="Invalid staff login details")
    if not bool(getattr(staff, "is_active", True)):
        audit(db, "SYSTEM", "Security", "Inactive staff login blocked", "staff_user", staff.id, f"{username} from {ip}")
        db.commit()
        raise HTTPException(status_code=403, detail="This staff account has been disabled by PMG Admin")
    assert_not_locked(staff)
    if not verify_password(staff.password, payload.password):
        staff.failed_login_count = int(getattr(staff, "failed_login_count", 0) or 0) + 1
        details = f"Failed login for {username} from {ip}"
        if staff.failed_login_count >= 5:
            staff.locked_until = datetime.utcnow() + timedelta(minutes=15)
            details += " - account locked for 15 minutes"
        audit(db, "SYSTEM", "Security", "Failed staff login", "staff_user", staff.id, details)
        db.commit()
        raise HTTPException(status_code=401, detail="Invalid staff login details")
    if not staff.password.startswith("pbkdf2_sha256$"):
        staff.password = hash_password(payload.password)
    staff.failed_login_count = 0
    staff.locked_until = None
    staff.auth_token = secrets.token_urlsafe(32)
    staff.last_login_at = datetime.utcnow()
    staff.last_login_ip = ip
    audit(db, staff.role, staff.display_name, "Staff login", "staff_user", staff.id, ip)
    db.commit()
    return {"access_token": staff.auth_token, "token_type": "bearer", "staff": serialize_staff(staff)}

@router.get("/api/admin/me")
def staff_me(staff: StaffUser = Depends(get_current_staff)):
    return {"staff": serialize_staff(staff)}


@router.get("/api/admin/pmg-users")
def list_pmg_users(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows, meta = _paginate_query(db.query(StaffUser).filter(StaffUser.role == "PMG").order_by(StaffUser.created_at.desc()), page, page_size)
    audit(db, staff.role, staff.display_name, "Viewed PMG staff users", "staff_user", staff.id, f"PMG Admin opened staff management page {meta['page']}")
    db.commit()
    return {"users": [serialize_staff(r) for r in rows], "pagination": meta}

@router.post("/api/admin/pmg-users")
def create_pmg_user(payload: StaffCreateRequest, request: Request, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    name = payload.name.strip()
    service_number = payload.serviceNumber.strip()
    rank = payload.rank.strip()
    username = (payload.username or service_number).lower().strip()
    password = payload.password
    if not name or not service_number or not rank or not username:
        raise HTTPException(status_code=400, detail="Name, service number, rank and username are required")
    if len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"[0-9]", password):
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters and include letters and numbers")
    if db.query(StaffUser).filter(or_(StaffUser.username == username, StaffUser.service_number == service_number)).first():
        raise HTTPException(status_code=400, detail="A staff user with this username or service number already exists")
    new_staff = StaffUser(username=username, password=hash_password(password), role="PMG", display_name=name, service_number=service_number, rank=rank, pmg_role=payload.pmgRole, is_active=True, force_password_change=True)
    db.add(new_staff)
    db.flush()
    audit(db, staff.role, staff.display_name, "Created PMG staff user", "staff_user", new_staff.id, f"Created {payload.pmgRole} account for {rank} {name} ({service_number}) from {client_ip(request)}")
    db.commit(); db.refresh(new_staff)
    return {"message": f"PMG {payload.pmgRole.lower()} account created", "user": serialize_staff(new_staff)}


def _count_active_pmg_admins(db: Session) -> int:
    return db.query(StaffUser).filter(StaffUser.role == "PMG", StaffUser.pmg_role == "ADMIN", StaffUser.is_active == True).count()

def _protected_staff_change(db: Session, current_staff: StaffUser, target_staff: StaffUser, payload: Optional[PmgStaffUpdateRequest] = None, deleting: bool = False):
    if target_staff.role != "PMG":
        raise HTTPException(status_code=404, detail="PMG staff user not found")
    if deleting and target_staff.id == current_staff.id:
        raise HTTPException(status_code=400, detail="You cannot delete your own active admin account")
    incoming_role = payload.pmgRole if payload and payload.pmgRole is not None else target_staff.pmg_role
    incoming_active = payload.isActive if payload and payload.isActive is not None else bool(target_staff.is_active)
    if target_staff.pmg_role == "ADMIN":
        active_admins = _count_active_pmg_admins(db)
        would_remove_admin = deleting or incoming_role != "ADMIN" or incoming_active is False
        if would_remove_admin and active_admins <= 1 and bool(target_staff.is_active):
            raise HTTPException(status_code=400, detail="Action blocked: the system must always keep at least one active PMG Admin")

@router.put("/api/admin/pmg-users/{user_id}")
def update_pmg_user(user_id: int, payload: PmgStaffUpdateRequest, request: Request, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    target = db.query(StaffUser).filter(StaffUser.id == user_id, StaffUser.role == "PMG").first()
    if not target:
        raise HTTPException(status_code=404, detail="PMG staff user not found")
    _protected_staff_change(db, staff, target, payload)
    changes = []
    if payload.name is not None:
        name = payload.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Name cannot be empty")
        if target.display_name != name:
            changes.append(f"name: {target.display_name} -> {name}")
            target.display_name = name
    if payload.serviceNumber is not None:
        svc = payload.serviceNumber.strip()
        if not svc:
            raise HTTPException(status_code=400, detail="Service number cannot be empty")
        existing = db.query(StaffUser).filter(StaffUser.service_number == svc, StaffUser.id != target.id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another staff user already uses this service number")
        if target.service_number != svc:
            changes.append(f"service number: {target.service_number} -> {svc}")
            target.service_number = svc
    if payload.rank is not None:
        rank = payload.rank.strip()
        if not rank:
            raise HTTPException(status_code=400, detail="Rank cannot be empty")
        if target.rank != rank:
            changes.append(f"rank: {target.rank} -> {rank}")
            target.rank = rank
    if payload.username is not None:
        username = payload.username.lower().strip()
        if not username:
            raise HTTPException(status_code=400, detail="Username cannot be empty")
        existing = db.query(StaffUser).filter(StaffUser.username == username, StaffUser.id != target.id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another staff user already uses this username")
        if target.username != username:
            changes.append(f"username: {target.username} -> {username}")
            target.username = username
    if payload.pmgRole is not None and target.pmg_role != payload.pmgRole:
        changes.append(f"role: {target.pmg_role} -> {payload.pmgRole}")
        target.pmg_role = payload.pmgRole
    if payload.isActive is not None and bool(target.is_active) != bool(payload.isActive):
        changes.append(f"active: {bool(target.is_active)} -> {bool(payload.isActive)}")
        target.is_active = bool(payload.isActive)
        if not target.is_active:
            target.auth_token = None
    if not changes:
        return {"message": "No staff user changes were made", "user": serialize_staff(target)}
    audit(db, staff.role, staff.display_name, "Updated PMG staff user", "staff_user", target.id, f"{target.rank} {target.display_name}: " + "; ".join(changes) + f" from {client_ip(request)}")
    db.commit(); db.refresh(target)
    return {"message": "Staff user updated", "user": serialize_staff(target)}

@router.post("/api/admin/pmg-users/{user_id}/reset-password")
def reset_pmg_user_password(user_id: int, payload: PmgStaffPasswordResetRequest, request: Request, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    target = db.query(StaffUser).filter(StaffUser.id == user_id, StaffUser.role == "PMG").first()
    if not target:
        raise HTTPException(status_code=404, detail="PMG staff user not found")
    if not password_is_strong(payload.password):
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters and include uppercase, lowercase and a number")
    target.password = hash_password(payload.password)
    target.auth_token = None
    target.failed_login_count = 0
    target.locked_until = None
    audit(db, staff.role, staff.display_name, "Reset PMG staff password", "staff_user", target.id, f"Password reset for {target.rank} {target.display_name} ({target.service_number}) from {client_ip(request)}")
    db.commit(); db.refresh(target)
    return {"message": "Staff password reset. User must login again.", "user": serialize_staff(target)}

@router.delete("/api/admin/pmg-users/{user_id}")
def delete_pmg_user(user_id: int, request: Request, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    target = db.query(StaffUser).filter(StaffUser.id == user_id, StaffUser.role == "PMG").first()
    if not target:
        raise HTTPException(status_code=404, detail="PMG staff user not found")
    _protected_staff_change(db, staff, target, deleting=True)
    details = f"Deleted {target.pmg_role} account: {target.rank} {target.display_name} ({target.service_number}) username @{target.username} from {client_ip(request)}"
    db.delete(target)
    audit(db, staff.role, staff.display_name, "Deleted PMG staff user", "staff_user", user_id, details)
    db.commit()
    return {"message": "Staff user deleted"}

@router.get("/api/admin/personnel")
def list_personnel(search: Optional[str] = None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    query = db.query(PersonnelMaster)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(or_(PersonnelMaster.full_name.ilike(term), PersonnelMaster.service_number.ilike(term), PersonnelMaster.rank.ilike(term), PersonnelMaster.unit.ilike(term)))
    rows, meta = _paginate_query(query.order_by(PersonnelMaster.updated_at.desc()), page, page_size)
    return {"personnel": [serialize_master(r) for r in rows], "pagination": meta}

@router.post("/api/admin/personnel")
def create_personnel(payload: PersonnelMasterRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    raw_payload = payload.model_dump()
    full_name = raw_payload.get("fullName", "")
    service_number = raw_payload.get("serviceNumber", "")
    rank = raw_payload.get("rankOnRetirement") or raw_payload.get("rank") or ""
    unit = raw_payload.get("lastUnit") or raw_payload.get("unit") or ""
    afs = raw_payload.get("afs") or raw_payload.get("tradeCategoryAndDate") or raw_payload.get("tradeCategory") or ""
    dob = raw_payload.get("dateOfBirth") or ""
    enlistment = raw_payload.get("dateOfEnlistmentReenlistment") or raw_payload.get("dateOfEnlistment") or ""
    promotion = raw_payload.get("dateOfLastPromotion") or ""
    trade = raw_payload.get("tradeCategoryAndDate") or raw_payload.get("tradeCategory") or ""
    reason = raw_payload.get("reasonAndTypeOfRetirement") or raw_payload.get("reasonTypeRetirement") or ""
    if not full_name or not service_number:
        raise HTTPException(status_code=400, detail="Full name and service number are required")
    row = db.query(PersonnelMaster).filter(PersonnelMaster.service_number == service_number).first()
    if row:
        row.full_name = full_name
        row.rank = rank
        row.unit = unit
        row.afs = afs
        row.date_of_birth = dob
        row.state_of_origin = raw_payload.get("stateOfOrigin") or ""
        row.date_of_enlistment = enlistment
        row.date_of_last_promotion = promotion
        row.trade_category = trade
        row.authority_for_retirement = raw_payload.get("authorityForRetirement") or ""
        row.reason_type_retirement = reason
        row.master_payload = json.dumps(raw_payload)
        touch_application(row)
    else:
        row = PersonnelMaster(full_name=full_name, service_number=service_number, rank=rank, unit=unit, afs=afs, date_of_birth=dob, state_of_origin=raw_payload.get("stateOfOrigin") or "", date_of_enlistment=enlistment, date_of_last_promotion=promotion, trade_category=trade, authority_for_retirement=raw_payload.get("authorityForRetirement") or "", reason_type_retirement=reason, master_payload=json.dumps(raw_payload))
        db.add(row)
    db.commit(); db.refresh(row)
    return {"message": "Form 9B master registry record saved by PMG", "personnel": serialize_master(row)}



RETIREMENT_SIGNAL_CATEGORIES = {"Officers", "Airmen/Airwomen", "Deceased Personnel"}

def clean_signal_category(category: Optional[str]) -> str:
    value = (category or "Officers").strip()
    if value not in RETIREMENT_SIGNAL_CATEGORIES:
        raise HTTPException(status_code=400, detail="Category must be Officers, Airmen/Airwomen, or Deceased Personnel")
    return value

@router.get("/api/admin/retirement-signals")
def list_retirement_signals(category: Optional[str] = None, rank: Optional[str] = None, search: Optional[str] = None, source: Optional[str] = None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    query = db.query(RetirementSignal)
    if category and category != "all":
        query = query.filter(RetirementSignal.category == category)
    if rank and rank != "all":
        query = query.filter(RetirementSignal.rank == rank)
    if source and source != "all":
        query = query.filter(RetirementSignal.source == source)
    if search:
        term = f"%{search.strip()}%"
        query = query.filter(or_(RetirementSignal.full_name.ilike(term), RetirementSignal.service_number.ilike(term), RetirementSignal.signal_reference.ilike(term)))
    rows, meta = _paginate_query(query.order_by(RetirementSignal.category.asc(), RetirementSignal.created_at.desc()), page, page_size)
    return {"signals": [serialize_signal(r) for r in rows], "pagination": meta}

@router.post("/api/admin/retirement-signals")
def save_retirement_signal(payload: RetirementSignalRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    svc = payload.serviceNumber.strip().upper()
    category = clean_signal_category(payload.category)
    if not payload.fullName.strip() or not svc:
        raise HTTPException(status_code=400, detail="Full name and service number are required")
    row = db.query(RetirementSignal).filter(RetirementSignal.service_number == svc).first()
    signal_was_new = False
    if row:
        row.full_name = payload.fullName.strip(); row.signal_reference = payload.signalReference or ""; row.rank = payload.rank or ""; row.category = category; row.retirement_date = payload.retirementDate or ""; row.note = payload.note or ""
    else:
        signal_was_new = True
        row = RetirementSignal(full_name=payload.fullName.strip(), service_number=svc, signal_reference=payload.signalReference or "", rank=payload.rank or "", category=category, retirement_date=payload.retirementDate or "", note=payload.note or "", source="manual", created_by=staff.display_name)
        db.add(row)
        db.flush()
    registry_row, registry_created = sync_retirement_signal_to_form9b_registry(db, row, staff.display_name)
    audit(db, staff.role, staff.display_name, "Saved retirement signal personnel", "retirement_signal", row.id if not signal_was_new else None, f"{svc}; Form 9B registry {'created' if registry_created else 'updated'}")
    db.commit(); db.refresh(row); db.refresh(registry_row)
    return {"message": f"Retirement signal personnel saved and Form 9B registry {'created' if registry_created else 'updated'}", "signal": serialize_signal(row), "form9bRegistry": serialize_master(registry_row), "registryCreated": registry_created}

@router.put("/api/admin/retirement-signals/{signal_id}")
def update_retirement_signal(signal_id: int, payload: RetirementSignalRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(RetirementSignal).filter(RetirementSignal.id == signal_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Retirement signal record not found")
    svc = payload.serviceNumber.strip().upper()
    if not payload.fullName.strip() or not svc:
        raise HTTPException(status_code=400, detail="Full name and service number are required")
    duplicate = db.query(RetirementSignal).filter(RetirementSignal.service_number == svc, RetirementSignal.id != signal_id).first()
    if duplicate:
        raise HTTPException(status_code=400, detail="Another retiree already has this service number")
    row.full_name = payload.fullName.strip(); row.service_number = svc; row.signal_reference = payload.signalReference or ""; row.rank = payload.rank or ""; row.category = clean_signal_category(payload.category); row.retirement_date = payload.retirementDate or ""; row.note = payload.note or ""
    registry_row, registry_created = sync_retirement_signal_to_form9b_registry(db, row, staff.display_name)
    audit(db, staff.role, staff.display_name, "Updated retirement signal personnel", "retirement_signal", row.id, f"{svc}; Form 9B registry {'created' if registry_created else 'updated'}")
    db.commit(); db.refresh(row); db.refresh(registry_row)
    return {"message": f"Retirement signal personnel updated and Form 9B registry {'created' if registry_created else 'updated'}", "signal": serialize_signal(row), "form9bRegistry": serialize_master(registry_row), "registryCreated": registry_created}

@router.delete("/api/admin/retirement-signals/{signal_id}")
def delete_retirement_signal(signal_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(RetirementSignal).filter(RetirementSignal.id == signal_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Retirement signal record not found")
    svc = row.service_number
    db.delete(row)
    audit(db, staff.role, staff.display_name, "Deleted retirement signal personnel", "retirement_signal", signal_id, svc)
    db.commit()
    return {"message": "Retirement signal personnel deleted"}

@router.get("/api/admin/retirement-signals/template.csv")
def retirement_signal_template(staff: StaffUser = Depends(get_current_staff)):
    require_role(staff, "PMG")
    csv_text = "service_number,rank,full_name,signal_reference,retirement_date,note\nNAF12345,Flt Lt,Example Officer,NAF/PMG/RET/2026/001,2026-08-01,Optional note\n"
    return Response(content=csv_text, media_type="text/csv", headers={"Content-Disposition": "attachment; filename=retirement_signal_template.csv"})

@router.post("/api/admin/retirement-signals/import")
def import_retirement_signals(payload: RetirementSignalImportRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    category = clean_signal_category(payload.category)
    batch = f"SIG-{datetime.utcnow().strftime('%Y%m%d%H%M%S')}-{secrets.token_hex(3).upper()}"
    text = (payload.csvText or "").lstrip("\ufeff").strip()
    if not text:
        raise HTTPException(status_code=400, detail="CSV file is empty")
    reader = csv.DictReader(StringIO(text))
    required = {"service_number", "full_name"}
    fields = {f.strip().lower() for f in (reader.fieldnames or [])}
    if not required.issubset(fields):
        raise HTTPException(status_code=400, detail="CSV must include service_number and full_name columns")
    imported, updated, duplicates, invalid = 0, 0, 0, []
    registry_created, registry_updated = 0, 0
    for index, raw in enumerate(reader, start=2):
        row = {str(k).strip().lower(): (v or '').strip() for k, v in raw.items() if k is not None}
        svc = row.get('service_number', '').upper()
        name = row.get('full_name', '')
        if not svc or not name:
            invalid.append({"row": index, "reason": "Missing service_number or full_name"})
            continue
        existing = db.query(RetirementSignal).filter(RetirementSignal.service_number == svc).first()
        if existing:
            existing.full_name = name; existing.rank = row.get('rank', existing.rank or ''); existing.signal_reference = row.get('signal_reference', existing.signal_reference or ''); existing.retirement_date = row.get('retirement_date', existing.retirement_date or ''); existing.note = row.get('note', existing.note or ''); existing.category = category; existing.source = 'csv'; existing.import_batch = batch
            db.flush()
            _, was_created = sync_retirement_signal_to_form9b_registry(db, existing, staff.display_name)
            if was_created:
                registry_created += 1
            else:
                registry_updated += 1
            updated += 1
        else:
            signal = RetirementSignal(full_name=name, service_number=svc, signal_reference=row.get('signal_reference', ''), rank=row.get('rank', ''), category=category, retirement_date=row.get('retirement_date', ''), note=row.get('note', ''), source='csv', import_batch=batch, created_by=staff.display_name)
            db.add(signal)
            db.flush()
            _, was_created = sync_retirement_signal_to_form9b_registry(db, signal, staff.display_name)
            if was_created:
                registry_created += 1
            else:
                registry_updated += 1
            imported += 1
    total = imported + updated + len(invalid)
    audit(db, staff.role, staff.display_name, "Imported retirement signal CSV", "retirement_signal", None, f"batch={batch}; category={category}; imported={imported}; updated={updated}; registry_created={registry_created}; registry_updated={registry_updated}; invalid={len(invalid)}")
    db.commit()
    return {"message": f"CSV import completed: {imported} new signals, {updated} updated signals, {registry_created} Form 9B registry drafts created, {registry_updated} registry drafts updated, {len(invalid)} invalid", "summary": {"batch": batch, "category": category, "imported": imported, "updated": updated, "registryCreated": registry_created, "registryUpdated": registry_updated, "invalid": invalid, "totalRowsRead": total}}

@router.post("/api/admin/retirement-signals/sync-form9b-registry")
def sync_retirement_signals_registry(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    summary = sync_all_retirement_signals_to_form9b_registry(db, staff.display_name)
    audit(db, staff.role, staff.display_name, "Synced retirement signals to Form 9B registry", "retirement_signal", None, f"created={summary['created']}; updated={summary['updated']}; skipped={summary['skipped']}")
    db.commit()
    return {"message": f"Form 9B registry sync completed: {summary['created']} created, {summary['updated']} updated, {summary['skipped']} skipped", "summary": summary}

@router.get("/api/admin/audit-logs")
def audit_logs(
    page: int = 1,
    per_page: int = 20,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    staff: StaffUser = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    require_pmg_admin(staff)
    page = max(1, page or 1)
    per_page = min(max(1, per_page or 20), 100)
    query = db.query(AuditLog)

    def parse_date(value: Optional[str], end_of_day: bool = False):
        if not value:
            return None
        value = value.strip()
        try:
            dt = datetime.fromisoformat(value)
        except ValueError:
            try:
                dt = datetime.strptime(value, "%Y-%m-%d")
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
        if end_of_day and len(value) == 10:
            dt = dt + timedelta(days=1) - timedelta(microseconds=1)
        return dt

    start_dt = parse_date(from_date)
    end_dt = parse_date(to_date, end_of_day=True)
    if start_dt:
        query = query.filter(AuditLog.created_at >= start_dt)
    if end_dt:
        query = query.filter(AuditLog.created_at <= end_dt)

    total = query.count()
    rows = query.order_by(AuditLog.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return {
        "logs": [serialize_audit(r) for r in rows],
        "page": page,
        "perPage": per_page,
        "total": total,
        "totalPages": max(1, (total + per_page - 1) // per_page),
        "fromDate": from_date or "",
        "toDate": to_date or "",
    }

@router.get("/api/admin/settings")
def get_settings(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role == "PMG":
        require_pmg_admin(staff)
    row = db.query(RoleSetting).filter(RoleSetting.role == staff.role).first()
    settings = json.loads(row.settings_json or "{}") if row else {}
    return {"role": staff.role, "settings": settings, "systemControls": get_system_controls(db) if staff.role == "PMG" else None}

@router.post("/api/admin/settings")
def save_settings(payload: SettingsRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role == "PMG":
        require_pmg_admin(staff)
    row = db.query(RoleSetting).filter(RoleSetting.role == staff.role).first()
    if not row:
        row = RoleSetting(role=staff.role, settings_json=json.dumps(payload.settings or {})); db.add(row)
    else:
        row.settings_json = json.dumps(payload.settings or {}); touch_application(row)
    audit(db, staff.role, staff.display_name, "Updated personal role settings", "settings", None, staff.role)
    db.commit()
    return {"message": "Settings saved", "role": staff.role, "settings": payload.settings or {}}


@router.get("/api/admin/certifying-officer")
def get_certifying_officer(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role not in ["PMG", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Only PMG/Admin can view the certifying officer profile")
    return get_certifying_officer_profiles(db)

@router.put("/api/admin/certifying-officer")
def update_certifying_officer(payload: SettingsRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role == "PMG":
        require_pmg_admin(staff)
    elif staff.role != "ADMIN":
        raise HTTPException(status_code=403, detail="Only PMG Admin or Super Admin can update the certifying officer profile")
    old = get_certifying_officer_profile(db)
    profile = save_certifying_officer_profile(db, payload.settings or {}, f"{staff.rank or ''} {staff.display_name}".strip())
    audit(db, staff.role, staff.display_name, "Saved Certifying Officer profile", "settings", None, f"Old active: {old.get('rank','')} {old.get('name','')} | Saved/active: {profile.get('rank','')} {profile.get('name','')}")
    db.commit()
    bundle = get_certifying_officer_profiles(db)
    return {"message": "Certifying Officer profile saved and made active for new documents.", "profile": bundle.get("profile"), "profiles": bundle.get("profiles", []), "activeId": bundle.get("activeId", "") }

@router.post("/api/admin/change-password")
def change_staff_password(payload: ChangePasswordRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if not verify_password(staff.password, payload.currentPassword):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if payload.newPassword != payload.confirmPassword:
        raise HTTPException(status_code=400, detail="New password and confirmation do not match")
    if not password_is_strong(payload.newPassword.strip()):
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters and include uppercase, lowercase, and a number")
    staff.password = hash_password(payload.newPassword.strip())
    staff.force_password_change = False
    staff.auth_token = None
    audit(db, staff.role, staff.display_name, "Changed password", "staff_user", staff.id, staff.username)
    db.commit()
    return {"message": "Password changed successfully. Please login again."}

@router.post("/api/admin/update-username")
def update_staff_username(payload: UpdateStaffUsernameRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    new_username = (payload.username or "").strip()
    if len(new_username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if not re.fullmatch(r"[A-Za-z0-9_.-]+", new_username):
        raise HTTPException(status_code=400, detail="Username can only contain letters, numbers, underscore, hyphen, and dot")
    exists = db.query(StaffUser).filter(StaffUser.username == new_username, StaffUser.id != staff.id).first()
    if exists:
        raise HTTPException(status_code=400, detail="Username is already in use")
    old_username = staff.username
    staff.username = new_username
    staff.auth_token = None
    audit(db, staff.role, staff.display_name, "Updated own username", "staff_user", staff.id, f"{old_username} -> {new_username}")
    db.commit()
    return {"message": "Username updated successfully. Please login again."}

@router.get("/api/admin/system-controls")
def admin_system_controls(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    return {"controls": get_system_controls(db)}

@router.post("/api/admin/system-controls")
def update_system_controls(payload: SystemControlRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    controls = save_system_controls(db, payload.model_dump())
    audit(db, staff.role, staff.display_name, "Updated PMG applicant portal controls", "system_controls", None, json.dumps(controls))
    db.commit()
    return {"message": "PMG system controls updated", "controls": controls}

@router.get("/api/admin/notifications")
def staff_notifications(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    query = db.query(Application)
    title = "Action required"
    if staff.role == "PMG":
        open_query_ids = [x[0] for x in db.query(QueryTicket.application_id).filter(QueryTicket.status != "Resolved").distinct().all()]
        query = query.filter(or_(Application.pmg_status.in_(["Pending Review", "Applicant Raised Form 9B Query"]), Application.id.in_(open_query_ids or [-1])))
        title = "PMG action required"
    elif staff.role == "PAG":
        query = query.filter(Application.pag_status == "Pending")
        title = "PAG clearance pending"
    elif staff.role == "PIG":
        query = query.filter(Application.pig_status == "Pending")
        title = "PIG clearance pending"
    rows, meta = _paginate_query(query.order_by(Application.updated_at.desc()), page, page_size)
    notes = []
    for r in rows:
        item = build_application(r, db) or {}
        name = item.get("fullName") or item.get("serviceNo") or f"Application {r.id}"
        notes.append({"title": title, "message": name, "applicationId": r.id, "createdAt": r.updated_at.isoformat() if r.updated_at else None})
    return {"notifications": notes, "pagination": meta}

@router.get("/api/admin/applications/{application_id}/workflow")
def admin_application_workflow(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    return {"workflow": operational_workflow(row, db), "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/digital-certificate")
def generate_digital_certificate(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(Application).filter(Application.id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found")
    # Do not force PIG to repeat approval just because older records do not
    # yet have a generated ID payload. Once PIG has cleared the case, create
    # the ID workspace automatically before checking certificate readiness.
    if str(getattr(row, "pig_status", "")) == "Cleared" and not getattr(row, "pig_id_number", ""):
        ensure_retirement_id(row, db, staff.role, staff.display_name, force=False)
    require_certificate_eligible(row, db)
    data = build_application(row, db) or {}
    cert_no = certificate_number_for(row)
    generated_at = datetime.utcnow().isoformat()
    service_no = data.get("serviceNo") or data.get("applicant", {}).get("serviceNumber", "")
    anti_hash = hashlib.sha256(f"{cert_no}|{service_no}|{generated_at}|NAF-PSMS-DSC".encode("utf-8")).hexdigest().upper()[:24]
    certificate_data = apply_certifying_officer_to_payload(payload.certificateData or {}, db, require_complete=True)
    snapshot = {"certificateNumber": cert_no, "controlNumber": cert_no, "fullName": data.get("fullName") or "", "serviceNo": service_no, "rank": data.get("rank") or "", "category": data.get("category") or "", "lastUnit": data.get("lastUnit") or data.get("unit") or "", "collectionLocation": payload.certificateCollectionLocation or row.certificate_collection_location or data.get("certificateCollectionLocation") or "", "form9bVersion": data.get("form9bVersion") or 0, "generatedBy": staff.display_name, "generatedByUnit": "051 PMG", "generatedAt": generated_at, "antiTamperHash": anti_hash, "note": payload.note or "", "certificateData": certificate_data}
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).first()
    was_query = bool(cert and getattr(cert, "status", "") == "Applicant Query")
    if cert:
        cert.payload_snapshot = json.dumps(snapshot); cert.status = "Pending Applicant Review"; cert.generated_by_role = staff.role; cert.generated_by_name = staff.display_name; cert.reviewed_by_service_number = ""; cert.reviewed_at = None; cert.updated_at = datetime.utcnow()
    else:
        cert = DigitalCertificate(application_id=row.id, certificate_number=cert_no, payload_snapshot=json.dumps(snapshot), status="Pending Applicant Review", generated_by_role=staff.role, generated_by_name=staff.display_name, created_at=datetime.utcnow(), updated_at=datetime.utcnow()); db.add(cert)
    if was_query:
        for ticket in db.query(QueryTicket).filter(QueryTicket.application_id == row.id, QueryTicket.subject == "Digital Certificate Query", QueryTicket.status != "Resolved").all():
            ticket.status = "Resolved"; ticket.resolved_at = datetime.utcnow()
    row.pmg_status = "Digital Certificate Re-released After Query" if was_query else "Digital Certificate Generated - Awaiting Applicant Review"
    transition_application(row, db, "CERTIFICATE_GENERATED", staff.role, staff.display_name, "Digital certificate generated/re-released for applicant review")
    touch_application(row)
    applicant = db.query(User).filter(User.id == row.user_id).first()
    if applicant:
        db.add(ApplicantNotification(user_id=applicant.id, application_id=row.id, title="Digital Certificate Ready for Review", message="051 PMG has generated your digital retirement certificate. Please review it on your dashboard before collection instructions are released.", notification_type="certificate_review", created_by=staff.display_name))
    audit(db, staff.role, staff.display_name, "Generated digital retirement certificate", "application", row.id, cert_no)
    db.commit(); db.refresh(cert)
    return {"message": "Digital certificate generated and released to applicant for review.", "certificate": serialize_digital_certificate(cert), "application": build_application(row, db)}


@router.post("/api/admin/applications/{application_id}/digital-certificate-draft-preview", response_class=HTMLResponse)
def admin_digital_certificate_draft_preview(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(Application).filter(Application.id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found")
    # Do not force PIG to repeat approval just because older records do not
    # yet have a generated ID payload. Once PIG has cleared the case, create
    # the ID workspace automatically before checking certificate readiness.
    if str(getattr(row, "pig_status", "")) == "Cleared" and not getattr(row, "pig_id_number", ""):
        ensure_retirement_id(row, db, staff.role, staff.display_name, force=False)
    require_certificate_eligible(row, db)
    data = build_application(row, db) or {}
    cert_no = certificate_number_for(row)
    generated_at = datetime.utcnow().isoformat()
    service_no = data.get("serviceNo") or data.get("applicant", {}).get("serviceNumber", "")
    anti_hash = hashlib.sha256(f"{cert_no}|{service_no}|{generated_at}|NAF-PSMS-DSC".encode("utf-8")).hexdigest().upper()[:24]
    certificate_data = apply_certifying_officer_to_payload(payload.certificateData or {}, db, require_complete=True)
    snapshot = {"certificateNumber": cert_no, "controlNumber": cert_no, "fullName": data.get("fullName") or "", "serviceNo": service_no, "rank": data.get("rank") or "", "category": data.get("category") or "", "lastUnit": data.get("lastUnit") or data.get("unit") or "", "collectionLocation": payload.certificateCollectionLocation or row.certificate_collection_location or data.get("certificateCollectionLocation") or "", "form9bVersion": data.get("form9bVersion") or 0, "generatedBy": staff.display_name, "generatedByUnit": "051 PMG", "generatedAt": generated_at, "antiTamperHash": anti_hash, "note": payload.note or "", "certificateData": certificate_data}
    class DraftCert:
        certificate_number = cert_no
        status = "PMG Draft Preview"
        payload_snapshot = json.dumps(snapshot)
    audit(db, staff.role, staff.display_name, "Previewed draft digital certificate", "application", row.id, cert_no)
    db.commit()
    return HTMLResponse(render_digital_certificate_booklet(row, DraftCert(), db))

@router.get("/api/admin/applications/{application_id}/digital-certificate-preview", response_class=HTMLResponse)
def admin_digital_certificate_preview(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(Application).filter(Application.id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found")
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first()
    if not cert:
        raise HTTPException(status_code=404, detail="Generate the digital certificate first")
    return HTMLResponse(render_digital_certificate_booklet(row, cert, db))

@router.post("/api/admin/applications/{application_id}/certificate-notification")
def send_certificate_notification(application_id: int, payload: CertificateNotificationRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(Application).filter(Application.id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found")
    applicant = db.query(User).filter(User.id == row.user_id).first()
    if not applicant:
        raise HTTPException(status_code=404, detail="Applicant account not found")
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first()
    if not cert:
        raise HTTPException(status_code=400, detail="Generate the digital certificate first, then allow applicant review before sending collection notice.")
    if cert.status == "Applicant Query":
        raise HTTPException(status_code=400, detail="Applicant has raised a certificate query. Correct and re-release the certificate before sending collection notice.")
    if cert.status != "Applicant Reviewed":
        raise HTTPException(status_code=400, detail="Applicant must approve/review the digital certificate before collection notice can be sent.")
    data = json.loads(row.payload or "{}") if row.payload else {}
    pickup = (payload.pickupLocation or row.certificate_collection_location or data.get("certificateCollectionLocation") or "the selected NAF collection point").strip()
    name = data.get("fullName") or applicant.service_number
    msg = (payload.message or f"Dear {name}, your retirement certificate is now available for collection at {pickup}. Please report with valid identification and any required clearance documents.").strip()
    note = ApplicantNotification(user_id=applicant.id, application_id=row.id, title="Retirement Certificate Collection Instruction", message=msg, notification_type="certificate_ready", created_by=staff.display_name)
    db.add(note)
    row.pmg_status = "Certificate Collection Instruction Sent"
    row.updated_at = datetime.utcnow(); row.last_action_at = datetime.utcnow()
    readiness = mark_completed_if_ready(row, db)
    audit(db, staff.role, staff.display_name, "Sent certificate collection instruction", "application", row.id, f"{applicant.service_number} | {pickup}")
    if readiness.get("ready"):
        audit(db, staff.role, staff.display_name, "Auto-completed and archived case after final certificate instruction", "application", row.id, "Final completion requirements satisfied")
    db.commit()
    return {"message": "Certificate availability notification sent to applicant dashboard (demo mode).", "notification": {"title": note.title, "message": note.message, "pickupLocation": pickup}, "completionReadiness": readiness, "application": build_application(row, db)}

@router.get("/api/admin/applicant-accounts")
def list_applicant_accounts(search: Optional[str] = None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(User).order_by(User.created_at.desc()).all()
    if search:
        needle = search.strip().lower()
        rows = [u for u in rows if needle in f"{u.service_number} {u.email} {u.authority_type} {u.signal_authority} {u.personnel_type}".lower()]
    total = len(rows)
    page = max(1, page)
    page_size = min(max(1, page_size), MAX_PAGE_SIZE)
    paged = rows[(page-1)*page_size:(page-1)*page_size+page_size]
    audit(db, staff.role, staff.display_name, "Viewed applicant accounts", "user", None, f"{len(paged)} shown / {total} total")
    db.commit()
    return {"users": [serialize_user(u) for u in paged], "pagination": {"page": page, "pageSize": page_size, "total": total, "pages": (total + page_size - 1)//page_size}}

@router.get("/api/admin/applicant-accounts/{user_id}")
def get_applicant_account(user_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Applicant account not found")
    apps = db.query(Application).filter(Application.user_id == user.id).order_by(Application.updated_at.desc()).all()
    return {"user": serialize_user(user), "applications": [sanitize_application_for_staff(build_application(a, db), staff.role) for a in apps]}

@router.put("/api/admin/applicant-accounts/{user_id}")
def update_applicant_account(user_id: int, payload: ApplicantAccountUpdateRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Applicant account not found")
    if payload.serviceNumber is not None:
        service_number = payload.serviceNumber.strip()
        if not service_number:
            raise HTTPException(status_code=400, detail="Service number cannot be empty")
        existing = db.query(User).filter(User.service_number == service_number, User.id != user.id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another applicant already uses this service number")
        user.service_number = service_number
    if payload.email is not None:
        email = str(payload.email).strip().lower()
        existing = db.query(User).filter(User.email == email, User.id != user.id).first()
        if existing:
            raise HTTPException(status_code=400, detail="Another applicant already uses this email")
        user.email = email
    if payload.authorityType is not None:
        user.authority_type = payload.authorityType.strip()
    if payload.signalAuthority is not None:
        user.signal_authority = payload.signalAuthority.strip()
    if payload.personnelType is not None:
        user.personnel_type = payload.personnelType.strip()
    if payload.isVerified is not None:
        user.is_verified = bool(payload.isVerified)
    if payload.isActive is not None:
        user.is_active = bool(payload.isActive)
        if not user.is_active:
            user.auth_token = None
    audit(db, staff.role, staff.display_name, "Updated applicant login account", "user", user.id, user.service_number)
    db.commit(); db.refresh(user)
    return {"message": "Applicant login account updated", "user": serialize_user(user)}

@router.post("/api/admin/applicant-accounts/{user_id}/reset-password")
def reset_applicant_password(user_id: int, payload: ApplicantPasswordResetRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="Applicant account not found")
    if not password_is_strong(payload.password):
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters and include uppercase, lowercase, and a number")
    user.password = hash_password(payload.password)
    user.auth_token = None
    audit(db, staff.role, staff.display_name, "Reset applicant password", "user", user.id, user.service_number)
    db.commit()
    return {"message": "Applicant password reset. The applicant must login again.", "user": serialize_user(user)}

@router.get("/api/admin/attention")
def attention_cases(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    rows = db.query(Application).order_by(Application.updated_at.desc()).all()
    items = [build_application(r, db) for r in rows]
    attention = [x for x in items if x.get("requiresAttention")]
    attention.sort(key=lambda x: (x.get("ageStatus") != "critical", -(x.get("daysSinceLastAction") or 0)))
    paged, meta = _paginate_items(attention, page, page_size)
    return {"attention": [sanitize_application_for_staff(x, staff.role) for x in paged], "count": len(attention), "pagination": meta}



# ---------------------------------------------------------------------------
# Phase 14: Admin Supervision Upgrade
# ---------------------------------------------------------------------------

class AdminWorkflowOverrideRequest(BaseModel):
    targetStage: Literal["APPLICANT", "PMG", "PAG", "PIG", "CERTIFICATE", "ARCHIVE", "REOPEN", "FREEZE", "FORCE_REJECT", "FORCE_APPROVE"]
    note: str = ""


def _app_text(item: dict) -> str:
    return f"{item.get('fullName','')} {item.get('serviceNo','')} {item.get('rank','')} {item.get('lastUnit','')} {item.get('afs','')} {item.get('status','')} {item.get('pmgStatus','')} {item.get('pagStatus','')} {item.get('pigStatus','')}".lower()


def _month_key(dt: Optional[datetime]) -> str:
    return dt.strftime('%Y-%m') if dt else 'Unknown'


@router.get("/api/admin/command-center")
def admin_command_center(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    """PMG Admin command dashboard: full counts, queue stats, recent activity and health."""
    require_pmg_admin(staff)
    apps = db.query(Application).order_by(Application.updated_at.desc()).all()
    built = [build_application(a, db) for a in apps]
    active = [x for x in built if not x.get('archivedAt') and not x.get('finalCompletionReadiness', {}).get('ready') and 'rejected' not in str(x.get('status','')).lower()]
    rejected = [x for x in built if 'rejected' in str(x.get('status','')).lower() or 'rejected' in str(x.get('pmgStatus','')).lower()]
    completed = [x for x in built if x.get('archivedAt') or x.get('finalCompletionReadiness', {}).get('ready')]
    pending_pmg = [x for x in built if x.get('pmgStatus') in ['Pending Review','Submitted','Applicant Raised Form 9B Query','Returned with Query']]
    pending_pag = [x for x in built if x.get('pagStatus') == 'Pending']
    pending_pig = [x for x in built if x.get('pigStatus') == 'Pending']
    locked_accounts = db.query(StaffUser).filter(StaffUser.locked_until != None).count()
    disabled_staff = db.query(StaffUser).filter(StaffUser.is_active == False).count()
    disabled_applicants = db.query(User).filter(User.is_active == False).count()
    by_month = {}
    by_rank = {}
    by_base = {}
    for row, item in zip(apps, built):
        by_month[_month_key(row.created_at)] = by_month.get(_month_key(row.created_at), 0) + 1
        rank = item.get('rank') or 'Unknown'; by_rank[rank] = by_rank.get(rank, 0) + 1
        base = item.get('afs') or item.get('lastUnit') or 'Unknown'; by_base[base] = by_base.get(base, 0) + 1
    recent = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(25).all()
    audit(db, staff.role, staff.display_name, "Opened Admin Command Center", "dashboard", None, "Phase 14 supervision dashboard")
    db.commit()
    return {
        "cards": {
            "totalApplications": len(built), "activeApplications": len(active), "completedCases": len(completed), "rejectedCases": len(rejected),
            "pendingPmg": len(pending_pmg), "pendingPag": len(pending_pag), "pendingPig": len(pending_pig),
            "lockedStaffAccounts": locked_accounts, "disabledStaffAccounts": disabled_staff, "disabledApplicantAccounts": disabled_applicants,
            "auditEvents": db.query(AuditLog).count(), "staffUsers": db.query(StaffUser).count(), "applicants": db.query(User).count()
        },
        "charts": {
            "applicationsByMonth": [{"label": k, "count": v} for k,v in sorted(by_month.items())],
            "applicationsByRank": [{"label": k, "count": v} for k,v in sorted(by_rank.items(), key=lambda x: -x[1])[:20]],
            "applicationsByBase": [{"label": k, "count": v} for k,v in sorted(by_base.items(), key=lambda x: -x[1])[:20]],
        },
        "recentActivity": [serialize_audit(r) for r in recent],
        "attention": [x for x in built if x.get('requiresAttention')][:20],
        "systemHealth": {"status": "OK", **database_public_info(), "serverTime": datetime.utcnow().isoformat()}
    }


@router.get("/api/admin/applications/supervision")
def admin_supervision_applications(
    search: Optional[str] = None,
    status: Optional[str] = None,
    stage: Optional[str] = None,
    rank: Optional[str] = None,
    base: Optional[str] = None,
    page: int = 1,
    page_size: int = DEFAULT_PAGE_SIZE,
    staff: StaffUser = Depends(get_current_staff),
    db: Session = Depends(get_db),
):
    """Admin-only universal application viewer with filters across every case."""
    require_pmg_admin(staff)
    base_query = db.query(Application).order_by(Application.updated_at.desc())
    if not search and (not status or status == 'all') and (not stage or stage == 'all') and not rank and not base:
        rows, meta = _paginate_query(base_query, page, page_size)
        audit(db, staff.role, staff.display_name, "Used Admin Universal Application Viewer", "application", None, f"{meta['total']} total cases")
        db.commit()
        return {"applications": [sanitize_application_for_staff(build_application(r, db), staff.role) for r in rows], "pagination": meta}
    rows = base_query.all()
    items = [build_application(r, db) for r in rows]
    if search:
        needle = search.strip().lower(); items = [x for x in items if needle in _app_text(x)]
    if status and status != 'all':
        val=status.lower(); items=[x for x in items if val in str(x.get('status','')).lower() or val in str(x.get('pmgStatus','')).lower()]
    if stage and stage != 'all':
        val=stage.lower(); items=[x for x in items if val in str(x.get('workflowState','')).lower() or val in str(x.get('workflowStateLabel','')).lower()]
    if rank: items=[x for x in items if rank.lower() in str(x.get('rank','')).lower()]
    if base: items=[x for x in items if base.lower() in f"{x.get('afs','')} {x.get('lastUnit','')}".lower()]
    paged, meta = _paginate_items(items, page, page_size)
    audit(db, staff.role, staff.display_name, "Used Admin Universal Application Viewer", "application", None, f"{total} matching cases")
    db.commit()
    return {"applications": [sanitize_application_for_staff(x, staff.role) for x in paged], "pagination": meta}


@router.post("/api/admin/applications/{application_id}/workflow-override")
def admin_workflow_override(application_id: int, payload: AdminWorkflowOverrideRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    """PMG Admin emergency workflow override with mandatory audit trail."""
    require_pmg_admin(staff)
    row = get_application_or_404(application_id, db)
    note = (payload.note or '').strip()
    if len(note) < 5:
        raise HTTPException(status_code=400, detail="Workflow override requires a clear administrative note")
    old_state = getattr(row, 'workflow_state', '') or ''
    target = payload.targetStage
    if target == 'APPLICANT':
        row.status = 'Returned to Applicant'; row.pmg_status = 'Returned to Applicant'; row.workflow_state = 'APPLICANT_ACTION'
    elif target == 'PMG':
        row.status = 'Submitted'; row.pmg_status = 'Pending Review'; row.workflow_state = 'PMG_REVIEW'
    elif target == 'PAG':
        row.pag_status = 'Pending'; row.workflow_state = 'SUBMITTED'
    elif target == 'PIG':
        row.pig_status = 'Pending'; row.workflow_state = 'SUBMITTED'
    elif target == 'CERTIFICATE':
        row.status = 'Certificate Processing'; row.pmg_status = 'Certificate Processing'; row.workflow_state = 'CERTIFICATE_PROCESSING'
    elif target == 'ARCHIVE':
        row.status = 'Archived'; row.archived_at = datetime.utcnow(); row.workflow_state = 'ARCHIVED'
    elif target == 'REOPEN':
        row.status = 'Submitted'; row.pmg_status = 'Pending Review'; row.archived_at = None; row.completed_at = None; row.workflow_state = 'PMG_REVIEW'
    elif target == 'FREEZE':
        row.status = 'Frozen by Admin'; row.pmg_status = 'Administrative Freeze'; row.workflow_state = 'ADMIN_FREEZE'
    elif target == 'FORCE_REJECT':
        row.status = 'Rejected by Admin'; row.pmg_status = 'Rejected'; row.rejection_reason = note; row.rejected_by = staff.display_name; row.rejected_at = datetime.utcnow(); row.workflow_state = 'REJECTED'
    elif target == 'FORCE_APPROVE':
        row.status = 'Completed'; row.pmg_status = 'Admin Force Approved'; row.completed_at = datetime.utcnow(); row.workflow_state = 'COMPLETED'
    touch_application(row)
    db.add(WorkflowEvent(application_id=row.id, action=f"ADMIN_OVERRIDE_{target}", from_state=old_state, to_state=row.workflow_state, actor_role=staff.role, actor_name=staff.display_name, note=note))
    audit(db, staff.role, staff.display_name, f"Admin workflow override: {target}", "application", row.id, note)
    db.commit(); db.refresh(row)
    return {"message": f"Workflow override applied: {target}", "application": build_application(row, db)}


@router.get("/api/admin/applicant-accounts/{user_id}/login-history")
def applicant_login_history(user_id: int, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    user = db.query(User).filter(User.id == user_id).first()
    if not user: raise HTTPException(status_code=404, detail="Applicant account not found")
    q1 = db.query(AuditLog).filter(AuditLog.target_type == 'user', AuditLog.target_id == user.id)
    q2 = db.query(AuditLog).filter(AuditLog.details.contains(user.service_number))
    rows = q1.order_by(AuditLog.created_at.desc()).limit(500).all() + q2.order_by(AuditLog.created_at.desc()).limit(500).all()
    unique = {r.id: r for r in rows}
    logs = sorted(unique.values(), key=lambda r: r.created_at or datetime.min, reverse=True)
    paged, meta = _paginate_items(logs, page, page_size)
    return {"user": serialize_user(user), "lastLoginAt": user.last_login_at.isoformat() if user.last_login_at else None, "lastLoginIp": user.last_login_ip or '', "logs": [serialize_audit(r) for r in paged], "pagination": meta}


@router.get("/api/admin/archive-room")
def admin_archive_room(search: Optional[str]=None, year: Optional[str]=None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    if not search and not year:
        query = db.query(Application).filter(or_(Application.archived_at != None, Application.completed_at != None, Application.status.in_(["Completed", "Archived"]))).order_by(Application.updated_at.desc())
        rows, meta = _paginate_query(query, page, page_size)
        return {"cases": [sanitize_application_for_staff(build_application(r, db), staff.role) for r in rows], "total": meta["total"], "pagination": meta}
    rows = db.query(Application).order_by(Application.updated_at.desc()).all()
    items=[]
    for r in rows:
        x=build_application(r, db)
        if x.get('archivedAt') or str(x.get('status','')).lower() in ['completed','archived'] or x.get('completedAt'):
            items.append(x)
    if search:
        n=search.lower(); items=[x for x in items if n in _app_text(x)]
    if year:
        items=[x for x in items if str(x.get('submittedAt','')).startswith(year) or str(x.get('completedAt','')).startswith(year) or str(x.get('archivedAt','')).startswith(year)]
    paged, meta = _paginate_items(items, page, page_size)
    return {"cases": [sanitize_application_for_staff(x, staff.role) for x in paged], "total": len(items), "pagination": meta}


@router.post("/api/admin/applications/{application_id}/restore-from-archive")
def restore_from_archive(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    row = get_application_or_404(application_id, db)
    row.archived_at = None; row.completed_at = None; row.status = 'Submitted'; row.pmg_status = 'Pending Review'; row.workflow_state = 'PMG_REVIEW'; touch_application(row)
    audit(db, staff.role, staff.display_name, "Restored case from archive room", "application", row.id, payload.note or '')
    db.commit(); db.refresh(row)
    return {"message": "Case restored from archive room", "application": build_application(row, db)}


@router.get("/api/admin/applications/{application_id}/workflow-check")
def admin_workflow_check(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    """Return one authoritative workflow/gate check for a case.

    PMG/PAG/PIG can use this to know exactly why an action is available or
    blocked. It also normalizes legacy status fields before returning results.
    """
    row = get_application_or_404(application_id, db)
    normalize_certificate_prerequisites(row, db)
    app = build_application(row, db)
    audit(db, staff.role, staff.display_name, "Checked workflow readiness", "application", row.id, app.get("operationalWorkflow", {}).get("currentStage", ""))
    db.commit()
    return {
        "applicationId": row.id,
        "workflow": app.get("operationalWorkflow"),
        "certificateEligibility": app.get("certificateEligibility"),
        "finalCompletionReadiness": app.get("finalCompletionReadiness"),
        "workflowActionReadiness": app.get("workflowActionReadiness"),
    }

@router.get("/api/admin/certificate-queue")
def admin_certificate_queue(page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    # Correctness-first queue: include every case that is certificate-eligible,
    # already has a certificate, or is currently sitting in a certificate stage.
    # Earlier builds filtered only pmg_status/certificate rows, which could hide
    # a fully eligible case whose pmg_status had not yet been normalized.
    rows = db.query(Application).order_by(Application.updated_at.desc()).all()
    items = []
    for r in rows:
        if str(getattr(r, "status", "")).lower() == "draft":
            continue
        x = build_application(r, db)
        wf = x.get("operationalWorkflow") or {}
        elig = x.get("certificateEligibility") or {}
        cert = x.get("digitalCertificate")
        action = (x.get("workflowActionReadiness") or {}).get("generateCertificate") or {}
        if elig.get("eligible") or cert or wf.get("currentKey") in {"certificate_workspace", "pmg_certificate_preview", "applicant_certificate_review", "certificate_lock"} or action.get("canProceed"):
            items.append(x)
    paged, meta = _paginate_items(items, page, page_size)
    return {"queue": [sanitize_application_for_staff(x, staff.role) for x in paged], "total": len(items), "pagination": meta}


@router.get("/api/admin/audit-logs.csv")
def export_audit_logs_csv(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(10000).all()
    out=StringIO(); w=csv.writer(out)
    w.writerow(['id','timestamp','actor_role','actor_name','action','target_type','target_id','details'])
    for r in rows:
        w.writerow([r.id, r.created_at.isoformat() if r.created_at else '', r.actor_role, r.actor_name, r.action, r.target_type, r.target_id or '', r.details or ''])
    audit(db, staff.role, staff.display_name, "Exported audit logs CSV", "audit", None, f"{len(rows)} rows")
    db.commit()
    return StreamingResponse(iter([out.getvalue()]), media_type='text/csv', headers={'Content-Disposition':'attachment; filename=naf_audit_logs.csv'})

@router.get("/api/admin/system-health")
def system_health(staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_pmg_admin(staff)
    db_info = database_public_info()
    app_count = db.query(Application).count()
    user_count = db.query(User).count()
    staff_count = db.query(StaffUser).count()
    audit_count = db.query(AuditLog).count()
    return {
        "status": "OK",
        "apiVersion": app.version,
        **db_info,
        "applications": app_count,
        "applicants": user_count,
        "staffUsers": staff_count,
        "auditLogs": audit_count,
        "serverTime": datetime.utcnow().isoformat(),
    }

@router.get("/api/admin/applications/{application_id}")
def staff_application_detail(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    if staff.role == "PAG" and row.pag_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PAG can only open financial or Mortgage/NHF cases assigned to PAG")
    if staff.role == "PIG" and row.pig_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PIG can only open investigation cases assigned to PIG")
    item = build_application(row, db)
    return {"application": sanitize_application_for_staff(item, staff.role)}

@router.put("/api/admin/applications/{application_id}")
def update_application_by_pmg(application_id: int, payload: ApplicationUpdateRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    ensure_case_open_for_action(row)
    current = json.loads(row.payload or "{}")
    updates = payload.model_dump(exclude_unset=True)
    # PMG can correct applicant-facing record after review, but we preserve system/status fields outside payload.
    current.update(updates)
    row.payload = json.dumps(current)
    touch_application(row)
    db.commit()
    run_discrepancy_check(row, db)
    db.refresh(row)
    return {"message": "Applicant record updated by PMG and comparison rechecked", "application": build_application(row, db)}

@router.get("/api/admin/applications")
def staff_applications(search: Optional[str] = None, category: Optional[str] = None, queue: Optional[str] = None, status_view: Optional[str] = None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    query = db.query(Application).order_by(Application.updated_at.desc())
    if staff.role == "PAG":
        query = query.filter(Application.pag_status != "Not Sent")
    elif staff.role == "PIG":
        query = query.filter(Application.pig_status != "Not Sent").filter(~Application.payload.contains('"caseType": "NOK_DECEASED"'))
    if (not status_view or status_view == "all") and (not category or category == "all") and (not search) and (not queue or queue == "all"):
        rows, meta = _paginate_query(query, page, page_size)
        return {"applications": [sanitize_application_for_staff(build_application(row, db), staff.role) for row in rows], "pagination": meta}
    rows = query.all()
    items = [build_application(row, db) for row in rows]
    if status_view and status_view != "all":
        view = status_view.lower().strip()
        if view == "active":
            items = [x for x in items if not str(x.get("status") or "").lower().startswith("rejected") and not x.get("archivedAt") and not x.get("finalCompletionReadiness", {}).get("ready")]
        elif view == "rejected":
            items = [x for x in items if str(x.get("status") or "").lower().startswith("rejected") or "rejected" in str(x.get("pmgStatus") or "").lower()]
        elif view == "completed":
            items = [x for x in items if x.get("archivedAt") or x.get("finalCompletionReadiness", {}).get("ready")]
    if category and category != "all":
        items = [x for x in items if x.get("category") == category]
    if search:
        needle = search.strip().lower()
        items = [x for x in items if needle in f"{x.get('fullName','')} {x.get('serviceNo','')} {x.get('rank','')} {x.get('lastUnit','')} {x.get('afs','')} {x.get('setIntake','')} {x.get('pmgStatus','')}".lower()]
    if queue and queue != "all":
        if queue == "new":
            items = [x for x in items if x.get("pmgStatus") in ["Pending Review", "Submitted", None, ""]]
        elif queue == "discrepancy":
            items = [x for x in items if x.get("pmgStatus") == "Discrepancy Found" or x.get("discrepancies")]
        elif queue == "form9b":
            items = [x for x in items if x.get("form9bStatus") in ["Draft", "Pending", "Available"]]
        elif queue == "applicant_query":
            items = [x for x in items if x.get("form9bStatus") == "Applicant Query" or x.get("openQueryCount",0)]
        elif queue == "clearance":
            items = [x for x in items if x.get("pagStatus") not in ["Cleared"] or x.get("pigStatus") not in ["Cleared"]]
        elif queue == "completed":
            items = [x for x in items if x.get("finalCompletionReadiness", {}).get("ready")]
        elif queue == "aging":
            items = [x for x in items if x.get("ageStatus") == "warning"]
        elif queue == "stuck":
            items = [x for x in items if x.get("ageStatus") == "critical"]
        elif queue == "attention":
            items = [x for x in items if x.get("requiresAttention")]
    paged, meta = _paginate_items(items, page, page_size)
    return {"applications": [sanitize_application_for_staff(item, staff.role) for item in paged], "pagination": meta}


@router.post("/api/admin/applications/bulk-action")
def bulk_application_action(payload: BulkActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    ids = list(dict.fromkeys([int(x) for x in (payload.applicationIds or []) if int(x) > 0]))
    if not ids:
        raise HTTPException(status_code=400, detail="Select at least one application for bulk action")
    if len(ids) > 100:
        raise HTTPException(status_code=400, detail="Bulk action is limited to 100 cases at once")
    rows = db.query(Application).filter(Application.id.in_(ids)).all()
    found = {r.id for r in rows}
    missing = [x for x in ids if x not in found]
    updated = 0
    skipped = []
    now = datetime.utcnow()
    for row in rows:
        if payload.action in {"send_pag", "send_pig", "release_form9b", "reject", "archive_completed"}:
            ensure_case_open_for_action(row)
        if payload.action == "send_pag":
            if row.pag_status and row.pag_status != "Not Sent":
                skipped.append({"id": row.id, "reason": f"PAG already {row.pag_status}"}); continue
            row.pag_status = "Pending"
            audit(db, staff.role, staff.display_name, "PAG auto-availability confirmed", "application", row.id, payload.note or "PAG works independently after applicant submission")
        elif payload.action == "send_pig":
            if row.pig_status and row.pig_status != "Not Sent":
                skipped.append({"id": row.id, "reason": f"PIG already {row.pig_status}"}); continue
            row.pig_status = "Pending"
            audit(db, staff.role, staff.display_name, "PIG auto-availability confirmed", "application", row.id, payload.note or "PIG works independently after applicant submission")
        elif payload.action == "release_form9b":
            if form9b_is_final_locked(row):
                skipped.append({"id": row.id, "reason": "Form 9B finally locked"}); continue
            if not row.form9b_url:
                row.form9b_url = f"/api/admin/applications/{row.id}/form9b-preview"
            row.form9b_status = "Released to Applicant"
            row.applicant_form9b_status = "Pending Applicant Review"
            row.pmg_status = "Form 9B Released to Applicant"
            transition_application(row, db, "RELEASE_FORM9B", staff.role, staff.display_name, payload.note or "Bulk released Form 9B")
            create_form9b_version(db, row, staff, "Released to Applicant", payload.note or "Bulk release")
            audit(db, staff.role, staff.display_name, "Bulk released Form 9B", "application", row.id, f"v{row.form9b_version}: {payload.note or ''}")
        elif payload.action == "reject":
            reason = (payload.note or "").strip()
            if not reason:
                raise HTTPException(status_code=400, detail="Bulk rejection requires a rejection reason.")
            row.status = "Rejected by PMG"
            row.pmg_status = "Rejected"
            transition_application(row, db, "REJECT_CASE", staff.role, staff.display_name, payload.note or "Bulk rejected by PMG")
            row.rejection_reason = reason
            row.rejected_by = f"{staff.rank} {staff.display_name}".strip() if getattr(staff, "rank", "") else staff.display_name
            row.rejected_at = datetime.utcnow()
            row.pag_query = reason
            db.add(ApplicantNotification(user_id=row.user_id, application_id=row.id, title="Application Rejected", message=f"Your application has been rejected by PMG. Reason: {reason}", notification_type="application_rejected", created_by=staff.display_name))
            audit(db, staff.role, staff.display_name, "Bulk rejected application", "application", row.id, reason)
        elif payload.action == "archive_completed":
            readiness = mark_completed_if_ready(row, db)
            if not readiness.get("ready"):
                skipped.append({"id": row.id, "reason": "Missing final completion requirements: " + "; ".join(readiness.get("missing", []))})
                continue
            audit(db, staff.role, staff.display_name, "Bulk moved completed case to bulk room", "application", row.id, payload.note or "Final completion requirements satisfied")
        row.updated_at = now
        updated += 1
    audit(db, staff.role, staff.display_name, "Performed bulk operation", "application", None, json.dumps({"action": payload.action, "selected": len(ids), "updated": updated, "missing": missing, "skipped": skipped}))
    db.commit()
    return {"message": f"Bulk action completed: {updated} updated, {len(skipped)} skipped", "updated": updated, "skipped": skipped, "missing": missing}

@router.post("/api/admin/applications/{application_id}/send-pag")
def send_to_pag(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    if row.pag_status and row.pag_status != "Not Sent":
        return {"message": f"081 PAG already has this case automatically. Current PAG status: {row.pag_status}", "application": build_application(row, db)}
    row.pag_status = "Pending"
    audit(db, staff.role, staff.display_name, "PAG auto-availability confirmed", "application", row.id, "PAG works independently after applicant submission")
    db.commit()
    return {"message": "081 PAG work queue is automatic after applicant submission. PAG availability confirmed.", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/send-pig")
def send_to_pig(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    if row.pig_status and row.pig_status != "Not Sent":
        return {"message": f"057 PIG already has this case automatically. Current PIG status: {row.pig_status}", "application": build_application(row, db)}
    row.pig_status = "Pending"
    audit(db, staff.role, staff.display_name, "PIG auto-availability confirmed", "application", row.id, "PIG works independently after applicant submission")
    db.commit()
    return {"message": "057 PIG work queue is automatic after applicant submission. PIG availability confirmed.", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pmg-query")
def pmg_query(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    message = payload.note or "PMG returned application for correction"
    ticket = QueryTicket(application_id=row.id, raised_by_role="PMG", raised_by_name=staff.display_name, subject=payload.subject or "PMG Query - Correction Required", message=message, status="Pending Applicant Response")
    db.add(ticket)
    row.pmg_status = "Returned with Query"
    row.status = "Query Raised"
    row.pag_query = message
    touch_application(row)
    db.commit()
    return {"message": "Application returned to applicant with PMG query", "application": build_application(row, db), "query": serialize_query(ticket)}





@router.post("/api/admin/applications/{application_id}/nok-pmg-decision")
def nok_pmg_decision(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    data = json.loads(row.payload or "{}")
    if data.get("caseType") != "NOK_DECEASED":
        raise HTTPException(status_code=400, detail="This action is only for NOK/deceased personnel claims")
    decision = (payload.subject or "Verify").strip().lower()
    note = payload.note or ""
    if decision in {"verify", "approve", "verified"}:
        row.pmg_status = "NOK Verified by PMG"
        row.status = "NOK PMG Verified"
        message = "NOK claim verified by PMG"
        db.add(ApplicantNotification(user_id=row.user_id, application_id=row.id, title="NOK Claim Verified", message="Your NOK/deceased personnel claim has been verified by PMG.", notification_type="nok_pmg_verified", created_by=staff.display_name))
    elif decision in {"query", "return"}:
        row.pmg_status = "NOK Query"
        row.status = "Query Raised"
        message = note or "PMG returned NOK claim for correction"
        db.add(QueryTicket(application_id=row.id, raised_by_role="PMG", raised_by_name=staff.display_name, subject="NOK Claim Query", message=message, status="Pending Applicant Response"))
        db.add(ApplicantNotification(user_id=row.user_id, application_id=row.id, title="NOK Claim Query", message=message, notification_type="nok_query", created_by=staff.display_name))
    else:
        raise HTTPException(status_code=400, detail="Unsupported NOK PMG decision")
    touch_application(row)
    audit(db, staff.role, staff.display_name, "PMG NOK claim decision", "application", row.id, f"{decision}: {note}")
    db.commit()
    return {"message": message, "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/reject")
def reject_application(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    reason = (payload.note or "").strip()
    if not reason:
        raise HTTPException(status_code=400, detail="Rejection reason is required. Please state clearly why the application is being rejected.")
    row.status = "Rejected by PMG"
    row.pmg_status = "Rejected"
    row.rejection_reason = reason
    row.rejected_by = f"{staff.rank} {staff.display_name}".strip() if getattr(staff, "rank", "") else staff.display_name
    row.rejected_at = datetime.utcnow()
    # Keep the reason visible to the applicant even if they view older query screens
    row.pag_query = reason
    db.add(ApplicantNotification(
        user_id=row.user_id,
        application_id=row.id,
        title="Application Rejected",
        message=f"Your application has been rejected by PMG. Reason: {reason}",
        notification_type="application_rejected",
        created_by=staff.display_name,
    ))
    touch_application(row)
    audit(db, staff.role, staff.display_name, "Rejected application", "application", row.id, reason)
    db.commit()
    return {"message": "Application rejected by PMG and applicant has been notified", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/archive-completed")
def archive_completed(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    readiness = mark_completed_if_ready(row, db)
    if not readiness.get("ready"):
        raise HTTPException(status_code=400, detail="Case cannot enter the bulk room yet. Missing: " + "; ".join(readiness.get("missing", [])))
    touch_application(row)
    audit(db, staff.role, staff.display_name, "Moved completed case to bulk room", "application", row.id, "Final completion requirements satisfied")
    db.commit(); db.refresh(row)
    return {"message": "Completed case moved to bulk room", "application": build_application(row, db), "completionReadiness": readiness}

@router.get("/api/admin/applications/{application_id}/messages")
def list_case_messages(application_id: int, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    if staff.role not in ["PMG", "PAG", "PIG", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Internal case communication is for staff only")
    if staff.role == "PAG" and row.pag_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PAG can only view communication on cases assigned to PAG")
    if staff.role == "PIG" and row.pig_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PIG can only view communication on cases assigned to PIG")
    rows, meta = _paginate_query(db.query(CaseMessage).filter(CaseMessage.application_id == application_id).order_by(CaseMessage.created_at.asc()), page, page_size)
    return {"messages": [serialize_case_message(x) for x in rows], "pagination": meta}

@router.post("/api/admin/applications/{application_id}/messages")
def create_case_message(application_id: int, payload: CaseMessageRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    if staff.role not in ["PMG", "PAG", "PIG", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Internal case communication is for staff only")
    if staff.role == "PAG" and row.pag_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PAG can only message on cases assigned to PAG")
    if staff.role == "PIG" and row.pig_status == "Not Sent":
        raise HTTPException(status_code=403, detail="PIG can only message on cases assigned to PIG")
    message = (payload.message or "").strip()
    if not message and not payload.attachmentName:
        raise HTTPException(status_code=400, detail="Message or attachment is required")
    allowed_tags = {"INFO", "ACTION REQUIRED", "URGENT"}
    action_tag = (payload.actionTag or "INFO").strip().upper()
    if action_tag not in allowed_tags:
        action_tag = "INFO"
    msg = CaseMessage(application_id=application_id, sender_staff_id=staff.id, sender_role=staff.role, sender_name=staff.display_name, message=message, action_tag=action_tag, status="Open", attachment_name=payload.attachmentName or "", attachment_data=payload.attachmentData or "")
    row.last_action_at = datetime.utcnow()
    db.add(msg)
    audit(db, staff.role, staff.display_name, f"Sent internal case message [{action_tag}]", "application", application_id, message[:240])
    db.commit()
    db.refresh(msg)
    return {"message": "Internal case message sent", "caseMessage": serialize_case_message(msg)}

@router.post("/api/admin/applications/{application_id}/messages/{message_id}/status")
def update_case_message_status(application_id: int, message_id: int, payload: CaseMessageStatusRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    if staff.role not in ["PMG", "PAG", "PIG", "ADMIN"]:
        raise HTTPException(status_code=403, detail="Internal case communication is for staff only")
    msg = db.query(CaseMessage).filter(CaseMessage.id == message_id, CaseMessage.application_id == application_id).first()
    if not msg:
        raise HTTPException(status_code=404, detail="Message not found")
    new_status = (payload.status or "Resolved").strip().title()
    if new_status not in ["Open", "Resolved"]:
        raise HTTPException(status_code=400, detail="Message status must be Open or Resolved")
    msg.status = new_status
    if new_status == "Resolved":
        msg.resolved_by_role = staff.role
        msg.resolved_by_name = staff.display_name
        msg.resolved_at = datetime.utcnow()
    else:
        msg.resolved_by_role = ""
        msg.resolved_by_name = ""
        msg.resolved_at = None
    row.last_action_at = datetime.utcnow()
    audit(db, staff.role, staff.display_name, f"Marked internal message as {new_status}", "application", application_id, f"Message #{message_id}")
    db.commit()
    db.refresh(msg)
    return {"message": f"Message marked as {new_status}", "caseMessage": serialize_case_message(msg), "application": build_application(row, db)}


@router.get("/api/admin/uploads")
def pmg_all_uploads(search: Optional[str] = None, document_type: Optional[str] = None, status: Optional[str] = None, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    docs = db.query(ApplicantDocument).order_by(ApplicantDocument.uploaded_at.desc()).all()
    app_ids = list({d.application_id for d in docs})
    app_map = {a.id: a for a in db.query(Application).filter(Application.id.in_(app_ids)).all()} if app_ids else {}
    rows = []
    q = (search or "").strip().lower()
    for doc in docs:
        app_row = app_map.get(doc.application_id)
        if not app_row:
            continue
        item = serialize_pmg_upload(doc, app_row)
        if document_type and document_type.lower() not in (item.get("documentType") or "").lower():
            continue
        if status and status.lower() not in (item.get("status") or "").lower():
            continue
        haystack = " ".join(str(item.get(k, "")) for k in ["applicantName", "serviceNo", "rank", "unit", "fileName", "documentType", "status"]).lower()
        if q and q not in haystack:
            continue
        rows.append(item)
    paged, meta = _paginate_items(rows, page, page_size)
    audit(db, staff.role, staff.display_name, "Viewed PMG applicant uploads register", "uploads", None, f"{len(paged)} shown / {len(rows)} record(s)")
    db.commit()
    return {"uploads": paged, "pagination": meta}

@router.get("/api/admin/uploads/{document_id}/download")
def pmg_download_upload(document_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role not in {"PMG", "PAG", "PIG"}:
        raise HTTPException(status_code=403, detail="Only PMG, PAG or PIG can access applicant uploads")
    doc = db.query(ApplicantDocument).filter(ApplicantDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Upload not found")
    content, media_type = decode_document_payload(doc)
    filename = safe_download_name(doc.file_name, f"upload_{document_id}")
    audit(db, staff.role, staff.display_name, "Downloaded applicant upload", "upload", document_id, filename)
    db.commit()
    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return Response(content=content, media_type=media_type, headers=headers)

@router.get("/api/admin/uploads/{document_id}/view")
@router.get("/api/admin/uploads/{document_id}/preview")
def pmg_view_upload(document_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    if staff.role not in {"PMG", "PAG", "PIG"}:
        raise HTTPException(status_code=403, detail="Only PMG, PAG or PIG can access applicant uploads")
    doc = db.query(ApplicantDocument).filter(ApplicantDocument.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Upload not found")
    content, media_type = decode_document_payload(doc)
    filename = safe_download_name(doc.file_name, f"upload_{document_id}")
    audit(db, staff.role, staff.display_name, "Viewed applicant upload", "upload", document_id, filename)
    db.commit()
    headers = {
        "Content-Disposition": f'inline; filename="{filename}"',
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=300",
    }
    return Response(content=content, media_type=media_type, headers=headers)

@router.get("/api/admin/applications/{application_id}/uploads.zip")
def pmg_download_application_uploads_zip(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    docs = db.query(ApplicantDocument).filter(ApplicantDocument.application_id == application_id).order_by(ApplicantDocument.uploaded_at.asc()).all()
    if not docs:
        raise HTTPException(status_code=404, detail="No uploads found for this applicant")
    applicant = json.loads(row.payload or "{}")
    service_no = safe_download_name(applicant.get("serviceNo") or applicant.get("serviceNumber") or f"application_{application_id}")
    buffer = BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        used = set()
        for doc in docs:
            content, _ = decode_document_payload(doc)
            base = safe_download_name(doc.file_name, f"upload_{doc.id}")
            name = f"{safe_download_name(doc.document_type or 'General')}/{base}"
            if name in used:
                stem, dot, ext = base.rpartition('.')
                base = f"{stem or 'upload'}_{doc.id}{dot}{ext}" if dot else f"{base}_{doc.id}"
                name = f"{safe_download_name(doc.document_type or 'General')}/{base}"
            used.add(name)
            z.writestr(name, content)
    buffer.seek(0)
    filename = f"{service_no}_applicant_uploads.zip"
    audit(db, staff.role, staff.display_name, "Downloaded all applicant uploads as ZIP", "application", application_id, filename)
    db.commit()
    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return StreamingResponse(buffer, media_type="application/zip", headers=headers)

@router.get("/api/admin/applications/{application_id}/timeline")
def application_timeline(application_id: int, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    items = build_timeline(row, db)
    paged, meta = _paginate_items(items, page, page_size)
    return {"timeline": paged, "pagination": meta}

@router.post("/api/admin/applications/{application_id}/documents")
def add_application_document(application_id: int, payload: DocumentRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    file_path, file_size, mime_type, cleaned_name = save_document_file(row.id, payload.fileName, payload.fileData)
    doc = ApplicantDocument(
        application_id=row.id,
        document_type=payload.documentType,
        file_name=cleaned_name,
        file_data="",
        file_path=file_path,
        file_size=file_size,
        mime_type=mime_type,
        storage_version="filesystem_v1",
    )
    db.add(doc)
    touch_application(row)
    audit(db, staff.role, staff.display_name, "Added verification document", "application", row.id, payload.documentType)
    db.commit(); db.refresh(doc)
    return {"message": "Document added for verification", "document": serialize_document(doc), "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/documents/{document_id}/decision")
def decide_application_document(application_id: int, document_id: int, payload: DocumentDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    doc = db.query(ApplicantDocument).filter(ApplicantDocument.id == document_id, ApplicantDocument.application_id == application_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.status = "Approved" if payload.decision == "Approve" else "Rejected"
    doc.reviewer_role = staff.role; doc.reviewer_name = staff.display_name; doc.review_note = payload.note or ""; doc.reviewed_at = datetime.utcnow()
    touch_application(row)
    audit(db, staff.role, staff.display_name, f"{doc.status} verification document", "application", row.id, f"{doc.document_type}: {payload.note or ''}")
    db.commit()
    return {"message": f"Document {doc.status.lower()}", "document": serialize_document(doc), "application": build_application(row, db)}



def safe_date(value):
    try:
        if isinstance(value, datetime):
            return value
        if value:
            return datetime.fromisoformat(str(value).replace('Z',''))
    except Exception:
        return None
    return None

def report_bucket_increment(bucket: dict, key: str):
    key = str(key or 'Not specified').strip() or 'Not specified'
    bucket[key] = bucket.get(key, 0) + 1

def build_report_summary(rows: list, db: Session):
    total = len(rows)
    status_counts = {}; pmg_counts = {}; pag_counts = {}; pig_counts = {}; form9b_counts = {}; unit_counts = {}; pickup_counts = {}; monthly_counts = {}; category_counts = {}
    pending_items = []
    for row in rows:
        item = build_application(row, db) or {}
        report_bucket_increment(status_counts, item.get('status'))
        report_bucket_increment(pmg_counts, item.get('pmgStatus'))
        report_bucket_increment(pag_counts, item.get('pagStatus'))
        report_bucket_increment(pig_counts, item.get('pigStatus'))
        report_bucket_increment(form9b_counts, item.get('form9bStatus'))
        report_bucket_increment(unit_counts, item.get('lastUnit'))
        report_bucket_increment(pickup_counts, item.get('certificateCollectionLocation'))
        report_bucket_increment(category_counts, item.get('personnelType') or item.get('category') or 'Applicant')
        created = safe_date(row.created_at)
        report_bucket_increment(monthly_counts, created.strftime('%Y-%m') if created else 'Unknown month')
        if item.get('status') not in ('Completed', 'Archived') and len(pending_items) < 15:
            pending_items.append({'id': item.get('id'), 'fullName': item.get('fullName'), 'serviceNo': item.get('serviceNo'), 'unit': item.get('lastUnit'), 'pmgStatus': item.get('pmgStatus'), 'pagStatus': item.get('pagStatus'), 'pigStatus': item.get('pigStatus'), 'form9bStatus': item.get('form9bStatus')})
    completed = sum(1 for r in rows if r.completed_at)
    archived = sum(1 for r in rows if r.archived_at)
    rejected = sum(1 for r in rows if str(r.status or '').lower().startswith('rejected'))
    pending = max(total - completed - archived - rejected, 0)
    return {'generatedAt': datetime.utcnow().isoformat(), 'totals': {'all': total, 'pending': pending, 'completed': completed, 'archived': archived, 'rejected': rejected}, 'statusCounts': status_counts, 'pmgCounts': pmg_counts, 'pagCounts': pag_counts, 'pigCounts': pig_counts, 'form9bCounts': form9b_counts, 'unitCounts': dict(sorted(unit_counts.items(), key=lambda kv: kv[1], reverse=True)[:20]), 'pickupCounts': pickup_counts, 'monthlyCounts': dict(sorted(monthly_counts.items())), 'categoryCounts': category_counts, 'pendingItems': pending_items}


