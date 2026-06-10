"""057 PIG API routes for clearance approval and retirement ID production."""
from fastapi import APIRouter
from fastapi.responses import HTMLResponse
from app.core import *

router = APIRouter()

@router.post("/api/admin/applications/{application_id}/pig-decision")
def pig_decision(application_id: int, payload: ClearanceDecisionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if row.pig_status == "Cleared" and payload.decision == "Cleared":
        if not getattr(row, "pig_id_number", ""):
            ensure_retirement_id(row, db, staff.role, staff.display_name, force=False)
            db.commit()
        return {"message": "057 PIG approval has already been recorded. No repeated approval was added.", "application": build_application(row, db)}
    if row.pig_status in ["Not Sent", "", None]:
        row.pig_status = "Pending"
    if row.pig_status not in ["Pending", "Query", "On Hold", "Returned", "Cleared"]:
        raise HTTPException(status_code=400, detail=f"057 PIG cannot decide this case from current status: {row.pig_status}")
    row.pig_status = payload.decision
    row.pig_query = payload.note or ""
    if payload.decision == "Cleared":
        transition_application(row, db, "PIG_CLEAR", staff.role, staff.display_name, payload.note or "057 PIG approved/cleared case")
        ensure_retirement_id(row, db, staff.role, staff.display_name, force=False)
        message = "057 PIG approval recorded. Retirement ID generated and sent to applicant for review."
    elif payload.decision == "Query":
        row.pig_id_status = "On Hold"
        transition_application(row, db, "PIG_QUERY", staff.role, staff.display_name, payload.note or "057 PIG queried case")
        message = "057 PIG query recorded."
    else:
        row.pig_id_status = "On Hold"
        transition_application(row, db, "PIG_QUERY", staff.role, staff.display_name, payload.note or payload.decision)
        message = f"057 PIG decision recorded: {payload.decision}"
    mark_completed_if_ready(row, db)
    db.commit()
    return {"message": message, "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pig-retirement-id/generate")
def generate_pig_retirement_id(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if row.pig_status in ["Not Sent", "", None]:
        row.pig_status = "Pending"
    if row.pig_status not in ["Pending", "Cleared"]:
        raise HTTPException(status_code=400, detail=f"057 PIG ID generation is not allowed from current status: {row.pig_status}")
    if row.pig_status != "Cleared":
        row.pig_status = "Cleared"
        transition_application(row, db, "PIG_CLEAR", staff.role, staff.display_name, payload.note or "057 PIG approved case and generated retirement ID")
    ensure_retirement_id(row, db, staff.role, staff.display_name, force=True)
    db.commit()
    return {"message": "Retirement ID generated and sent to applicant for review.", "application": build_application(row, db)}


@router.get("/api/admin/applications/{application_id}/pig-retirement-id/details")
def get_pig_retirement_id_details(application_id: int, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if row.pig_status in ["Not Sent", "", None]:
        row.pig_status = "Pending"
    payload = json.loads(getattr(row, "pig_id_payload", "{}") or "{}")
    if not payload:
        payload = retirement_id_payload_for(row, db)
    return {"retirementId": payload, "application": build_application(row, db)}

@router.put("/api/admin/applications/{application_id}/pig-retirement-id/details")
def update_pig_retirement_id_details(application_id: int, payload: PigRetirementIdUpdateRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if row.pig_status in ["Not Sent", "", None]:
        row.pig_status = "Pending"
    current = json.loads(getattr(row, "pig_id_payload", "{}") or "{}") or retirement_id_payload_for(row, db)
    incoming = payload.model_dump(exclude_none=True)
    note = str(incoming.pop("note", "") or "").strip()
    for key, value in incoming.items():
        if value is not None:
            current[key] = value
    if not current.get("idNumber"):
        current["idNumber"] = getattr(row, "pig_id_number", "") or retirement_id_number_for(row)
    row.pig_id_number = current.get("idNumber") or row.pig_id_number or retirement_id_number_for(row)
    row.pig_id_payload = json.dumps(current)
    row.pig_id_status = "Awaiting Applicant Review"
    row.applicant_id_review_status = "Pending Applicant Review"
    row.applicant_id_review_note = ""
    row.pig_id_generated_at = datetime.utcnow()
    touch_application(row)
    user = db.query(User).filter(User.id == row.user_id).first()
    if user:
        db.add(ApplicantNotification(user_id=user.id, application_id=row.id, title="057 PIG retirement ID updated", message="057 PIG has updated your retirement ID details. Please review the corrected ID on your dashboard.", notification_type="pig_retirement_id", created_by=staff.display_name))
    audit(db, staff.role, staff.display_name, "Updated 057 PIG retirement ID details", "application", row.id, note or row.pig_id_number)
    db.commit()
    return {"message": "Retirement ID details saved and re-released to applicant for review.", "retirementId": current, "application": build_application(row, db)}

@router.get("/api/admin/applications/{application_id}/pig-retirement-id/preview", response_class=HTMLResponse)
def staff_pig_retirement_id_preview(application_id: int, token: Optional[str] = None, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    auth_token = token or ""
    if not auth_token and authorization and authorization.startswith("Bearer "):
        auth_token = authorization.replace("Bearer ", "").strip()
    staff = db.query(StaffUser).filter(StaffUser.auth_token == auth_token).first() if auth_token else None
    if not staff:
        raise HTTPException(status_code=401, detail="Authentication required")
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if row.pig_status != "Cleared":
        raise HTTPException(status_code=403, detail="057 PIG must approve/clear this case before retirement ID preview.")
    if not getattr(row, "pig_id_number", ""):
        ensure_retirement_id(row, db, staff.role, staff.display_name, force=False)
        db.commit()
    return HTMLResponse(render_retirement_id_card(row, db))

@router.post("/api/admin/applications/{application_id}/pig-retirement-id/print")
def mark_pig_retirement_id_printed(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if getattr(row, "applicant_id_review_status", "") != "Applicant Approved":
        raise HTTPException(status_code=400, detail="Applicant must approve the retirement ID before printing.")
    row.pig_id_status = "Printed"
    row.pig_id_printed_at = datetime.utcnow()
    touch_application(row)
    audit(db, staff.role, staff.display_name, "Printed 057 PIG retirement ID", "application", row.id, payload.note or row.pig_id_number)
    db.commit()
    return {"message": "Retirement ID marked as printed.", "application": build_application(row, db)}

@router.post("/api/admin/applications/{application_id}/pig-retirement-id/issue")
def mark_pig_retirement_id_issued(application_id: int, payload: StaffActionRequest, staff: StaffUser = Depends(get_current_staff), db: Session = Depends(get_db)):
    require_role(staff, "PIG")
    row = get_application_or_404(application_id, db)
    if getattr(row, "pig_id_status", "") not in {"Printed", "Ready for Collection"}:
        raise HTTPException(status_code=400, detail="Retirement ID should be printed before issue/collection.")
    row.pig_id_status = "Issued"
    row.pig_id_issued_at = datetime.utcnow()
    touch_application(row)
    audit(db, staff.role, staff.display_name, "Issued 057 PIG retirement ID", "application", row.id, payload.note or row.pig_id_number)
    db.commit()
    return {"message": "Retirement ID marked as issued/collected.", "application": build_application(row, db)}
