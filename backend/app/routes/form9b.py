"""Form9B API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()

@router.post("/api/admin/applications/{application_id}/form9b")
def update_form9b(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    ensure_form9b_not_locked(row)
    row.form9b_url = payload.form9bUrl or f"/api/admin/applications/{row.id}/form9b-preview"
    row.form9b_status = "Released to Applicant"; row.pmg_status = "Form 9B Released to Applicant"; row.applicant_form9b_status = "Pending Applicant Review"; transition_application(row, db, "RELEASE_FORM9B", staff.role, staff.display_name, "Form 9B released to applicant")
    create_form9b_version(db, row, staff, "Released to Applicant", payload.note or "Released Form 9B to applicant")
    audit(db, staff.role, staff.display_name, "Released Form 9B", "application", row.id, f"v{row.form9b_version}")
    db.commit()
    return {"message": "Form 9B marked as available", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/approve-form9b")
def approve_form9b(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    ensure_form9b_not_locked(row)
    if row.form9b_status in ["Released to Applicant", "Applicant Approved", "Applicant Query", "Final Approved"]:
        return {"message": f"Form 9B already released. Current status: {row.form9b_status}", "application": build_application(row, db)}
    if not row.form9b_url:
        row.form9b_url = f"/api/admin/applications/{row.id}/form9b-preview"
    row.form9b_status = "Released to Applicant"
    row.applicant_form9b_status = "Pending Applicant Review"
    row.applicant_form9b_query = ""
    row.pmg_status = "Form 9B Approved"
    touch_application(row)
    create_form9b_version(db, row, staff, "Released to Applicant", payload.note or "Approved and released Form 9B")
    audit(db, staff.role, staff.display_name, "Approved and released Form 9B", "application", row.id, f"v{row.form9b_version}: {payload.note or ''}")
    db.commit()
    return {"message": "Form 9B approved and released to applicant", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/recall-form9b")
def recall_form9b(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    row.form9b_status = "Recalled by PMG"
    row.applicant_form9b_status = "Recalled by PMG"
    row.pmg_status = "Form 9B Recalled"
    row.form9b_locked = False
    row.form9b_recalled_at = datetime.utcnow()
    row.form9b_recall_reason = payload.note or "Recalled by PMG"
    touch_application(row)
    create_form9b_version(db, row, staff, "Recalled by PMG", payload.note or "Recalled by PMG")
    audit(db, staff.role, staff.display_name, "Recalled Form 9B", "application", row.id, f"v{row.form9b_version}: {payload.note or ''}")
    db.commit()
    return {"message": "Form 9B recalled by PMG", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/generate-form9b")
def generate_form9b(application_id: int, payload: Form9BRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    ensure_form9b_not_locked(row)
    form_data = build_form9b_data(row, db, payload.model_dump())
    row.form9b_payload = json.dumps(form_data)
    row.form9b_status = "Draft"; row.form9b_url = f"/api/admin/applications/{row.id}/form9b-preview"; row.applicant_form9b_status = "Awaiting PMG Release"; row.pmg_status = "Form 9B Generated - Awaiting Release"; row.form9b_locked = False; transition_application(row, db, "GENERATE_FORM9B", staff.role, staff.display_name, payload.changeNote or "Form 9B generated")
    create_form9b_version(db, row, staff, "Draft", "Generated/updated Form 9B draft")
    audit(db, staff.role, staff.display_name, "Generated Form 9B draft version", "application", row.id, f"v{row.form9b_version}")
    db.commit()
    return {"message": f"Form 9B draft v{row.form9b_version} generated from applicant data and PMG master record", "application": build_application(row, db), "previewUrl": row.form9b_url}

@router.post("/api/admin/applications/{application_id}/finalize-form9b")
def finalize_form9b(application_id: int, payload: Form9BFinalizeRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    if not row.form9b_url:
        raise HTTPException(status_code=400, detail="Generate Form 9B before final lock")
    if str(getattr(row, "applicant_form9b_status", "")) != "Applicant Approved" or str(getattr(row, "form9b_status", "")) != "Applicant Approved":
        raise HTTPException(status_code=400, detail="Applicant must review and approve Form 9B before PMG can finally lock it.")
    row.form9b_status = "Final Approved"
    row.applicant_form9b_status = "Final Approved"
    row.pmg_status = "Form 9B Finally Locked"
    row.form9b_locked = True
    row.form9b_finalized_at = datetime.utcnow()
    transition_application(row, db, "FINAL_APPROVE_FORM9B", staff.role, staff.display_name, payload.note or "Form 9B finally approved and locked")
    create_form9b_version(db, row, staff, "Final Approved", payload.note or "PMG final lock")
    audit(db, staff.role, staff.display_name, "Finally locked Form 9B", "application", row.id, f"v{row.form9b_version}: {payload.note or ''}")
    db.commit()
    return {"message": "Form 9B finally locked", "application": build_application(row, db)}

@router.get("/api/admin/applications/{application_id}/form9b-versions")
def form9b_versions(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    get_application_or_404(application_id, db)
    rows = db.query(Form9BVersion).filter(Form9BVersion.application_id == application_id).order_by(Form9BVersion.version_number.desc()).all()
    return {"versions": [serialize_form9b_version(v) for v in rows]}

@router.get("/api/admin/applications/{application_id}/discrepancies")
def get_discrepancies(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    get_application_or_404(application_id, db)
    rows = db.query(Discrepancy).filter(Discrepancy.application_id == application_id).order_by(Discrepancy.created_at.desc()).all()
    return {"discrepancies": [serialize_discrepancy(r) for r in rows]}

@router.post("/api/admin/applications/{application_id}/discrepancies/{discrepancy_id}/resolve")
def resolve_discrepancy(application_id: int, discrepancy_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = db.query(Discrepancy).filter(Discrepancy.id == discrepancy_id, Discrepancy.application_id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Discrepancy not found")
    row.status = "Resolved"
    app_row = get_application_or_404(application_id, db)
    open_count = db.query(Discrepancy).filter(Discrepancy.application_id == application_id, Discrepancy.status == "Open", Discrepancy.id != discrepancy_id).count()
    if open_count == 0:
        app_row.pmg_status = "Pending Review"
    touch_application(app_row)
    audit(db, staff.role, staff.display_name, "Resolved discrepancy", "application", app_row.id, row.field_name)
    db.commit()
    return {"message": "Discrepancy marked as resolved", "application": build_application(app_row, db)}


@router.get("/api/admin/applications/{application_id}/form9b-preview", response_class=HTMLResponse)
def form9b_preview(application_id: int, db: Session = Depends(get_db), internal_call: bool = False, token: Optional[str] = None, authorization: Optional[str] = Header(default=None)):
    if not internal_call:
        auth_token = token or ""
        if not auth_token and authorization and authorization.startswith("Bearer "):
            auth_token = authorization.replace("Bearer ", "").strip()
        staff = db.query(StaffUser).filter(StaffUser.auth_token == auth_token).first() if auth_token else None
        if not staff:
            raise HTTPException(status_code=401, detail="Staff authentication required")
    row = get_application_or_404(application_id, db)
    data = json.loads(row.form9b_payload or "{}") if row.form9b_payload and row.form9b_payload != "{}" else build_form9b_data(row, db, {})
    photo = data.get("passportDataUrl") or ""
    def line(label, value=""):
        return f"<div class='line'><b>{esc(label)}</b><span>{esc(value)}</span></div>"
    def rowline(no, label, value=""):
        return f"<div class='rowline'><span class='no'>{esc(no)}</span><b>{esc(label)}</b><span>{esc(value)}</span></div>"
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>NAF Form 9B</title><style>
    body{{font-family:Arial,sans-serif;background:#e5e7eb;margin:0;padding:28px;color:#111827}}.page{{width:850px;min-height:1120px;background:white;margin:0 auto 24px;padding:48px 58px;box-shadow:0 20px 60px rgba(0,0,0,.18);position:relative}}.restricted{{text-align:center;font-weight:900;letter-spacing:.1em;margin-bottom:18px}}.head{{position:relative;min-height:150px;text-align:center;padding:0 145px}}.head-title{{padding-top:4px}}h1{{font-size:18px;margin:0;text-decoration:underline;line-height:1.25}}h2{{font-size:16px;text-decoration:underline;margin:24px 0 12px}}.formno{{font-weight:800;text-align:center;margin-top:10px}}.photo{{width:112px;height:132px;border:2px solid #111;object-fit:cover;background:#f8fafc}}.passport-corner{{position:absolute;top:0;width:118px;height:138px;border:2px solid #111;object-fit:cover;background:#f8fafc;display:block}}.passport-left{{left:0}}.passport-right{{right:0}}.line{{display:grid;grid-template-columns:280px 1fr;gap:12px;border-bottom:1px solid #111;padding:7px 0;font-size:13px}}.rowline{{display:grid;grid-template-columns:40px 290px 1fr;gap:10px;border-bottom:1px solid #111;padding:7px 0;font-size:13px}}.no{{font-weight:700}}.twocol{{display:grid;grid-template-columns:1fr 1fr;gap:20px}}.cert{{margin-top:26px;display:grid;grid-template-columns:1fr 1fr;gap:24px}}.signature{{max-height:62px;max-width:220px;object-fit:contain;display:block}}.water{{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:82px;color:rgba(0,0,0,.035);font-weight:900;transform:rotate(-25deg);pointer-events:none}}.actions{{width:850px;margin:0 auto 18px;display:flex;gap:12px}}button{{padding:12px 18px;border:0;border-radius:10px;background:#0369a1;color:white;font-weight:800;cursor:pointer}}@media print{{body{{background:white;padding:0}}.actions{{display:none}}.page{{box-shadow:none;margin:0;page-break-after:always;width:auto;min-height:1000px}}}}
    </style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div>
    <section class='page'><div class='water'>RESTRICTED</div><div class='restricted'>RESTRICTED</div><div class='head'>{f"<img class='passport-corner passport-left' src='{photo}'/>" if photo else "<div class='passport-corner passport-left'></div>"}<div class='head-title'><h1>NIGERIAN AIR FORCE</h1><h1>PENSION AND GRATUITY ASSESSMENT FORM</h1><p><b>SECTION A</b></p><div class='formno'>NAF FORM 9B<br/>(Revised 1980)</div></div>{f"<img class='passport-corner passport-right' src='{photo}'/>" if photo else "<div class='passport-corner passport-right'></div>"}</div><h2>1. PARTICULARS OF OFFICER</h2>{rowline('a','Full Name (Surname First)', data.get('fullName'))}{rowline('b','Service Number', data.get('serviceNo'))}{rowline('c','Rank on Retirement', data.get('rank'))}{rowline('d','Last Unit', data.get('lastUnit'))}{rowline('e','Date of Birth', data.get('dateOfBirth'))}{rowline('f','Date of Last Promotion', data.get('dateOfLastPromotion'))}{rowline('g','Trade Category and Date', data.get('tradeCategoryAndDate'))}{rowline('h','Authority for Retirement', data.get('authorityForRetirement'))}{rowline('i','Reason and Type of Retirement', data.get('reasonAndTypeOfRetirement'))}<h2>2. DETAILS OF SERVICE</h2>{rowline('a','Previous Service From / To', f"{data.get('previousServiceFrom','')}  To  {data.get('previousServiceTo','')}")}{rowline('b','Previous Unit', data.get('previousUnit'))}{rowline('c','Date of Enlistment/Re-enlistment', data.get('dateOfEnlistmentReenlistment'))}{rowline('d','Present Service From / To', f"{data.get('presentServiceFrom','')}  To  {data.get('presentServiceTo','')}")}{rowline('e','War Service (in accordance with decree No 49/1969)', data.get('warService'))}{rowline('f','Total Length of Service / Pensionable / Reckonable Service', data.get('totalLengthOfService'))}{rowline('g','Non-Reckonable Service (if any)', data.get('nonReckonableService'))}{rowline('h','Reason for forfeiture of Service', data.get('reasonForForfeiture'))}{rowline('3','Reckonable Service Transferred from Public Service', data.get('reckonableServiceTransferred'))}{rowline('4','Authority for Transfer of Service', data.get('authorityForTransferOfService'))}{rowline('5','Final Total Length of Service for Pension', data.get('finalTotalLengthOfServiceForPension'))}{rowline('6','Date on which Payment of Pension Commenced', data.get('pensionPaymentCommencementDate'))}{rowline('7','Sub-Treasury Making Payment', data.get('subTreasuryMakingPayment') or 'HQ NAF (MOD) ABUJA')}{rowline('8a','Permanent Address for Pension Purposes', data.get('permanentAddressForPension'))}{rowline('8b','Contact Address', data.get('contactAddress'))}{rowline('8c','E-mail / Tel No', f"{data.get('email','')} / {data.get('telNo','')}")}{rowline('8e','Bank Address with A/C No', data.get('bankAddressAccountNo'))}<div class='restricted' style='margin-top:42px'>RESTRICTED</div></section>
    <section class='page'><div class='water'>RESTRICTED</div><div class='restricted'>RESTRICTED</div>{rowline('9a','NEXT OF KIN', data.get('nextOfKin'))}{rowline('9b','Address of NOK', data.get('addressOfNok'))}{rowline('9c/d','Phone No / E-mail', f"{data.get('nokPhone','')} / {data.get('nokEmail','')}")}{rowline('10a','ALT NEXT OF KIN', data.get('altNextOfKin'))}{rowline('10b','Address of Alt NOK', data.get('addressOfAltNok'))}{rowline('10c/d','Phone No / E-mail', f"{data.get('altNokPhone','')} / {data.get('altNokEmail','')}")}<h2>11. DISABLEMENT AWARDS</h2>{rowline('a','Nature of Disability', data.get('natureOfDisability'))}{rowline('b','Degree of Disability', data.get('degreeOfDisability'))}{rowline('c','Effective Date of Disability', data.get('effectiveDateOfDisability'))}<h2>SECTION C</h2><h2>12. ASSESSMENT OF ANNUAL PENSIONABLE EMOLUMENT</h2>{rowline('a','Last Rate of Pay per Annum', data.get('lastRateOfPayPerAnnum'))}{rowline('b','Total Qualifying Service for Gratuity', data.get('totalQualifyingServiceForGratuity'))}{rowline('c','Percentage of Last Pay (see Pensions & Gratuity Table)', data.get('percentageOfLastPay'))}{rowline('d','Free Service Elements', data.get('freeServiceElements'))}<h2>13. ITEM IF DEBTS DUE TO THE AIR FORCE</h2>{rowline('a','Housing and Loan', data.get('housingAndLoan'))}{rowline('b','Motor Cycle Advance', data.get('motorCycleAdvance'))}{rowline('c','Motor Vehicle Advance', data.get('motorVehicleAdvance'))}{rowline('d','Welfare Loan', data.get('welfareLoan'))}{rowline('e','Salary Overpayment', data.get('salaryOverpayment'))}{rowline('f','Other Surcharges', data.get('otherSurcharges'))}<h2>SECTION D</h2><p><b>14.</b> I certify that the particulars of service and Pay furnished in terms 1 – 11 are to the best of my knowledge, correct.</p><div class='cert'>{line('FULL NAME', data.get('certifyingFullName'))}<div class='line'><b>OFFICER'S SIGNATURE</b><span>{signature_html(data.get('certifyingOfficerSignature') or data.get('certifyingOfficerSignatureName'))}</span></div>{line('DATE', data.get('certifyingDate'))}{line('RANK', data.get('certifyingRank'))}</div><div class='restricted' style='margin-top:64px'>RESTRICTED</div></section></body></html>"""
    return HTMLResponse(html)


