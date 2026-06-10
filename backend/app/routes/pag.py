"""Pag API routes."""
from fastapi import APIRouter
from app.core import *

router = APIRouter()

@router.post("/api/admin/applications/{application_id}/pag-prepare")
def pag_prepare(application_id: int, payload: PagPrepareRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    row.pag_authority_status = "Prepared"
    row.pag_prepared_by = staff.display_name
    row.pag_prepared_at = datetime.utcnow().isoformat()
    row.pag_reviewer_name = payload.reviewerName or row.pag_reviewer_name
    row.pag_reviewer_rank = payload.reviewerRank or row.pag_reviewer_rank
    if payload.documentName or payload.documentData:
        row.pag_financial_document_name = payload.documentName or "PAG financial evidence"
        row.pag_financial_document_data = payload.documentData or ""
    row.pag_financial_remarks = payload.note or row.pag_financial_remarks or "Prepared for PAG senior review"
    touch_application(row)
    audit(db, staff.role, staff.display_name, "PAG clearance prepared", "application", row.id, payload.note or "")
    db.commit()
    return {"message": "PAG clearance prepared for senior review", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pag-final-approval")
def pag_final_approval(application_id: int, payload: PagFinalApprovalRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    if row.pag_status != "Cleared":
        raise HTTPException(status_code=400, detail="Only financially cleared cases can receive final PAG approval")
    if row.pag_authority_status == "Final Approved":
        return {"message": "Final PAG approval has already been recorded. No repeated approval was added.", "application": build_application(row, db)}
    if row.pag_authority_status not in ["Prepared", "Final Approved"]:
        raise HTTPException(status_code=400, detail="Prepare the clearance for review before final PAG approval")
    row.pag_authority_status = "Final Approved"
    row.pag_final_approved_by = staff.display_name
    row.pag_final_approved_at = datetime.utcnow().isoformat()
    row.pag_reviewer_name = payload.reviewerName or row.pag_reviewer_name or staff.display_name
    row.pag_reviewer_rank = payload.reviewerRank or row.pag_reviewer_rank
    row.pag_financial_remarks = payload.note or row.pag_financial_remarks or "Final PAG approval completed"
    touch_application(row)
    mark_completed_if_ready(row, db)
    audit(db, staff.role, staff.display_name, "PAG final approval", "application", row.id, payload.note or "")
    db.commit()
    return {"message": "Final PAG approval recorded", "application": build_application(row, db)}

@router.post("/api/admin/applications/pag-bulk-clear")
def pag_bulk_clear(payload: PagBulkClearRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    updated = []
    skipped = []
    for app_id in payload.applicationIds:
        row = db.query(Application).filter(Application.id == app_id).first()
        if not row:
            skipped.append({"id": app_id, "reason": "Not found"}); continue
        if row.pag_status == "Cleared":
            skipped.append({"id": app_id, "reason": "Already cleared"}); continue
        liability = (row.pag_liability_amount or "").strip()
        if liability and liability not in ["0", "0.00", "₦0", "N0"]:
            skipped.append({"id": app_id, "reason": "Liability exists; use single-case review"}); continue
        row.pag_status = "Cleared"
        row.pag_financial_remarks = payload.note or "Bulk financial clearance by PAG"
        row.pag_reviewed_at = datetime.utcnow().isoformat()
        row.pag_authority_status = "Prepared"
        row.pag_prepared_by = staff.display_name
        row.pag_prepared_at = datetime.utcnow().isoformat()
        transition_application(row, db, "PAG_CLEAR", staff.role, staff.display_name, payload.note or "PAG bulk clearance")
        updated.append(row.id)
    db.commit()
    return {"message": f"PAG bulk clearance completed for {len(updated)} case(s)", "updated": updated, "skipped": skipped}



@router.post("/api/admin/applications/{application_id}/nok-benefits-decision")
def nok_benefits_decision(application_id: int, payload: ClearanceDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    data = json.loads(row.payload or "{}")
    if data.get("caseType") != "NOK_DECEASED":
        raise HTTPException(status_code=400, detail="This action is only for NOK/deceased personnel benefit claims")
    if row.pag_status == "Cleared" and payload.decision == "Cleared":
        return {"message": "NOK benefits clearance already recorded", "application": build_application(row, db)}
    if payload.decision == "Cleared":
        row.pag_status = "Cleared"
        row.pag_financial_remarks = payload.note or "NOK death benefits processing cleared by PAG"
        row.pag_authority_status = "Prepared"
        row.pag_prepared_by = row.pag_prepared_by or staff.display_name
        row.pag_prepared_at = row.pag_prepared_at or datetime.utcnow().isoformat()
        row.pag_reviewed_at = datetime.utcnow().isoformat()
        db.add(ApplicantNotification(user_id=row.user_id, application_id=row.id, title="NOK Benefits Cleared", message="PAG has cleared the death benefits processing record.", notification_type="nok_pag_cleared", created_by=staff.display_name))
        message = "NOK benefits clearance recorded"
    else:
        row.pag_status = "Query"
        row.pag_query = payload.note or "PAG returned NOK benefits claim for correction"
        row.pag_hold_reason = row.pag_query
        row.pag_reviewed_at = datetime.utcnow().isoformat()
        db.add(QueryTicket(application_id=row.id, raised_by_role="PAG", raised_by_name=staff.display_name, subject="NOK Benefits Query", message=row.pag_query, status="Pending Applicant Response"))
        db.add(ApplicantNotification(user_id=row.user_id, application_id=row.id, title="NOK Benefits Query", message=row.pag_query, notification_type="nok_pag_query", created_by=staff.display_name))
        message = "NOK benefits query returned to applicant"
    touch_application(row)
    audit(db, staff.role, staff.display_name, f"PAG NOK benefits decision: {payload.decision}", "application", row.id, payload.note or "")
    db.commit()
    return {"message": message, "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pag-decision")
def pag_decision(application_id: int, payload: ClearanceDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    if row.pag_status == "Cleared" and payload.decision == "Cleared":
        return {"message": "Financial clearance has already been recorded", "application": build_application(row, db)}
    row.pag_status = payload.decision
    row.pag_query = payload.note or "" if payload.decision in ["Query", "On Hold"] else ""
    row.pag_financial_remarks = payload.note or ("Financial clearance completed by PAG" if payload.decision == "Cleared" else "")
    row.pag_salary_status = payload.salaryStatus or "Not Reviewed"
    row.pag_loan_status = payload.loanStatus or "Not Reviewed"
    row.pag_allowance_status = payload.allowanceStatus or "Not Reviewed"
    row.pag_deduction_status = payload.deductionStatus or "Not Reviewed"
    row.pag_net_position = payload.netPosition or ""
    row.pag_liability_amount = payload.liabilityAmount or ""
    row.pag_decision_reason = payload.reasonCategory or ""
    row.pag_hold_reason = payload.holdReason or (payload.note or "" if payload.decision == "On Hold" else "")
    if payload.memoName or payload.memoData:
        row.pag_clearance_memo_name = payload.memoName or "PAG clearance memo"
        row.pag_clearance_memo_data = payload.memoData or ""
    row.pag_reviewed_at = datetime.utcnow().isoformat()
    if payload.decision == "Cleared":
        row.pag_authority_status = "Prepared" if row.pag_authority_status == "Not Prepared" else row.pag_authority_status
        row.pag_prepared_by = row.pag_prepared_by or staff.display_name
        row.pag_prepared_at = row.pag_prepared_at or datetime.utcnow().isoformat()
        transition_application(row, db, "PAG_CLEAR", staff.role, staff.display_name, payload.note or "PAG cleared case")
        mark_completed_if_ready(row, db)
    else:
        row.pag_authority_status = payload.decision
        transition_application(row, db, "PAG_QUERY", staff.role, staff.display_name, payload.note or payload.decision)
    detail = json.dumps({
        "reason": row.pag_decision_reason,
        "salary": row.pag_salary_status,
        "loan": row.pag_loan_status,
        "allowance": row.pag_allowance_status,
        "deduction": row.pag_deduction_status,
        "liability": row.pag_liability_amount,
        "net": row.pag_net_position,
    })
    audit(db, staff.role, staff.display_name, f"PAG decision: {payload.decision}", "application", row.id, f"{payload.note or ''} {detail}")
    db.commit()
    return {"message": f"PAG decision recorded: {payload.decision}", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pag-memo")
def pag_upload_memo(application_id: int, payload: ClearanceDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    row.pag_clearance_memo_name = payload.memoName or "PAG clearance memo"
    row.pag_clearance_memo_data = payload.memoData or ""
    row.pag_financial_remarks = payload.note or row.pag_financial_remarks or "Memo uploaded by PAG"
    touch_application(row)
    db.commit()
    return {"message": "PAG clearance memo uploaded", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/mortgage-decision")
def mortgage_decision(application_id: int, payload: ClearanceDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PAG")
    row = get_application_or_404(application_id, db)
    if row.mortgage_status == "Cleared":
        return {"message": "Mortgage/NHF request has already been cleared", "application": build_application(row, db)}
    row.mortgage_status = "Cleared" if payload.decision == "Cleared" else "Query"
    if payload.decision == "Query":
        row.mortgage_query = payload.note or "Mortgage/NHF query raised by PAG"
    else:
        row.mortgage_clearance_note = payload.note or "Federal Mortgage/NHF request cleared by PAG."
    touch_application(row); db.commit()
    return {"message": f"Federal Mortgage/NHF decision recorded: {row.mortgage_status}", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/nhis-complete")
def complete_nhis(application_id: int, payload: NHISCompletionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PMG")
    row = get_application_or_404(application_id, db)
    row.dhml_officer_name = payload.officerName; row.dhml_officer_signature = payload.officerSignature; row.dhml_completion_date = payload.completionDate; row.nhis_status = "Completed by PMG"; touch_application(row); db.commit()
    return {"message": "NHIS/AFSHIP DHML officer section completed by PMG", "application": build_application(row, db)}

@router.get("/api/admin/applications/{application_id}/nhis-preview", response_class=HTMLResponse)
def nhis_preview(application_id: int, db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    data = build_application(row, db) or {}
    def line(label, value=""):
        return f"<div class='line'><b>{esc(label)}</b><span>{esc(value)}</span></div>"
    def img(src):
        return f"<img src='{esc(src)}'/>" if src else "<div class='photo'></div>"
    child_blocks = ""
    for idx in range(1, 5):
        name = data.get(f"nhisChild{idx}Name") or data.get(f"child{idx}Name") or ""
        dob = data.get(f"nhisChild{idx}Dob") or data.get(f"child{idx}Dob") or ""
        passport = data.get(f"nhisChild{idx}PassportDataUrl") or data.get(f"child{idx}PassportDataUrl") or ""
        child_blocks += f"<div class='child'><div>{line('Child '+str(idx)+' Name', name)}{line('DOB', dob)}</div>{img(passport)}</div>"
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>NHIS / AFSHIP Form</title><style>
    body{{font-family:Arial,sans-serif;background:#e5f6ff;margin:0;padding:28px;color:#0f172a}}.page{{width:900px;min-height:1100px;background:white;margin:auto;padding:42px;box-shadow:0 20px 60px rgba(0,0,0,.18)}}.head{{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #0284c7;padding-bottom:18px}}h1{{margin:0;color:#075985;font-size:23px}}h2{{margin:26px 0 12px;color:#075985;border-bottom:1px solid #bae6fd;padding-bottom:6px}}.photo,img{{width:96px;height:110px;border:2px solid #0369a1;object-fit:cover;background:#f8fafc}}.line{{display:grid;grid-template-columns:250px 1fr;gap:12px;border-bottom:1px solid #cbd5e1;padding:8px 0;font-size:14px}}.grid{{display:grid;grid-template-columns:1fr 1fr;gap:16px}}.child{{display:grid;grid-template-columns:1fr 120px;gap:16px;border:1px solid #e2e8f0;border-radius:14px;padding:12px;margin-bottom:12px}}.actions{{width:900px;margin:0 auto 18px;display:flex;gap:12px}}button{{padding:12px 18px;border:0;border-radius:10px;background:#0284c7;color:white;font-weight:800;cursor:pointer}}@media print{{body{{background:white;padding:0}}.actions{{display:none}}.page{{box-shadow:none;margin:0;width:auto}}}}
    </style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div><section class='page'><div class='head'><div><h1>NATIONAL HEALTH INSURANCE SCHEME / AFSHIP</h1><p><b>Personnel Health Insurance Application Form</b></p></div>{img(data.get('passportDataUrl'))}</div><h2>Principal Applicant</h2><div class='grid'>{line('Surname', data.get('nhisSurname') or data.get('fullName'))}{line('First Name', data.get('nhisFirstName'))}{line('Middle Name', data.get('nhisMiddleName'))}{line('Rank', data.get('nhisRank') or data.get('rank'))}{line('Service Number', data.get('nhisServiceNo') or data.get('serviceNo'))}{line('Date of Birth', data.get('nhisDateOfBirth') or data.get('dateOfBirth'))}{line('Sex', data.get('nhisSex'))}{line('Marital Status', data.get('nhisMaritalStatus'))}{line('Blood Group', data.get('nhisBloodGroup') or data.get('bloodGroup'))}{line('Phone', data.get('nhisPhone') or data.get('phone'))}{line('Residential Address', data.get('nhisResidentialAddress') or data.get('permanentHomeAddress'))}{line('Employer', data.get('nhisEmployer') or 'Nigerian Air Force')}</div><h2>Medical History</h2><div class='grid'>{line('Diabetes', data.get('nhisDiabetes'))}{line('Epilepsy', data.get('nhisEpilepsy'))}{line('Hypertension', data.get('nhisHypertension'))}{line('Sickle Cell Disease', data.get('nhisSickleCell'))}{line('Allergies', data.get('nhisAllergies'))}</div><h2>Spouse Details</h2><div class='child'><div>{line('Spouse Name', data.get('nhisSpouseName'))}{line('Date of Birth', data.get('nhisSpouseDob'))}{line('Phone', data.get('nhisSpousePhone'))}</div>{img(data.get('nhisSpousePassportDataUrl') or data.get('spousePassportDataUrl'))}</div><h2>Children Details</h2>{child_blocks}<h2>DHML Enrolment Officer Section - PMG Completion</h2>{line('Officer Name', data.get('dhmlOfficerName'))}{line('Officer Signature', data.get('dhmlOfficerSignature'))}{line('Date', data.get('dhmlCompletionDate'))}</section></body></html>"""
    return HTMLResponse(html)


@router.get("/api/admin/applications/{application_id}/mortgage-preview", response_class=HTMLResponse)
def mortgage_preview(application_id: int, db: Session = Depends(get_db)):
    row = get_application_or_404(application_id, db)
    data = build_application(row, db) or {}
    logo = asset_data_uri("federal-mortgage-logo.png")
    def line(label, value=""):
        return f"<div class='line'><b>{esc(label)}</b><span>{esc(value)}</span></div>"
    def field(label, value=""):
        return f"<div class='field'><span>{esc(label)}</span><b>{esc(value)}</b></div>"
    def logo_block():
        return f"<div class='logo-wrap'>{image_html(logo, 'fmbn-logo', 'Federal Mortgage Bank of Nigeria Logo')}</div>"
    common_name = data.get('fullName') or data.get('name') or ''
    dob_age = (data.get('dateOfBirth') or '') + ((' / ' + str(data.get('age'))) if data.get('age') else '')
    nhf = data.get('nhfNumber') or data.get('mortgageNhfNumber') or data.get('nhfParticipationNo') or ''
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>Federal Mortgage / NHF Forms</title><style>
    body{{font-family:Arial,Helvetica,sans-serif;background:#eef6ff;margin:0;padding:28px;color:#111}}.actions{{width:860px;margin:0 auto 18px;display:flex;gap:12px}}button{{padding:12px 18px;border:0;border-radius:10px;background:#047857;color:white;font-weight:800;cursor:pointer}}.page{{width:860px;min-height:1120px;background:white;margin:0 auto 24px;padding:46px 58px;box-shadow:0 18px 55px rgba(0,0,0,.16);position:relative}}.logo-wrap{{text-align:center;margin-bottom:24px}}.fmbn-logo{{width:240px;max-height:120px;object-fit:contain}}h1{{font-size:20px;text-align:center;text-decoration:underline;margin:10px 0 28px}}h2{{font-size:16px;text-decoration:underline;margin:24px 0 12px}}.line{{display:grid;grid-template-columns:275px 1fr;border-bottom:1px solid #111;min-height:30px;align-items:end;gap:14px;font-size:14px}}.field{{display:grid;grid-template-columns:260px 1fr;border-bottom:1px dotted #222;min-height:32px;align-items:end;margin:6px 0;font-size:14px}}.boxrow{{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin:16px 0}}.small{{font-size:12px;color:#333}}.sign{{margin-top:40px;display:grid;grid-template-columns:1fr 1fr;gap:40px}}.table{{width:100%;border-collapse:collapse;margin-top:18px}}.table td,.table th{{border:1px solid #222;padding:10px;font-size:13px;text-align:left}}.watermark{{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:58px;color:rgba(0,96,60,.035);font-weight:900;transform:rotate(-24deg);pointer-events:none}}@media print{{body{{background:white;padding:0}}.actions{{display:none}}.page{{box-shadow:none;margin:0;page-break-after:always;width:auto;min-height:1000px}}}}
    </style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>SMS UPDATE FORM</h1><p>Kindly provide the following details below to enable us effect the necessary change.</p>{line('DATE OF APPOINTMENT', data.get('mortgageDateOfAppointment'))}{line('EMPLOYER NAME', data.get('mortgageEmployerName') or 'Nigerian Air Force')}{line('NHF NUMBER', nhf)}{line('FIRST NAME', data.get('mortgageFirstName') or data.get('firstName') or common_name)}{line('LAST NAME', data.get('mortgageLastName') or data.get('surname'))}{line('MIDDLE NAME', data.get('mortgageMiddleName'))}{line('IPPIS/STAFF ID/ORACLE NO', data.get('ippisStaffId'))}{line('SEX', data.get('sex') or data.get('nhisSex'))}{line('DATE OF BIRTH', data.get('dateOfBirth'))}{line('HOME/OFFICE ADDRESS', data.get('permanentHomeAddress') or data.get('contactAddress'))}{line('MOBILE NUMBER', data.get('phone'))}{line('ACTIVE EMAIL ADDRESS', data.get('email'))}{line('NAME OF BANK', data.get('bankName'))}{line('BANK ACCOUNT NO', data.get('accountNumber'))}{line('NIN', data.get('nin'))}{line('BVN', data.get('bvn'))}{line('NEXT OF KIN NAME', data.get('nokName'))}{line('NEXT OF KIN ADDRESS', data.get('nokAddress'))}{line('NEXT OF KIN MOBILE NUMBER', data.get('nokPhone'))}{line('RELATIONSHIP WITH NEXT OF KIN', data.get('nokRelationship'))}{line('SIGNATURE/DATE', data.get('bankDate'))}</section>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>APPLICATION FOR WITHDRAWAL</h1><h2>FUND ACCOUNT PARTICULARS</h2><div class='boxrow'>{field('EMPLOYER REGISTRATION NUMBER', data.get('employerRegistrationNumber'))}{field('PARTICIPATION NUMBER', nhf)}</div>{line('SURNAME', data.get('surname') or common_name)}{line('OTHER NAME(S) IN FULL', data.get('otherNames'))}{line('DATE OF BIRTH/AGE', dob_age)}<h2>MORTGAGE LOAN PARTICULARS</h2>{line('Have you obtained a Mortgage Loan under the Fund?', data.get('hasMortgageLoan'))}{line('Mortgage Account No', data.get('mortgageAccountNo'))}{line('Mortgage Institution Name/Address', data.get('mortgageInstitution'))}{line('Amount of Loan Obtained', data.get('mortgageLoanAmount'))}{line('Balance on Loan', data.get('mortgageLoanBalance'))}{line('Reason for Withdrawal', data.get('mortgageWithdrawalReason') or 'Retirement from employment')}<div class='sign'>{field('SIGNATURE', data.get('signatureName'))}{field('DATE', data.get('mortgageWithdrawalDate'))}</div><h2>FOR FMBN USE ONLY</h2>{line("Information at 'A' Checked", '')}{line("Information at 'B' Checked", '')}{line("Information at 'C' Checked", '')}</section>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>REFUND OF NHF CONTRIBUTION FORM</h1><h2>A. PERSONAL DATA</h2>{line('Name of Contributor: Surname', data.get('surname') or common_name)}{line('Other Names', data.get('otherNames'))}{line('NHF Participation No.', nhf)}{line('Date of Birth / Age', dob_age)}{line('Permanent Home Address', data.get('permanentHomeAddress'))}{line('Next-of-Kin', data.get('nokName'))}{line('Address of Next-of-Kin', data.get('nokAddress'))}<h2>B. EMPLOYMENT RECORD - CURRENT EMPLOYMENT</h2>{line('Name of Employer', data.get('currentEmployer') or 'Nigerian Air Force')}{line('Address of Employer', data.get('employerAddress') or data.get('lastUnit'))}{line('Annual Basic Salary', data.get('annualBasicSalary'))}{line("Employer's Registration No.", data.get('employerRegistrationNumber'))}<h2>FORMER EMPLOYMENT</h2>{line('Name of Former Employer', data.get('formerEmployer'))}{line('Address of Employer', data.get('formerEmployerAddress'))}{line("Employer's Registration No. (if known)", data.get('formerEmployerRegistrationNo'))}{line('Date of Separation', data.get('dateOfSeparation'))}</section>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>REFUND OF NHF CONTRIBUTION FORM</h1><h2>C. CONTRIBUTOR'S RECORD</h2>{line('Passbook No.', data.get('passbookNo'))}{line('Cumulative Contribution to Date', data.get('cumulativeContribution'))}{line('Current Balance in Passbook', data.get('currentPassbookBalance'))}<h2>D. REFUND REQUEST DETAILS</h2>{line('Reason for Request for Refund', data.get('refundReason') or 'Retirement from employment')}<p class='small'>Please attach a copy of letter of retirement, evidence of incapability to continue and photocopy of Age/Birth Certificate where applicable.</p><h2>E. DECLARATION BY THE APPLICANT</h2><p>I, <b>{esc(common_name)}</b> do hereby declare that all the above information supplied by me is true and correct.</p><div class='sign'>{field('Signature of Applicant', data.get('signatureName'))}{field('Date', data.get('refundDeclarationDate'))}</div><h2>EMPLOYER'S ENDORSEMENT</h2>{line("Certifying Officer's Full Name", data.get('certifyingFullName'))}{line('Designation of Certifying Officer', data.get('certifyingRank'))}{line('Signature / Official Stamp', data.get('certifyingOfficerSignatureName'))}{line('Date', data.get('certifyingDate'))}</section>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<p>Head Internal Audit Dept.<br/>Federal Mortgage Bank of Nig.<br/>Abuja.</p><p>Dear HR,</p><h1>CONFIRMATION LETTER</h1><p>This is to confirm that the under mentioned staff was a former employee of your Organization:</p><table class='table'><tr><th>S/N</th><th>NAME</th><th>DATE RETIRED</th><th>NEXT-OF-KIN (IN CASE OF DEATH)</th></tr><tr><td>1</td><td>{esc(common_name)}</td><td>{esc(data.get('dateOfSeparation') or data.get('retirementDate'))}</td><td>{esc(data.get('nokName'))}</td></tr></table><p>Kindly treat their NHF request further for payment.</p><p>Yours faithfully,</p><div class='sign'>{field('For', data.get('employerName') or 'Nigerian Air Force')}{field('Date', data.get('confirmationLetterDate'))}</div></section>

    <section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<p>The District Controller,<br/>Federal Mortgage Bank of Nigeria.</p><h1>APPLICANT'S COMMERCIAL BANK ACCOUNT DETAILS</h1><h2>To be completed by the applicant</h2>{line('Name of Account', data.get('accountName') or common_name)}{line('Name of Bank', data.get('bankName'))}{line('Bank Branch', data.get('bankBranch'))}{line('Account Number', data.get('accountNumber'))}{line('Bank Verification Number (BVN)', data.get('bvn'))}{line('Bank Sort Code', data.get('bankSortCode'))}{line('Beneficiary Phone No.', data.get('phone'))}{line('E-mail Address', data.get('email'))}{line('NHF Participation No.', nhf)}{line("Applicant's Signature and Date", data.get('bankDate'))}<h2>Confirmation - To be completed by applicant's Banker</h2>{line('Confirmation of Account Number & Account Name', data.get('accountConfirmation'))}{line('Status of Account', data.get('accountStatus'))}{line('Sort Code Confirmation', data.get('sortCodeConfirmation'))}{line('Remark', data.get('bankerRemark'))}<div class='sign'>{field('Signature/Stamp & Date', '')}</div></section>
    </body></html>"""
    return HTMLResponse(html)

