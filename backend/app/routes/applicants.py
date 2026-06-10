"""Applicants API routes."""
from fastapi import APIRouter
from app.core import *
from app.routes.form9b import form9b_preview as staff_form9b_preview

router = APIRouter()



def _official_mortgage_form_html(data: Optional[dict] = None) -> str:
    """Printable Federal Mortgage/NHF package based on the reference form style."""
    data = data or {}
    logo = asset_data_uri("federal-mortgage-logo.png")

    def val(key: str, fallback: str = "") -> str:
        return esc(data.get(key) or fallback or "")

    def line(label: str, key: str = "", fallback: str = "") -> str:
        return f"<div class='line'><b>{esc(label)}</b><span>{val(key, fallback)}</span></div>"

    def blank_line(label: str) -> str:
        return f"<div class='line'><b>{esc(label)}</b><span></span></div>"

    def logo_block() -> str:
        return f"<div class='logo-wrap'>{image_html(logo, 'fmbn-logo', 'Federal Mortgage Bank of Nigeria Logo')}</div>"

    applicant_name = val('fullName')
    service_no = val('serviceNo')
    rank = val('rank')
    unit = val('lastUnit')
    return f"""<!doctype html>
<html>
<head>
<meta charset='utf-8'>
<title>Federal Mortgage / NHF Package</title>
<style>
  *{{box-sizing:border-box}}
  body{{margin:0;background:#eaf4ff;color:#111;font-family:Arial,Helvetica,sans-serif}}
  .toolbar{{position:sticky;top:0;z-index:20;background:#0f172a;color:#fff;padding:14px 20px;display:flex;gap:12px;align-items:center;justify-content:center;box-shadow:0 10px 30px rgba(15,23,42,.18)}}
  .toolbar button{{border:0;border-radius:12px;background:#0f766e;color:#fff;font-weight:900;padding:11px 18px;cursor:pointer}}
  .toolbar p{{margin:0;font-size:13px;color:#cbd5e1;font-weight:700}}
  .page{{width:210mm;min-height:297mm;background:#fff;margin:24px auto;padding:22mm 20mm 18mm;box-shadow:0 18px 60px rgba(2,8,23,.18);position:relative;overflow:hidden;page-break-after:always}}
  .watermark{{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:54px;color:rgba(20,83,45,.045);font-weight:900;letter-spacing:.04em;transform:rotate(-24deg);pointer-events:none;white-space:nowrap}}
  .logo-wrap{{text-align:center;margin-bottom:10mm;position:relative;z-index:1}}
  .fmbn-logo{{width:68mm;max-height:35mm;object-fit:contain}}
  h1{{font-size:18px;text-align:center;text-decoration:underline;margin:4mm 0 8mm;text-transform:uppercase;letter-spacing:.03em;position:relative;z-index:1}}
  h2{{font-size:14px;text-decoration:underline;margin:8mm 0 4mm;text-transform:uppercase;position:relative;z-index:1}}
  p{{font-size:13px;line-height:1.55;position:relative;z-index:1}}
  .line{{display:grid;grid-template-columns:72mm 1fr;gap:5mm;align-items:end;min-height:8mm;border-bottom:1px solid #111;margin:2.1mm 0;font-size:12.5px;position:relative;z-index:1}}
  .line b{{font-weight:800;text-transform:uppercase;font-size:11.5px}}
  .line span{{min-height:6mm}}
  .two{{display:grid;grid-template-columns:1fr 1fr;gap:9mm;position:relative;z-index:1}}
  .box{{border:1px solid #111;padding:4mm;margin:4mm 0;min-height:18mm;position:relative;z-index:1}}
  table{{width:100%;border-collapse:collapse;margin-top:5mm;position:relative;z-index:1}}
  td,th{{border:1px solid #111;padding:3mm;font-size:12px;text-align:left;vertical-align:top}}
  .sign-grid{{display:grid;grid-template-columns:1fr 1fr;gap:14mm;margin-top:12mm;position:relative;z-index:1}}
  .note{{font-size:12px;color:#334155;border-left:4px solid #0f766e;padding-left:10px;background:#f0fdfa;padding-top:8px;padding-bottom:8px}}
  .header-fields{{display:grid;grid-template-columns:1fr 1fr;gap:7mm;margin-bottom:8mm;position:relative;z-index:1}}
  @media print{{body{{background:#fff}}.toolbar{{display:none}}.page{{box-shadow:none;margin:0;width:210mm;min-height:297mm}}}}
</style>
</head>
<body>
<div class='toolbar'><button onclick='window.print()'>Print / Save as PDF</button><p>Official blank Mortgage/NHF package. Applicant should print, hand-fill, sign, scan and upload.</p></div>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>SMS UPDATE FORM</h1>
<div class='header-fields'><div>{blank_line('Applicant Name')}{line('Service Number','serviceNo',service_no)}{line('Rank','rank',rank)}</div><div>{line('Unit','lastUnit',unit)}{blank_line('NHF Number')}{blank_line('Date')}</div></div>
<p>Kindly provide the following details below to enable us effect the necessary update on the National Housing Fund record.</p>
{blank_line('Date of Appointment')}{blank_line('Employer Name')}{blank_line('NHF Number')}{blank_line('First Name')}{blank_line('Last Name')}{blank_line('Middle Name')}{blank_line('IPPIS / Staff ID / Oracle No')}{blank_line('Sex')}{blank_line('Date of Birth')}{blank_line('Home / Office Address')}{blank_line('Mobile Number')}{blank_line('Active Email Address')}{blank_line('Name of Bank')}{blank_line('Bank Account No')}{blank_line('NIN')}{blank_line('BVN')}{blank_line('Next of Kin Name')}{blank_line('Next of Kin Address')}{blank_line('Next of Kin Mobile Number')}{blank_line('Relationship with Next of Kin')}{blank_line('Signature / Date')}
</section>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>Application for Withdrawal</h1>
<h2>A. Fund Account Particulars</h2>{blank_line('Employer Registration Number')}{blank_line('Participation Number')}{blank_line('Surname')}{blank_line('Other Name(s) in Full')}{blank_line('Date of Birth / Age')}
<h2>B. Mortgage Loan Particulars</h2>{blank_line('Have you obtained a mortgage loan under the Fund?')}{blank_line('Mortgage Account No')}{blank_line('Mortgage Institution Name / Address')}{blank_line('Amount of Loan Obtained')}{blank_line('Balance on Loan')}{blank_line('Reason for Withdrawal')}
<div class='sign-grid'><div>{blank_line('Applicant Signature')}</div><div>{blank_line('Date')}</div></div><h2>For FMBN Use Only</h2>{blank_line("Information at 'A' Checked")}{blank_line("Information at 'B' Checked")}{blank_line("Information at 'C' Checked")}
</section>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>Refund of NHF Contribution Form</h1>
<h2>A. Personal Data</h2>{blank_line('Name of Contributor: Surname')}{blank_line('Other Names')}{blank_line('NHF Participation No')}{blank_line('Date of Birth / Age')}{blank_line('Permanent Home Address')}{blank_line('Next-of-Kin')}{blank_line('Address of Next-of-Kin')}
<h2>B. Employment Record - Current Employment</h2>{blank_line('Name of Employer')}{blank_line('Address of Employer')}{blank_line('Annual Basic Salary')}{blank_line("Employer's Registration No")}
<h2>Former Employment</h2>{blank_line('Name of Former Employer')}{blank_line('Address of Employer')}{blank_line("Employer's Registration No. if known")}{blank_line('Date of Separation')}
</section>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<h1>Refund of NHF Contribution Form</h1>
<h2>C. Contributor's Record</h2>{blank_line('Passbook No')}{blank_line('Cumulative Contribution to Date')}{blank_line('Current Balance in Passbook')}
<h2>D. Refund Request Details</h2>{blank_line('Reason for Request for Refund')}<p class='note'>Attach retirement letter, evidence of separation, photocopy of age/birth certificate where applicable, and any other supporting document requested by PAG/FMBN.</p>
<h2>E. Declaration by Applicant</h2><p>I, _______________________________________________ do hereby declare that all the information supplied by me is true and correct.</p><div class='sign-grid'><div>{blank_line('Signature of Applicant')}</div><div>{blank_line('Date')}</div></div>
<h2>Employer's Endorsement</h2>{blank_line("Certifying Officer's Full Name")}{blank_line('Designation of Certifying Officer')}{blank_line('Signature / Official Stamp')}{blank_line('Date')}
</section>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<p>Head Internal Audit Department<br/>Federal Mortgage Bank of Nigeria<br/>Abuja.</p><p>Dear Sir/Madam,</p><h1>Confirmation Letter</h1><p>This is to confirm that the under mentioned personnel is/was an employee of the Nigerian Air Force for the purpose of National Housing Fund processing.</p><table><tr><th>S/N</th><th>Name</th><th>Service Number</th><th>Date Retired</th><th>Next of Kin</th></tr><tr><td>1</td><td>{applicant_name or '&nbsp;'}</td><td>{service_no or '&nbsp;'}</td><td>&nbsp;</td><td>&nbsp;</td></tr></table><p>Kindly treat the NHF request further for payment/processing.</p><div class='sign-grid'><div>{blank_line('For Nigerian Air Force')}</div><div>{blank_line('Date')}</div></div></section>
<section class='page'><div class='watermark'>FEDERAL MORTGAGE</div>{logo_block()}<p>The District Controller,<br/>Federal Mortgage Bank of Nigeria.</p><h1>Applicant's Commercial Bank Account Details</h1><h2>To be completed by the applicant</h2>{blank_line('Name of Account')}{blank_line('Name of Bank')}{blank_line('Bank Branch')}{blank_line('Account Number')}{blank_line('Bank Verification Number')}{blank_line('Bank Sort Code')}{blank_line('Beneficiary Phone No')}{blank_line('Email Address')}{blank_line('NHF Participation No')}{blank_line("Applicant's Signature and Date")}<h2>Confirmation - To be completed by applicant's banker</h2>{blank_line('Confirmation of Account Number and Account Name')}{blank_line('Status of Account')}{blank_line('Sort Code Confirmation')}{blank_line('Remark')}{blank_line('Signature / Stamp and Date')}</section>
</body></html>"""


@router.get("/api/mortgage-form-template", response_class=HTMLResponse)
@router.get("/api/mortgage-form-template/preview", response_class=HTMLResponse)
def mortgage_form_template(download: bool = False):
    headers = {}
    if download:
        headers["Content-Disposition"] = "attachment; filename=Federal_Mortgage_NHF_Form.html"
    return HTMLResponse(_official_mortgage_form_html({}), headers=headers)


@router.get("/api/application/documents/{document_id}/download")
def applicant_download_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found")
    doc = db.query(ApplicantDocument).filter(ApplicantDocument.id == document_id, ApplicantDocument.application_id == app_row.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Uploaded document not found")
    content, media_type = decode_document_payload(doc)
    filename = safe_download_name(doc.file_name, f"document_{document_id}")
    return Response(content=content, media_type=media_type, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@router.get("/api/application/documents/{document_id}/preview")
def applicant_preview_document(document_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found")
    doc = db.query(ApplicantDocument).filter(ApplicantDocument.id == document_id, ApplicantDocument.application_id == app_row.id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Uploaded document not found")
    content, media_type = decode_document_payload(doc)
    filename = safe_download_name(doc.file_name, f"document_{document_id}")
    return Response(content=content, media_type=media_type, headers={"Content-Disposition": f'inline; filename="{filename}"', "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=300"})


class CertificateReviewRequest(BaseModel):
    decision: str = "Approve"
    note: Optional[str] = ""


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



ATTACHMENT_DOCUMENT_LABELS = {
    "signature": "Applicant Signature",
    "passport": "Passport Photograph",
    "meansOfId": "Means of Identification",
    "enlistmentLetter": "Enlistment Letter",
    "retirementApplicationLetter": "Retirement Application Letter",
    "nhisEmployeePassport": "NHIS Employee Passport",
    "nhisSpousePassport": "NHIS Spouse Passport",
    "nhisChild1Passport": "NHIS Child 1 Passport",
    "nhisChild2Passport": "NHIS Child 2 Passport",
    "nhisChild3Passport": "NHIS Child 3 Passport",
    "nhisChild4Passport": "NHIS Child 4 Passport",
    "completedMortgageForm": "Completed Mortgage/NHF Form Package",
    "mortgagePassbook": "NHF Passbook",
    "birthCertificate": "Birth Certificate / Age Declaration",
    "mortgageSupportingLetter": "Mortgage Supporting Letter",
    "bankStatement": "Bank Statement",
    "appointmentLetter": "Appointment Letter",
    "separationLetter": "Separation / Retirement Letter",
}


def _attachment_filename(field: str, value):
    if isinstance(value, dict):
        return value.get("name") or value.get("fileName") or f"{field}.bin"
    if isinstance(value, str):
        return value.rsplit("/", 1)[-1] or f"{field}.bin"
    return f"{field}.bin"


def _attachment_data(value):
    if isinstance(value, dict):
        return value.get("dataUrl") or value.get("fileData") or value.get("data") or ""
    if isinstance(value, str) and value.startswith("data:"):
        return value
    return ""


def sync_applicant_documents_from_payload(db: Session, app_row: Application, data: dict) -> dict:
    """Persist uploaded applicant attachments to ApplicantDocument and strip heavy base64 from draft payload.

    This keeps Next/Save Draft fast after the first upload and makes documents visible in PMG.
    """
    attachments = data.get("attachments") or {}
    if not isinstance(attachments, dict):
        return data
    sanitized = dict(attachments)
    changed = False
    for field, value in list(attachments.items()):
        if not value:
            continue
        payload = _attachment_data(value)
        document_type = ATTACHMENT_DOCUMENT_LABELS.get(field, field)
        existing_doc = db.query(ApplicantDocument).filter(
            ApplicantDocument.application_id == app_row.id,
            ApplicantDocument.document_type == document_type,
        ).order_by(ApplicantDocument.id.desc()).first()
        if payload:
            file_name = _attachment_filename(field, value)
            file_path, file_size, mime_type, cleaned_name = save_document_file(app_row.id, file_name, payload)
            if existing_doc:
                existing_doc.file_name = cleaned_name
                existing_doc.file_data = ""
                existing_doc.file_path = file_path
                existing_doc.file_size = file_size
                existing_doc.mime_type = mime_type
                existing_doc.storage_version = "filesystem_v1"
                existing_doc.status = "Pending Review"
                existing_doc.review_note = ""
                existing_doc.uploaded_at = datetime.utcnow()
                doc = existing_doc
            else:
                doc = ApplicantDocument(
                    application_id=app_row.id,
                    document_type=document_type,
                    file_name=cleaned_name,
                    file_data="",
                    file_path=file_path,
                    file_size=file_size,
                    mime_type=mime_type,
                    storage_version="filesystem_v1",
                    status="Pending Review",
                )
                db.add(doc)
                db.flush()
            sanitized[field] = {
                "name": doc.file_name,
                "type": doc.mime_type,
                "size": int(doc.file_size or 0),
                "documentId": doc.id,
                "status": doc.status,
            }
            changed = True
        elif isinstance(value, dict) and value.get("documentId"):
            sanitized[field] = {
                "name": value.get("name") or value.get("fileName") or (existing_doc.file_name if existing_doc else "Saved file"),
                "type": value.get("type") or value.get("mimeType") or (existing_doc.mime_type if existing_doc else "application/octet-stream"),
                "size": int(value.get("size") or (existing_doc.file_size if existing_doc else 0) or 0),
                "documentId": value.get("documentId"),
                "status": value.get("status") or (existing_doc.status if existing_doc else "Pending Review"),
            }
    if changed:
        data = dict(data)
        data["attachments"] = sanitized
    return data

@router.post("/api/application")
def submit_application(payload: ApplicationRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ensure_applicant_portal_open(db, "submissionOpen")
    data = payload.model_dump()
    if getattr(user, "personnel_type", "") == "Next of Kin / Deceased Personnel":
        data["caseType"] = "NOK_DECEASED"
        data.setdefault("deceasedServiceNo", user.service_number)
        data.setdefault("personnelType", "Next of Kin / Deceased Personnel")
    validate_application_submission(data)
    existing = db.query(Application).filter(Application.user_id == user.id).first()
    if existing:
        if not application_is_editable(existing):
            raise HTTPException(status_code=403, detail="PMG has started review. You can no longer edit directly; raise a query instead.")
        was_rejected = str(getattr(existing, "status", "") or "").lower() == "rejected" or bool(getattr(existing, "rejected_at", None))
        data = sync_applicant_documents_from_payload(db, existing, data)
        existing.payload = json.dumps(data)
        existing.certificate_collection_location = data.get("certificateCollectionLocation") or getattr(existing, "certificate_collection_location", "") or ""
        existing.status = "Submitted"
        existing.workflow_state = "SUBMITTED"
        existing.pmg_status = "Pending Review"
        existing.pag_status = "Pending"
        existing.pig_status = "Not Applicable" if data.get("caseType") == "NOK_DECEASED" else "Pending"
        existing.nhis_status = "Submitted"
        existing.mortgage_status = "Pending PAG Review" if str(data.get("mortgageApplicable") or "") == "Yes" else "Not Applicable"
        if was_rejected:
            existing.rejection_reason = ""
            existing.rejected_by = ""
            existing.rejected_at = None
            existing.completed_at = None
            existing.archived_at = None
            existing.form9b_status = "Pending"
            existing.form9b_url = None
            existing.form9b_payload = "{}"
            existing.form9b_locked = False
            existing.form9b_finalized_at = None
            existing.applicant_form9b_status = "Pending Applicant Review"
            existing.applicant_form9b_query = ""
            existing.applicant_form9b_decision_at = ""
            existing.pag_query = ""
            existing.pig_query = ""
            existing.mortgage_query = ""
            existing.pig_id_status = "Not Started"
            existing.pig_id_number = ""
            existing.pig_id_payload = "{}"
            existing.pig_id_generated_at = None
            existing.pig_id_printed_at = None
            existing.pig_id_issued_at = None
            existing.applicant_id_review_status = "Not Sent"
            existing.applicant_id_review_note = ""
            existing.applicant_id_reviewed_at = None
        transition_application(existing, db, "SUBMIT_APPLICATION", "APPLICANT", user.service_number, "Applicant reapplied after rejection" if was_rejected else "Applicant updated and resubmitted application")
        existing.updated_at = datetime.utcnow()
    else:
        existing = Application(user_id=user.id, payload="{}", status="Submitted", workflow_state="SUBMITTED", pmg_status="Pending Review", pag_status="Pending", pig_status=("Not Applicable" if data.get("caseType") == "NOK_DECEASED" else "Pending"), form9b_status=("Not Applicable" if data.get("caseType") == "NOK_DECEASED" else "Pending"), nhis_status="Submitted", mortgage_status=("Pending PAG Review" if str(data.get("mortgageApplicable") or "") == "Yes" else "Not Applicable"), certificate_collection_location=data.get("certificateCollectionLocation") or "")
        db.add(existing)
        db.flush()
        data = sync_applicant_documents_from_payload(db, existing, data)
        existing.payload = json.dumps(data)
        transition_application(existing, db, "SUBMIT_APPLICATION", "APPLICANT", user.service_number, "Applicant submitted application")
    audit(db, "APPLICANT", user.service_number, "Submitted application", "application", existing.id, data.get("fullName", ""))
    db.commit(); db.refresh(existing)
    run_discrepancy_check(existing, db)
    db.refresh(existing)
    return {"message": "Application submitted successfully", "application": build_application(existing, db)}


@router.post("/api/application/draft")
def save_application_draft(payload: ApplicationRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ensure_applicant_portal_open(db, "submissionOpen")
    data = payload.model_dump()
    if getattr(user, "personnel_type", "") == "Next of Kin / Deceased Personnel":
        data["caseType"] = "NOK_DECEASED"
        data.setdefault("deceasedServiceNo", user.service_number)
        data.setdefault("personnelType", "Next of Kin / Deceased Personnel")
    existing = db.query(Application).filter(Application.user_id == user.id).first()
    if existing and not application_is_editable(existing):
        raise HTTPException(status_code=403, detail="PMG has started review. You can no longer edit this application directly; raise a query instead.")
    if existing:
        was_rejected = str(getattr(existing, "status", "") or "").lower() == "rejected" or bool(getattr(existing, "rejected_at", None))
        was_submitted = (not was_rejected) and (str(existing.status or "").lower().startswith("submitted") or str(getattr(existing, "workflow_state", "")).upper() not in {"DRAFT", ""})
        data = sync_applicant_documents_from_payload(db, existing, data)
        existing.payload = json.dumps(data)
        existing.certificate_collection_location = data.get("certificateCollectionLocation") or getattr(existing, "certificate_collection_location", "") or ""
        existing.updated_at = datetime.utcnow()
        existing.last_action_at = datetime.utcnow()
        if was_rejected or not was_submitted:
            existing.status = "Draft"
            existing.workflow_state = "DRAFT"
            existing.pmg_status = "Not Submitted"
            existing.pag_status = "Not Sent"
            existing.pig_status = "Not Sent"
            existing.form9b_status = "Not Started"
            existing.nhis_status = "Draft"
            existing.mortgage_status = "Draft"
            existing.rejection_reason = ""
            existing.rejected_by = ""
            existing.rejected_at = None
    else:
        existing = Application(
            user_id=user.id,
            payload="{}",
            status="Draft",
            workflow_state="DRAFT",
            pmg_status="Not Submitted",
            pag_status="Not Sent",
            pig_status="Not Sent",
            form9b_status="Not Started",
            nhis_status="Draft",
            mortgage_status="Draft",
            certificate_collection_location=data.get("certificateCollectionLocation") or "",
        )
        db.add(existing)
        db.flush()
        data = sync_applicant_documents_from_payload(db, existing, data)
        existing.payload = json.dumps(data)
        transition_application(existing, db, "SAVE_DRAFT", "APPLICANT", user.service_number, "Applicant saved application draft")
    audit(db, "APPLICANT", user.service_number, "Saved application draft", "application", existing.id, data.get("fullName", ""))
    db.commit(); db.refresh(existing)
    return {"message": "Draft saved successfully", "application": build_application(existing, db)}

@router.get("/api/application")
def get_application(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    return {"application": build_application(app_row, db) if app_row else None}




@router.get("/api/application/summary")
def get_application_summary(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Lightweight applicant dashboard payload.

    Avoids build_application() because that loads documents, timelines, versions,
    messages, discrepancies and other heavy objects that are not needed just to
    paint the dashboard. The full /api/application endpoint is still used by the
    editable application form.
    """
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row:
        return {"application": None}
    data = json.loads(row.payload or "{}") if getattr(row, "payload", None) else {}
    cert = latest_certificate(row, db)
    passport_present = bool(data.get("passportDataUrl") or data.get("passport"))
    app = {
        "id": row.id,
        "caseType": data.get("caseType") or ("NOK_DECEASED" if getattr(user, "personnel_type", "") == "Next of Kin / Deceased Personnel" else "RETIREMENT"),
        "fullName": data.get("fullName") or data.get("nokFullName") or user.service_number,
        "rank": data.get("rank") or data.get("deceasedRank") or "",
        "personnelType": data.get("personnelType") or getattr(user, "personnel_type", ""),
        "deceasedName": data.get("deceasedName") or "",
        "deceasedServiceNo": data.get("deceasedServiceNo") or user.service_number,
        "certificateCollectionLocation": getattr(row, "certificate_collection_location", "") or data.get("certificateCollectionLocation", ""),
        "status": row.status,
        "pmgStatus": row.pmg_status,
        "pagStatus": row.pag_status,
        "pigStatus": row.pig_status,
        "form9bStatus": row.form9b_status,
        "form9bUrl": row.form9b_url,
        "form9bLocked": form9b_is_final_locked(row),
        "form9bFinalizedAt": row.form9b_finalized_at.isoformat() if getattr(row, "form9b_finalized_at", None) else None,
        "applicantForm9bStatus": getattr(row, "applicant_form9b_status", ""),
        "applicantIdReviewStatus": getattr(row, "applicant_id_review_status", "Not Sent"),
        "applicantIdReviewNote": getattr(row, "applicant_id_review_note", ""),
        "pigIdStatus": getattr(row, "pig_id_status", "Not Started"),
        "pigIdNumber": getattr(row, "pig_id_number", ""),
        "mortgageStatus": row.mortgage_status,
        "nhisStatus": row.nhis_status,
        "passportDataUrl": "uploaded" if passport_present else "",
        "certificateNotificationSent": str(getattr(row, "pmg_status", "")) == "Certificate Collection Instruction Sent",
        "rejectionReason": getattr(row, "rejection_reason", "") or "",
        "rejectedBy": getattr(row, "rejected_by", "") or "",
        "rejectedAt": row.rejected_at.isoformat() if getattr(row, "rejected_at", None) else None,
        "pagQuery": row.pag_query,
        "createdAt": row.created_at.isoformat() if row.created_at else None,
        "submittedAt": row.created_at.isoformat() if row.created_at else None,
        "updatedAt": row.updated_at.isoformat() if row.updated_at else None,
        "completedAt": row.completed_at.isoformat() if row.completed_at else None,
        "archivedAt": row.archived_at.isoformat() if row.archived_at else None,
        "certificateStatus": getattr(cert, "status", "Not Started") if cert else "Not Started",
        "workflow": operational_workflow(row, db),
        "finalCompletionReadiness": final_completion_readiness(row, db),
    }
    return {"application": app}


@router.get("/api/queries")
def applicant_queries(page: int = 1, page_size: int = 20, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    if not app_row:
        return {"queries": [], "pagination": {"page": 1, "pageSize": 20, "total": 0, "pages": 1}}
    page = max(1, int(page or 1)); page_size = min(max(1, int(page_size or 20)), 100)
    q = db.query(QueryTicket).filter(QueryTicket.application_id == app_row.id).order_by(QueryTicket.created_at.desc())
    total = q.count(); rows = q.offset((page-1)*page_size).limit(page_size).all()
    return {"queries": [serialize_query(r) for r in rows], "pagination": {"page": page, "pageSize": page_size, "total": total, "pages": max(1, (total + page_size - 1)//page_size)}}

@router.post("/api/queries/{query_id}/respond")
def respond_to_query(query_id: int, payload: QueryResponseRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found")
    ticket = db.query(QueryTicket).filter(QueryTicket.id == query_id, QueryTicket.application_id == app_row.id).first()
    if not ticket:
        raise HTTPException(status_code=404, detail="Query not found")
    ticket.response_message = payload.message
    ticket.response_attachment_name = payload.attachmentName or ""
    ticket.response_attachment_data = payload.attachmentData or ""
    ticket.status = "Responded - Awaiting PMG Review"
    ticket.responded_at = datetime.utcnow()
    app_row.status = "Query Responded"
    app_row.pmg_status = "Applicant Responded to Query"
    transition_application(app_row, db, "RESPOND_TO_QUERY", "APPLICANT", user.service_number, payload.message or "Applicant responded to PMG query")
    db.commit()
    return {"message": "Query response submitted successfully. PMG will review your response.", "query": serialize_query(ticket), "application": build_application(app_row, db)}

@router.put("/api/application")
def update_application(payload: ApplicationUpdateRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ensure_applicant_portal_open(db, "submissionOpen")
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="No submitted application found")
    if not application_is_editable(row):
        raise HTTPException(status_code=403, detail="PMG has started review. You can no longer edit directly; raise a query instead.")
    current = json.loads(row.payload or "{}")
    current.update(payload.model_dump(exclude_unset=True))
    row.payload = json.dumps(current)
    row.status = "Submitted - Updated by Applicant"
    touch_application(row)
    audit(db, "APPLICANT", user.service_number, "Updated submitted application", "application", row.id, "")
    db.commit()
    run_discrepancy_check(row, db)
    db.refresh(row)
    return {"message": "Submitted details updated successfully", "application": build_application(row, db)}

@router.get("/api/application-preview", response_class=HTMLResponse)
def application_preview(token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    auth_token = token or ""
    if not auth_token and authorization and authorization.startswith("Bearer "):
        auth_token = authorization.replace("Bearer ", "").strip()
    user = db.query(User).filter(User.auth_token == auth_token).first() if auth_token else None
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row:
        raise HTTPException(status_code=404, detail="No submitted application found")
    data = build_application(row, db) or {}
    editable = application_is_editable(row)
    passport = data.get("passportDataUrl") or ""
    def val(k): return esc(data.get(k) or "")
    def section(title, keys):
        lines = ''.join([f"<tr><td>{esc(labelize_backend(k))}</td><td>{val(k) or '—'}</td></tr>" for k in keys])
        return f"<h2>{esc(title)}</h2><table>{lines}</table>"
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>Submitted Application Details</title><style>
    body{{font-family:Arial,Helvetica,sans-serif;background:#eef6ff;margin:0;padding:28px;color:#111}}.page{{width:860px;background:white;margin:0 auto;padding:42px 54px;box-shadow:0 18px 55px rgba(0,0,0,.15);position:relative}}.actions{{width:860px;margin:0 auto 18px;display:flex;gap:12px;flex-wrap:wrap}}button,a.btn{{padding:12px 18px;border:0;border-radius:10px;background:#0369a1;color:white;font-weight:800;text-decoration:none;cursor:pointer}}a.edit{{background:#047857}}.photo{{position:absolute;right:54px;top:42px;width:118px;height:140px;border:2px solid #111;object-fit:cover}}h1{{font-size:22px;text-align:center;text-decoration:underline;margin:0 150px 18px}}h2{{font-size:15px;background:#e0f2fe;border:1px solid #111;padding:8px;margin:22px 0 0}}table{{width:100%;border-collapse:collapse}}td{{border:1px solid #333;padding:8px;font-size:13px}}td:first-child{{width:285px;font-weight:700;background:#f8fafc}}.meta{{font-size:13px;text-align:center;margin-bottom:16px}}.watermark{{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:72px;color:rgba(3,105,161,.035);font-weight:900;transform:rotate(-25deg);pointer-events:none}}@media print{{body{{background:white;padding:0}}.actions{{display:none}}.page{{box-shadow:none;margin:0;width:auto}}}}
    </style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button>{'<a class="btn edit" href="/apply?edit=1">Edit Submitted Details</a>' if editable else '<span style="padding:12px 18px;border-radius:10px;background:#e2e8f0;color:#475569;font-weight:800">Editing locked by PMG review</span>'}</div><section class='page'><div class='watermark'>NAFPSS</div>{image_html(passport,'photo','Passport')}<h1>SUBMITTED APPLICATION DETAILS</h1><p class='meta'><b>Service No:</b> {esc(user.service_number)} &nbsp; | &nbsp; <b>Status:</b> {esc(row.status)} &nbsp; | &nbsp; <b>Submitted:</b> {esc(row.created_at.strftime('%Y-%m-%d %H:%M') if row.created_at else '')}</p>
    {section('Personal Details',['fullName','rank','serviceNo','afs','lastUnit','dateOfBirth','stateOfOrigin','height','bloodGroup','distinguishingMarks'])}
    {section('Contact Information',['phone','email','permanentHomeAddress'])}
    {section('Next of Kin',['nokName','nokRelationship','nokPhone','nokAddress','nokEmail','altNokName','altNokRelationship','altNokPhone','altNokAddress','altNokEmail'])}
    {section('Bank Details',['bankName','accountNumber','bankBranch','bvn','bankSortCode','bankDate'])}
    {section('NHIS / AFSHIP',['nhisSurname','nhisFirstName','nhisMiddleName','nhisRank','nhisServiceNo','nhisSex','nhisMaritalStatus','nhisBloodGroup','nhisProviderName','nhisSpouseSurname','nhisSpouseFirstName','nhisChild1Name','nhisChild2Name','nhisChild3Name','nhisChild4Name'])}
    {section('Federal Mortgage / NHF Summary',['nhfNumber','nhfParticipationNumber','nhfEmployerRegNumber','withdrawalReason','dateOfRetirement','passbookNo','cumulativeContribution','currentBalance','mortgageBankName','mortgageAccountNo'])}
    </section></body></html>"""
    return HTMLResponse(html)

def labelize_backend(k: str) -> str:
    out = ''
    for ch in k:
        if ch.isupper(): out += ' '
        out += ch
    return out[:1].upper() + out[1:]

@router.get("/api/form9b")
def get_form9b(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app_row = db.query(Application).filter(Application.user_id == user.id).first()
    if not app_row or not app_row.form9b_url or app_row.form9b_status not in ["Released to Applicant", "Applicant Approved", "Applicant Query", "Final Approved"]:
        return {"status": "Pending", "message": "PMG has not released Form 9B yet."}
    return {"status": app_row.form9b_status, "url": "/api/form9b-preview", "applicantStatus": getattr(app_row, "applicant_form9b_status", "Pending Applicant Review")}

@router.get("/api/form9b-preview", response_class=HTMLResponse)
def applicant_form9b_preview(token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    auth_token = token or ""
    if not auth_token and authorization and authorization.startswith("Bearer "):
        auth_token = authorization.replace("Bearer ", "").strip()
    user = db.query(User).filter(User.auth_token == auth_token).first() if auth_token else None
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row or not row.form9b_url or row.form9b_status not in ["Released to Applicant", "Applicant Approved", "Applicant Query", "Final Approved"]:
        raise HTTPException(status_code=404, detail="Form 9B is not yet released by PMG")
    return staff_form9b_preview(row.id, db, True)

@router.post("/api/form9b/decision")
def applicant_form9b_decision(payload: Form9BApplicantDecisionRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row or not row.form9b_url or row.form9b_status not in ["Released to Applicant", "Applicant Approved", "Applicant Query", "Final Approved"]:
        raise HTTPException(status_code=400, detail="Form 9B is not available for applicant decision")
    note = (payload.note or "").strip()
    if payload.decision == "Approve":
        row.applicant_form9b_status = "Applicant Approved"
        row.applicant_form9b_query = ""
        row.form9b_status = "Applicant Approved"
        row.pmg_status = "Form 9B Accepted by Applicant"
        transition_application(row, db, "APPLICANT_APPROVE_FORM9B", "APPLICANT", user.service_number, note or "Applicant approved Form 9B")
        mark_completed_if_ready(row, db)
        message = "Form 9B approved by applicant"
    else:
        if not note:
            raise HTTPException(status_code=400, detail="Please enter your Form 9B query before submitting")
        row.applicant_form9b_status = "Applicant Raised Query"
        row.applicant_form9b_query = note
        row.form9b_status = "Applicant Query"
        row.pmg_status = "Applicant Raised Form 9B Query"
        transition_application(row, db, "APPLICANT_QUERY_FORM9B", "APPLICANT", user.service_number, note)
        ticket = QueryTicket(application_id=row.id, raised_by_role="APPLICANT", raised_by_name=user.service_number, subject="Applicant Form 9B Query", message=note, status="Pending PMG Response")
        db.add(ticket)
        message = "Form 9B query submitted to PMG"
    row.applicant_form9b_decision_at = datetime.utcnow().isoformat()
    touch_application(row)
    db.commit()
    return {"message": message, "application": build_application(row, db)}

@router.get("/api/certificate")
def applicant_certificate(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row:
        return {"status": "Pending", "message": "No application found", "certificate": None}
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first()
    if not cert:
        return {"status": "Pending", "message": "051 PMG has not generated your digital certificate yet.", "certificate": None}
    return {"status": cert.status, "url": "/api/certificate-preview", "certificate": serialize_digital_certificate(cert)}

@router.get("/api/certificate-preview", response_class=HTMLResponse)
def applicant_certificate_preview(token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    auth_token = token or ""
    if not auth_token and authorization and authorization.startswith("Bearer "):
        auth_token = authorization.replace("Bearer ", "").strip()
    user = db.query(User).filter(User.auth_token == auth_token).first() if auth_token else None
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    row = db.query(Application).filter(Application.user_id == user.id).first()
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first() if row else None
    if not cert:
        raise HTTPException(status_code=404, detail="Digital certificate is not yet generated")
    return HTMLResponse(render_digital_certificate_booklet(row, cert, db))

@router.post("/api/certificate/review")
def applicant_certificate_review(payload: CertificateReviewRequest = CertificateReviewRequest(), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(Application).filter(Application.user_id == user.id).first()
    cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first() if row else None
    if not cert:
        raise HTTPException(status_code=404, detail="Digital certificate is not yet generated")
    decision = (payload.decision or "Approve").strip().lower()
    note = (payload.note or "").strip()
    if decision in {"query", "correction", "raise query", "request correction"}:
        if not note:
            raise HTTPException(status_code=400, detail="Type the certificate correction/query before submitting it to 051 PMG.")
        cert.status = "Applicant Query"; cert.reviewed_by_service_number = user.service_number; cert.updated_at = datetime.utcnow()
        row.pmg_status = "Applicant Raised Certificate Query"
        db.add(QueryTicket(application_id=row.id, raised_by_role="APPLICANT", raised_by_name=user.service_number, subject="Digital Certificate Query", message=note, status="Pending PMG Action", created_at=datetime.utcnow()))
        transition_application(row, db, "CERTIFICATE_QUERY", "APPLICANT", user.service_number, note)
        applicant = db.query(User).filter(User.id == row.user_id).first()
        audit(db, "APPLICANT", user.service_number, "Raised digital certificate query", "application", row.id, note)
        db.commit()
        return {"message": "Certificate query sent to 051 PMG. The certificate will return for review after correction.", "certificate": serialize_digital_certificate(cert), "application": build_application(row, db)}
    cert.status = "Applicant Reviewed"; cert.reviewed_by_service_number = user.service_number; cert.reviewed_at = datetime.utcnow(); cert.updated_at = datetime.utcnow()
    row.pmg_status = "Digital Certificate Reviewed by Applicant"; transition_application(row, db, "CERTIFICATE_REVIEWED", "APPLICANT", user.service_number, "Applicant approved digital certificate")
    readiness = mark_completed_if_ready(row, db)
    audit(db, "APPLICANT", user.service_number, "Approved digital retirement certificate", "application", row.id, cert.certificate_number)
    db.commit()
    return {"message": "Digital certificate approved. 051 PMG can now send your certificate collection instruction.", "certificate": serialize_digital_certificate(cert), "completionReadiness": readiness, "application": build_application(row, db)}

@router.get("/api/notifications")
def applicant_notifications(page: int = 1, page_size: int = 20, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    r = db.query(Application).filter(Application.user_id == user.id).first()
    notes = []
    page = max(1, int(page or 1)); page_size = min(max(1, int(page_size or 20)), 100)
    saved_query = db.query(ApplicantNotification).filter(ApplicantNotification.user_id == user.id).order_by(ApplicantNotification.created_at.desc())
    saved_total = saved_query.count()
    saved = saved_query.offset((page-1)*page_size).limit(page_size).all()
    for n in saved:
        notes.append({"title": n.title, "message": n.message, "type": n.notification_type, "applicationId": n.application_id, "createdAt": n.created_at.isoformat() if n.created_at else None})
    if r:
        cert = db.query(DigitalCertificate).filter(DigitalCertificate.application_id == r.id).order_by(DigitalCertificate.created_at.desc()).first()
        if cert and cert.status == "Pending Applicant Review": notes.append({"title":"Digital certificate ready for review", "message":"051 PMG has generated your digital certificate. Review it before collection instruction is released.", "type":"certificate_review", "createdAt": cert.created_at.isoformat() if cert.created_at else None})
        if r.form9b_status == "Released to Applicant": notes.append({"title":"Form 9B released", "message":"Review and approve/query your Form 9B.", "createdAt": r.updated_at.isoformat() if r.updated_at else None})
        if r.pmg_status == "Returned with Query": notes.append({"title":"PMG query", "message":"PMG returned your application for correction.", "createdAt": r.updated_at.isoformat() if r.updated_at else None})
        if r.status == "Completed": notes.append({"title":"Case completed", "message":"Your completed case is now in the archive/bulk room.", "createdAt": r.completed_at.isoformat() if r.completed_at else None})
    return {"notifications": notes[:page_size], "pagination": {"page": page, "pageSize": page_size, "total": max(saved_total, len(notes)), "pages": max(1, (max(saved_total, len(notes)) + page_size - 1)//page_size)}}



@router.get("/api/retirement-id")
def applicant_retirement_id(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row or not getattr(row, "pig_id_number", ""):
        return {"status": "Pending", "message": "057 PIG has not generated your retirement ID yet.", "retirementId": None}
    return {"status": getattr(row, "pig_id_status", "Not Started"), "reviewStatus": getattr(row, "applicant_id_review_status", "Not Sent"), "url": "/api/retirement-id-preview", "retirementId": {"idNumber": row.pig_id_number, "payload": json.loads(getattr(row, "pig_id_payload", "{}") or "{}"), "status": row.pig_id_status, "reviewStatus": row.applicant_id_review_status, "reviewNote": row.applicant_id_review_note}}

@router.get("/api/retirement-id-preview", response_class=HTMLResponse)
def applicant_retirement_id_preview(token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    auth_token = token or ""
    if not auth_token and authorization and authorization.startswith("Bearer "):
        auth_token = authorization.replace("Bearer ", "").strip()
    user = db.query(User).filter(User.auth_token == auth_token).first() if auth_token else None
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row or not getattr(row, "pig_id_number", ""):
        raise HTTPException(status_code=404, detail="057 PIG retirement ID is not yet generated")
    return HTMLResponse(render_retirement_id_card(row, db))

@router.post("/api/retirement-id/review")
def applicant_retirement_id_review(payload: RetirementIdApplicantDecisionRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    row = db.query(Application).filter(Application.user_id == user.id).first()
    if not row or not getattr(row, "pig_id_number", ""):
        raise HTTPException(status_code=404, detail="057 PIG retirement ID is not yet generated")
    note = (payload.note or "").strip()
    if payload.decision == "Approve":
        row.applicant_id_review_status = "Applicant Approved"
        row.applicant_id_review_note = ""
        row.pig_id_status = "Approved for Print"
        msg = "Retirement ID approved. 057 PIG can now print your ID card."
        audit(db, "APPLICANT", user.service_number, "Approved 057 PIG retirement ID", "application", row.id, row.pig_id_number)
    else:
        if not note:
            raise HTTPException(status_code=400, detail="Please enter the correction required before submitting.")
        row.applicant_id_review_status = "Correction Requested"
        row.applicant_id_review_note = note
        row.pig_id_status = "Correction Requested"
        ticket = QueryTicket(application_id=row.id, raised_by_role="APPLICANT", raised_by_name=user.service_number, subject="Retirement ID Correction Request", message=note, status="Pending 057 PIG Response")
        db.add(ticket)
        msg = "Correction request sent to 057 PIG."
        audit(db, "APPLICANT", user.service_number, "Requested correction on 057 PIG retirement ID", "application", row.id, note)
    row.applicant_id_reviewed_at = datetime.utcnow()
    touch_application(row)
    db.commit()
    return {"message": msg, "application": build_application(row, db), "retirementId": {"idNumber": row.pig_id_number, "status": row.pig_id_status, "reviewStatus": row.applicant_id_review_status}}
