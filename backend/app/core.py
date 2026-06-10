"""Core database models, schemas, dependencies, and shared services for the NAF Personnel Separation API.

Phase 2 keeps business behaviour intact while moving the monolithic backend into an app package.
Future phases can move each group from this compatibility core into smaller model/schema/service files.
"""
from datetime import datetime, timedelta
import json
import os
import smtplib
import urllib.request
import urllib.error
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import secrets
import base64
import csv
import shutil
import hashlib
import hmac
import zipfile
import re
from io import StringIO, BytesIO
from pathlib import Path
from typing import Optional, Literal, List, Tuple

from fastapi import FastAPI, Depends, HTTPException, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response, StreamingResponse, RedirectResponse
from pydantic import BaseModel, EmailStr, ConfigDict
from dotenv import load_dotenv
from sqlalchemy import Boolean, Column, DateTime, Integer, String, Text, create_engine, or_
from sqlalchemy.orm import declarative_base, sessionmaker, Session

APP_DIR = Path(__file__).resolve().parent
BASE_DIR = APP_DIR.parent
load_dotenv(BASE_DIR / ".env")

APP_ENV = os.getenv("APP_ENV", "development").strip().lower()

def _truthy(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}

def _normalise_database_url(url: str) -> str:
    """Accept common PostgreSQL URL formats and make them SQLAlchemy-ready."""
    url = (url or "").strip()
    if not url:
        # Phase 23B is PostgreSQL-only. This default is for local Docker/PostgreSQL setup.
        url = "postgresql+psycopg2://postgres:YOUR_POSTGRES_PASSWORD@localhost:5432/naf_retirement1"
    # Many hosting providers expose postgres://; SQLAlchemy expects postgresql://.
    if url.startswith("postgres://"):
        url = "postgresql+psycopg2://" + url[len("postgres://"):]
    elif url.startswith("postgresql://") and "+" not in url.split("://", 1)[0]:
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url

DATABASE_URL = _normalise_database_url(os.getenv("DATABASE_URL", ""))
DB_DIALECT = DATABASE_URL.split(":", 1)[0].split("+", 1)[0]
IS_POSTGRESQL = DB_DIALECT == "postgresql"
IS_SQLITE = False
if not IS_POSTGRESQL:
    raise RuntimeError("Phase 23B requires PostgreSQL. Set DATABASE_URL=postgresql+psycopg2://user:password@host:5432/dbname in backend/.env")
ALLOW_DEMO_SEED = _truthy("ALLOW_DEMO_SEED", "false")
FORCE_DEFAULT_PASSWORD_CHANGE = _truthy("FORCE_DEFAULT_PASSWORD_CHANGE", "true")

IS_LOCAL_ENV = APP_ENV in {"local", "development", "dev", "demo", "test"}
IS_PRODUCTION_ENV = APP_ENV in {"production", "prod"}

DEFAULT_SECRET_PLACEHOLDERS = {
    "", "replace_with_a_long_random_secret_key_before_deployment",
    "change_this_to_a_long_random_secret", "dev-only-change-me",
}

def production_security_warnings() -> list[str]:
    """Return configuration warnings without breaking localhost/demo mode."""
    warnings = []
    secret = (os.getenv("SECRET_KEY") or "").strip()
    if IS_PRODUCTION_ENV:
        if secret in DEFAULT_SECRET_PLACEHOLDERS or len(secret) < 32:
            warnings.append("SECRET_KEY is weak or still a placeholder.")
        if ALLOW_DEMO_SEED:
            warnings.append("ALLOW_DEMO_SEED=true in production.")
        if not FORCE_DEFAULT_PASSWORD_CHANGE:
            warnings.append("FORCE_DEFAULT_PASSWORD_CHANGE=false in production.")
        if mail_provider() == "demo":
            warnings.append("MAIL_PROVIDER=demo in production.")
    return warnings


engine_kwargs = {
    "pool_pre_ping": True,
    "pool_size": int(os.getenv("DB_POOL_SIZE", "20")),
    "max_overflow": int(os.getenv("DB_MAX_OVERFLOW", "40")),
    "pool_timeout": int(os.getenv("DB_POOL_TIMEOUT", "30")),
    "pool_recycle": int(os.getenv("DB_POOL_RECYCLE", "1800")),
    "connect_args": {
        "connect_timeout": int(os.getenv("DB_CONNECT_TIMEOUT", "10")),
        "application_name": os.getenv("DB_APPLICATION_NAME", "naf_separation_api"),
    },
}
engine = create_engine(DATABASE_URL, **engine_kwargs)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

UNIT_ROLE_LABELS = {"PMG": "051 PMG", "PAG": "081 PAG", "PIG": "057 PIG"}
def unit_role_label(role: str) -> str:
    return UNIT_ROLE_LABELS.get(role, role or "")


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    service_number = Column(String(80), unique=True, index=True, nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password = Column(String(255), default="")
    authority_type = Column(String(255), nullable=False)
    signal_authority = Column(String(255), nullable=False)
    personnel_type = Column(String(80), nullable=False)
    is_verified = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    verification_token = Column(String(120), unique=True, index=True)
    verification_sent_at = Column(DateTime, nullable=True)
    auth_token = Column(String(120), unique=True, index=True)
    last_login_at = Column(DateTime, nullable=True)
    last_login_ip = Column(String(80), default="")
    failed_login_count = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class StaffUser(Base):
    __tablename__ = "staff_users"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(80), unique=True, index=True, nullable=False)
    password = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False)
    display_name = Column(String(120), nullable=False)
    service_number = Column(String(80), default="")
    rank = Column(String(120), default="")
    pmg_role = Column(String(20), default="CLERK")
    is_active = Column(Boolean, default=True)
    force_password_change = Column(Boolean, default=False)
    auth_token = Column(String(120), unique=True, index=True)
    failed_login_count = Column(Integer, default=0)
    locked_until = Column(DateTime, nullable=True)
    last_login_at = Column(DateTime, nullable=True)
    last_login_ip = Column(String(80), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class Application(Base):
    __tablename__ = "applications"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    payload = Column(Text, nullable=False)
    status = Column(String(80), default="Submitted")
    workflow_state = Column(String(80), default="SUBMITTED", index=True)
    pmg_status = Column(String(80), default="Pending Review")
    pag_status = Column(String(80), default="Not Sent")
    pig_status = Column(String(80), default="Not Sent")
    pag_query = Column(Text, default="")
    pag_financial_remarks = Column(Text, default="")
    pag_clearance_memo_name = Column(String(255), default="")
    pag_clearance_memo_data = Column(Text, default="")
    pag_reviewed_at = Column(String(80), default="")
    pag_salary_status = Column(String(80), default="Not Reviewed")
    pag_loan_status = Column(String(80), default="Not Reviewed")
    pag_allowance_status = Column(String(80), default="Not Reviewed")
    pag_deduction_status = Column(String(80), default="Not Reviewed")
    pag_net_position = Column(String(120), default="")
    pag_liability_amount = Column(String(120), default="")
    pag_decision_reason = Column(String(160), default="")
    pag_hold_reason = Column(Text, default="")
    pag_authority_status = Column(String(80), default="Not Prepared")
    pag_prepared_by = Column(String(160), default="")
    pag_prepared_at = Column(String(80), default="")
    pag_reviewer_name = Column(String(160), default="")
    pag_reviewer_rank = Column(String(120), default="")
    pag_final_approved_by = Column(String(160), default="")
    pag_final_approved_at = Column(String(80), default="")
    pag_financial_document_name = Column(String(255), default="")
    pag_financial_document_data = Column(Text, default="")
    pig_query = Column(Text, default="")
    # 057 PIG Retirement ID production fields
    pig_id_status = Column(String(80), default="Not Started")
    pig_id_number = Column(String(120), default="")
    pig_id_payload = Column(Text, default="{}")
    pig_id_generated_at = Column(DateTime, nullable=True)
    pig_id_printed_at = Column(DateTime, nullable=True)
    pig_id_issued_at = Column(DateTime, nullable=True)
    applicant_id_review_status = Column(String(80), default="Not Sent")
    applicant_id_review_note = Column(Text, default="")
    applicant_id_reviewed_at = Column(DateTime, nullable=True)
    form9b_status = Column(String(80), default="Pending")
    form9b_url = Column(String(500), nullable=True)
    form9b_payload = Column(Text, default="{}")
    form9b_version = Column(Integer, default=0)
    form9b_locked = Column(Boolean, default=False)
    form9b_finalized_at = Column(DateTime, nullable=True)
    form9b_recalled_at = Column(DateTime, nullable=True)
    form9b_recall_reason = Column(Text, default="")
    applicant_form9b_status = Column(String(80), default="Pending Applicant Review")
    applicant_form9b_query = Column(Text, default="")
    applicant_form9b_decision_at = Column(String(80), default="")
    nhis_status = Column(String(80), default="Submitted")
    dhml_officer_name = Column(String(255), default="")
    dhml_officer_signature = Column(String(255), default="")
    dhml_completion_date = Column(String(80), default="")
    mortgage_status = Column(String(80), default="Pending PAG Review")
    mortgage_query = Column(Text, default="")
    mortgage_clearance_note = Column(Text, default="")
    certificate_collection_location = Column(String(160), default="")
    rejection_reason = Column(Text, default="")
    rejected_by = Column(String(160), default="")
    rejected_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    archived_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)
    last_action_at = Column(DateTime, default=datetime.utcnow)

class PersonnelMaster(Base):
    __tablename__ = "personnel_master"
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(255), nullable=False)
    service_number = Column(String(80), unique=True, index=True, nullable=False)
    rank = Column(String(120), default="")
    unit = Column(String(255), default="")
    afs = Column(String(120), default="")
    date_of_birth = Column(String(80), default="")
    state_of_origin = Column(String(120), default="")
    date_of_enlistment = Column(String(80), default="")
    date_of_last_promotion = Column(String(80), default="")
    trade_category = Column(String(160), default="")
    authority_for_retirement = Column(String(255), default="")
    reason_type_retirement = Column(String(255), default="")
    master_payload = Column(Text, default="{}")
    created_by = Column(String(120), default="PMG")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)

class Discrepancy(Base):
    __tablename__ = "discrepancies"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    field_name = Column(String(120), nullable=False)
    expected_value = Column(Text, default="")
    submitted_value = Column(Text, default="")
    status = Column(String(80), default="Open")
    created_at = Column(DateTime, default=datetime.utcnow)

class QueryTicket(Base):
    __tablename__ = "query_tickets"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    raised_by_role = Column(String(20), default="PMG")
    raised_by_name = Column(String(120), default="")
    subject = Column(String(255), default="Application Correction Required")
    message = Column(Text, default="")
    response_message = Column(Text, default="")
    response_attachment_name = Column(String(255), default="")
    response_attachment_data = Column(Text, default="")
    status = Column(String(80), default="Pending Applicant Response")
    created_at = Column(DateTime, default=datetime.utcnow)
    responded_at = Column(DateTime, nullable=True)
    resolved_at = Column(DateTime, nullable=True)

class RetirementSignal(Base):
    __tablename__ = "retirement_signals"
    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(255), nullable=False)
    service_number = Column(String(80), unique=True, index=True, nullable=False)
    signal_reference = Column(String(255), default="")
    rank = Column(String(120), default="")
    category = Column(String(120), default="Officers")
    retirement_date = Column(String(80), default="")
    note = Column(Text, default="")
    source = Column(String(40), default="manual")
    import_batch = Column(String(120), default="")
    created_by = Column(String(120), default="PMG")
    created_at = Column(DateTime, default=datetime.utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    actor_role = Column(String(40), default="")
    actor_name = Column(String(160), default="")
    action = Column(String(160), default="")
    target_type = Column(String(80), default="")
    target_id = Column(Integer, nullable=True)
    details = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class WorkflowEvent(Base):
    __tablename__ = "workflow_events"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    action = Column(String(80), nullable=False)
    from_state = Column(String(80), default="")
    to_state = Column(String(80), default="")
    actor_role = Column(String(40), default="")
    actor_name = Column(String(160), default="")
    note = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)


class ApplicantNotification(Base):
    __tablename__ = "applicant_notifications"
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, index=True, nullable=False)
    application_id = Column(Integer, index=True, nullable=True)
    title = Column(String(255), default="")
    message = Column(Text, default="")
    notification_type = Column(String(80), default="general")
    created_by = Column(String(160), default="PMG")
    created_at = Column(DateTime, default=datetime.utcnow)

class ApplicantDocument(Base):
    __tablename__ = "applicant_documents"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    document_type = Column(String(160), default="General")
    file_name = Column(String(255), default="")
    # Legacy base64 payload. Kept only so old demo records remain readable.
    file_data = Column(Text, default="")
    # Phase 4: new uploads are filesystem-backed; the DB stores metadata only.
    file_path = Column(String(500), default="")
    file_size = Column(Integer, default=0)
    mime_type = Column(String(120), default="application/octet-stream")
    storage_version = Column(String(40), default="filesystem_v1")
    status = Column(String(80), default="Pending Review")
    reviewer_role = Column(String(40), default="")
    reviewer_name = Column(String(160), default="")
    review_note = Column(Text, default="")
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    reviewed_at = Column(DateTime, nullable=True)

class CaseMessage(Base):
    __tablename__ = "case_messages"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    sender_staff_id = Column(Integer, index=True, nullable=False)
    sender_role = Column(String(40), default="")
    sender_name = Column(String(160), default="")
    message = Column(Text, default="")
    action_tag = Column(String(40), default="INFO")
    status = Column(String(40), default="Open")
    resolved_by_role = Column(String(40), default="")
    resolved_by_name = Column(String(160), default="")
    resolved_at = Column(DateTime, nullable=True)
    attachment_name = Column(String(255), default="")
    attachment_data = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class Form9BVersion(Base):
    __tablename__ = "form9b_versions"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    version_number = Column(Integer, default=1)
    status = Column(String(80), default="Draft")
    payload_snapshot = Column(Text, default="{}")
    change_note = Column(Text, default="")
    created_by_role = Column(String(40), default="PMG")
    created_by_name = Column(String(160), default="")
    created_at = Column(DateTime, default=datetime.utcnow)

class DigitalCertificate(Base):
    __tablename__ = "digital_certificates"
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, index=True, nullable=False)
    certificate_number = Column(String(120), unique=True, index=True, nullable=False)
    status = Column(String(80), default="Pending Applicant Review")
    payload_snapshot = Column(Text, default="{}")
    generated_by_role = Column(String(40), default="PMG")
    generated_by_name = Column(String(160), default="")
    reviewed_by_service_number = Column(String(80), default="")
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow)

class RoleSetting(Base):
    __tablename__ = "role_settings"
    id = Column(Integer, primary_key=True, index=True)
    role = Column(String(20), unique=True, index=True, nullable=False)
    settings_json = Column(Text, default="{}")
    updated_at = Column(DateTime, default=datetime.utcnow)

# Tables are created on application startup in app.lifecycle.startup().

class RegisterRequest(BaseModel):
    serviceNumber: str
    email: EmailStr
    password: str
    confirmPassword: Optional[str] = ""
    authorityType: str
    signalAuthority: str
    personnelType: str

class VerifyRequest(BaseModel):
    token: str

class ResendVerificationRequest(BaseModel):
    email: EmailStr
    serviceNumber: Optional[str] = ""

class LoginRequest(BaseModel):
    serviceNumber: str
    email: EmailStr
    password: str

class StaffLoginRequest(BaseModel):
    username: str
    password: str

class StaffCreateRequest(BaseModel):
    name: str
    serviceNumber: str
    rank: str
    username: Optional[str] = ""
    password: str
    pmgRole: Literal["ADMIN", "CLERK"] = "CLERK"

class PmgStaffUpdateRequest(BaseModel):
    name: Optional[str] = None
    serviceNumber: Optional[str] = None
    rank: Optional[str] = None
    username: Optional[str] = None
    pmgRole: Optional[Literal["ADMIN", "CLERK"]] = None
    isActive: Optional[bool] = None

class PmgStaffPasswordResetRequest(BaseModel):
    password: str

class ApplicantAccountUpdateRequest(BaseModel):
    serviceNumber: Optional[str] = None
    email: Optional[EmailStr] = None
    authorityType: Optional[str] = None
    signalAuthority: Optional[str] = None
    personnelType: Optional[str] = None
    isVerified: Optional[bool] = None
    isActive: Optional[bool] = None

class ApplicantPasswordResetRequest(BaseModel):
    password: str

class StaffActionRequest(BaseModel):
    note: Optional[str] = ""
    form9bUrl: Optional[str] = ""
    subject: Optional[str] = ""
    certificateCollectionLocation: Optional[str] = ""
    # Phase 8: 7-page booklet certificate data captured by 051 PMG.
    # This remains optional so older frontend calls still work.
    certificateData: dict = {}

class RetirementSignalRequest(BaseModel):
    fullName: str
    serviceNumber: str
    signalReference: Optional[str] = ""
    rank: Optional[str] = ""
    category: Optional[str] = "Officers"
    retirementDate: Optional[str] = ""
    note: Optional[str] = ""

class RetirementSignalImportRequest(BaseModel):
    csvText: str
    category: Literal["Officers", "Airmen/Airwomen", "Deceased Personnel"] = "Officers"

class CertificateNotificationRequest(BaseModel):
    message: Optional[str] = ""
    pickupLocation: Optional[str] = ""

class SettingsRequest(BaseModel):
    settings: dict = {}

class ChangePasswordRequest(BaseModel):
    currentPassword: str
    newPassword: str
    confirmPassword: str

class UpdateStaffUsernameRequest(BaseModel):
    username: str

class SystemControlRequest(BaseModel):
    registrationOpen: bool = True
    loginOpen: bool = True
    submissionOpen: bool = True
    maintenanceMode: bool = False
    maintenanceMessage: Optional[str] = ""
    shutdownReason: Optional[str] = ""

class RestoreDatabaseRequest(BaseModel):
    fileName: str
    fileData: str
    confirmation: str

class CaseMessageRequest(BaseModel):
    message: str
    actionTag: Optional[str] = "INFO"
    attachmentName: Optional[str] = ""
    attachmentData: Optional[str] = ""

class CaseMessageStatusRequest(BaseModel):
    status: str = "Resolved"

class DocumentRequest(BaseModel):
    documentType: str = "General"
    fileName: str = ""
    fileData: str = ""

class DocumentDecisionRequest(BaseModel):
    decision: Literal["Approve", "Reject"]
    note: Optional[str] = ""

class BulkActionRequest(BaseModel):
    applicationIds: List[int]
    action: Literal["send_pag", "send_pig", "release_form9b", "reject", "archive_completed"]
    note: Optional[str] = ""

class QueryResponseRequest(BaseModel):
    message: str
    attachmentName: Optional[str] = ""
    attachmentData: Optional[str] = ""

class QueryDecisionRequest(BaseModel):
    decision: Literal["Resolve", "Reject"]
    note: Optional[str] = ""

class Form9BApplicantDecisionRequest(BaseModel):
    decision: Literal["Approve", "Query"]
    note: Optional[str] = ""

class RetirementIdApplicantDecisionRequest(BaseModel):
    decision: Literal["Approve", "Correction"]
    note: Optional[str] = ""

class Form9BFinalizeRequest(BaseModel):
    note: Optional[str] = ""

class ClearanceDecisionRequest(BaseModel):
    decision: Literal["Cleared", "Query", "On Hold"]
    note: Optional[str] = ""
    memoName: Optional[str] = ""
    memoData: Optional[str] = ""
    salaryStatus: Optional[str] = "Not Reviewed"
    loanStatus: Optional[str] = "Not Reviewed"
    allowanceStatus: Optional[str] = "Not Reviewed"
    deductionStatus: Optional[str] = "Not Reviewed"
    netPosition: Optional[str] = ""
    liabilityAmount: Optional[str] = ""
    reasonCategory: Optional[str] = ""
    holdReason: Optional[str] = ""


class PagPrepareRequest(BaseModel):
    note: Optional[str] = ""
    reviewerName: Optional[str] = ""
    reviewerRank: Optional[str] = ""
    documentName: Optional[str] = ""
    documentData: Optional[str] = ""

class PagFinalApprovalRequest(BaseModel):
    note: Optional[str] = ""
    reviewerName: Optional[str] = ""
    reviewerRank: Optional[str] = ""

class PagBulkClearRequest(BaseModel):
    applicationIds: List[int]
    note: Optional[str] = "Bulk financial clearance"

class NHISCompletionRequest(BaseModel):
    officerName: str
    officerSignature: str
    completionDate: str

class PigRetirementIdUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    idNumber: Optional[str] = ""
    fullName: Optional[str] = ""
    serviceNumber: Optional[str] = ""
    rank: Optional[str] = ""
    dateOfRetirement: Optional[str] = ""
    yearsOfService: Optional[str] = ""
    category: Optional[str] = ""
    collectionCenter: Optional[str] = ""
    passport: Optional[str] = ""
    note: Optional[str] = ""

class PersonnelMasterRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    fullName: str
    serviceNumber: str
    rank: Optional[str] = ""
    unit: Optional[str] = ""
    afs: Optional[str] = ""
    dateOfBirth: Optional[str] = ""
    stateOfOrigin: Optional[str] = ""
    dateOfEnlistment: Optional[str] = ""
    dateOfLastPromotion: Optional[str] = ""
    tradeCategory: Optional[str] = ""
    authorityForRetirement: Optional[str] = ""
    reasonTypeRetirement: Optional[str] = ""

class Form9BRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    lastRateOfPay: Optional[str] = ""
    totalQualifyingServiceForGratuity: Optional[str] = ""
    percentageOfLastPay: Optional[str] = ""
    freeServiceElements: Optional[str] = ""
    housingLoan: Optional[str] = ""
    motorcycleAdvance: Optional[str] = ""
    motorVehicleAdvance: Optional[str] = ""
    welfareLoan: Optional[str] = ""
    salaryOverpayment: Optional[str] = ""
    otherSurcharges: Optional[str] = ""
    certifyingOfficerName: Optional[str] = ""
    certifyingOfficerRank: Optional[str] = ""
    certifyingOfficerSignature: Optional[str] = ""
    certificationDate: Optional[str] = ""

class ApplicationRequest(BaseModel):
    model_config = ConfigDict(extra="allow")
    fullName: Optional[str] = ""
    rank: Optional[str] = ""
    serviceNo: Optional[str] = ""
    afs: Optional[str] = ""
    lastUnit: Optional[str] = ""
    dateOfBirth: Optional[str] = ""
    stateOfOrigin: Optional[str] = ""
    lgaOfOrigin: Optional[str] = ""
    certificateCollectionLocation: Optional[str] = ""
    height: Optional[str] = ""
    bloodGroup: Optional[str] = ""
    distinguishingMarks: Optional[str] = ""
    phone: Optional[str] = ""
    email: Optional[str] = ""
    permanentHomeAddress: Optional[str] = ""
    nokName: Optional[str] = ""
    nokRelationship: Optional[str] = ""
    nokPhone: Optional[str] = ""
    nokAddress: Optional[str] = ""
    nokEmail: Optional[str] = ""
    altNokName: Optional[str] = ""
    altNokRelationship: Optional[str] = ""
    altNokPhone: Optional[str] = ""
    altNokAddress: Optional[str] = ""
    altNokEmail: Optional[str] = ""
    bankName: Optional[str] = ""
    accountNumber: Optional[str] = ""
    bankDate: Optional[str] = ""
    attachments: dict = {}
    passportDataUrl: Optional[str] = ""

class ApplicationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="allow")


APPLICATION_REQUIRED_FIELDS = {
    "Personal Details": ["fullName","rank","serviceNo","afs","lastUnit","dateOfBirth","stateOfOrigin","lgaOfOrigin","certificateCollectionLocation","height","bloodGroup"],
    "Contact Information": ["phone","email","permanentHomeAddress"],
    "Next of Kin": ["nokName","nokRelationship","nokPhone","nokAddress"],
    "Alternate Next of Kin": ["altNokName","altNokRelationship","altNokPhone","altNokAddress"],
    "Bank Details": ["bankName","accountNumber","bankBranch","bvn","bankSortCode","bankDate"],
    "NHIS Bio-data": ["nhisSurname","nhisFirstName","nhisRank","nhisServiceNo","nhisStateOfOrigin","nhisDateOfBirth","nhisSex","nhisMaritalStatus","nhisAge","nhisBloodGroup","nhisNationalId","nhisTelephone","nhisResidentialAddress","nhisStateResidence","nhisLgaResidence","nhisEmployer","nhisProviderName","nhisProviderAddress"],
    "NHIS Dependants": ["nhisSpouseSurname","nhisSpouseFirstName","nhisSpouseDob","nhisSpouseSex","nhisSpousePhone","nhisSpouseBloodGroup","nhisChild1Name","nhisChild1Dob","nhisChild1Sex","nhisChild1BloodGroup"],
}
APPLICATION_REQUIRED_ATTACHMENTS = {
    "Bank Details": ["signature"],
    "Core Documents": ["passport","meansOfId","enlistmentLetter","retirementApplicationLetter"],
    "NHIS Passports": ["nhisEmployeePassport","nhisSpousePassport","nhisChild1Passport"],
}
# Mortgage/NHF is now handled as an offline hand-filled package.
# Applicant downloads the official blank package, completes it by hand, then uploads the scanned package for PAG review.
MORTGAGE_REQUIRED_FIELDS = {}
MORTGAGE_REQUIRED_ATTACHMENTS = ["completedMortgageForm"]
ALLOWED_UPLOAD_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
PASSPORT_DATA_URL_MAX_BYTES = 10 * 1024 * 1024

def _field_missing(data: dict, key: str) -> bool:
    return not str(data.get(key) or "").strip()

def _attachment_value(attachments: dict, key: str):
    value = (attachments or {}).get(key)
    if isinstance(value, dict):
        return value.get("name") or value.get("fileName") or value.get("dataUrl") or value.get("data") or ""
    return value

def _attachment_name(value) -> str:
    if isinstance(value, dict):
        return str(value.get("name") or value.get("fileName") or "")
    return str(value or "")

def _attachment_missing(attachments: dict, key: str) -> bool:
    return not str(_attachment_value(attachments, key) or "").strip()

def _labelize_backend_missing(key: str) -> str:
    return re.sub(r"(?<!^)([A-Z])", r" \1", key).replace("Nhis", "NHIS").replace("Bvn", "BVN").title()

def _validate_attachment_names(attachments: dict, errors: list[str]):
    for key, value in (attachments or {}).items():
        name = _attachment_name(value)
        if not name:
            continue
        suffix = Path(name).suffix.lower()
        if suffix and suffix not in ALLOWED_UPLOAD_EXTENSIONS:
            errors.append(f"{_labelize_backend_missing(key)} has an unsupported file type. Only PDF, JPG, JPEG and PNG are allowed.")

def _validate_passport_data_url(data: dict, errors: list[str]):
    raw = str(data.get("passportDataUrl") or "")
    if not raw:
        errors.append("Passport photograph is required.")
        return
    if not raw.startswith("data:image/"):
        errors.append("Passport photograph must be JPG, JPEG or PNG.")
        return
    try:
        b64 = raw.split(",", 1)[1]
        size = (len(b64) * 3) // 4
        if size > PASSPORT_DATA_URL_MAX_BYTES:
            errors.append("Passport photograph must not be greater than 10MB.")
    except Exception:
        errors.append("Passport photograph could not be validated. Upload a valid JPG/JPEG/PNG image.")

def validate_application_submission(data: dict):
    errors: list[str] = []
    attachments = data.get("attachments") or {}
    case_type = str(data.get("caseType") or "").strip().upper()
    if case_type == "NOK_DECEASED":
        nok_required = {
            "Death Claim - Part A": ["deceasedName", "deceasedServiceNo", "deceasedRank", "deceasedLastUnit", "nokFullName", "nokAddress", "nokRelationship", "nokDeclarationName"],
            "NOK Bio Data": ["nokFullName", "nokRelationship", "nokDateOfBirth", "nokAge", "nokStateOfOrigin"],
            "Contact Information": ["nokPermanentHomeAddress", "nokPhone", "nokEmail"],
            "Bank Details": ["nokBankName", "nokAccountNumber"],
        }
        for section, fields in nok_required.items():
            missing = [_labelize_backend_missing(k) for k in fields if _field_missing(data, k)]
            if missing:
                errors.append(f"{section}: missing {', '.join(missing[:8])}{'...' if len(missing) > 8 else ''}.")
        nok_required_docs = ["nokPassport", "deathCertificate", "nokMeansOfId"]
        missing_docs = [_labelize_backend_missing(k) for k in nok_required_docs if _attachment_missing(attachments, k)]
        if missing_docs:
            errors.append(f"NOK Documents: missing {', '.join(missing_docs)}.")
        _validate_attachment_names(attachments, errors)
        if errors:
            raise HTTPException(status_code=422, detail="Submission blocked: " + " ".join(errors[:10]))
        return
    for section, fields in APPLICATION_REQUIRED_FIELDS.items():
        missing = [_labelize_backend_missing(k) for k in fields if _field_missing(data, k)]
        if missing:
            errors.append(f"{section}: missing {', '.join(missing[:8])}{'...' if len(missing) > 8 else ''}.")
    for section, keys in APPLICATION_REQUIRED_ATTACHMENTS.items():
        missing = [_labelize_backend_missing(k) for k in keys if _attachment_missing(attachments, k)]
        if missing:
            errors.append(f"{section}: missing {', '.join(missing)}.")
    mortgage_applicable = str(data.get("mortgageApplicable") or "").strip()
    if mortgage_applicable not in {"Yes", "No"}:
        errors.append("Mortgage/NHF applicability must be selected as Yes or No.")
    elif mortgage_applicable == "Yes":
        missing_docs = [_labelize_backend_missing(k) for k in MORTGAGE_REQUIRED_ATTACHMENTS if _attachment_missing(attachments, k)]
        if missing_docs:
            errors.append("Mortgage/NHF: download the mortgage package, complete it by hand, scan it, then upload the completed mortgage form package.")
    _validate_attachment_names(attachments, errors)
    _validate_passport_data_url(data, errors)
    if errors:
        raise HTTPException(status_code=422, detail="Submission blocked: " + " ".join(errors[:10]))

_SCHEMA_CHECKED_FOR_PROCESS = False

def ensure_schema_once():
    """Run lightweight SQLite compatibility migrations once per process.

    This protects existing installations where the bundled SQLite database was
    created before newer columns such as users.is_active were introduced.
    """
    global _SCHEMA_CHECKED_FOR_PROCESS
    if not _SCHEMA_CHECKED_FOR_PROCESS:
        ensure_schema()
        _SCHEMA_CHECKED_FOR_PROCESS = True

def get_db():
    ensure_schema_once()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def client_ip(request: Optional[Request]) -> str:
    if not request:
        return ""
    forwarded = request.headers.get("x-forwarded-for") if hasattr(request, "headers") else ""
    if forwarded:
        return forwarded.split(",")[0].strip()[:80]
    return (request.client.host if request.client else "")[:80]

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000)
    return f"pbkdf2_sha256$120000${salt}${dk.hex()}"

def verify_password(stored: str, supplied: str) -> bool:
    stored = stored or ""
    supplied = supplied or ""
    if stored.startswith("pbkdf2_sha256$"):
        try:
            _, iterations, salt, digest = stored.split("$", 3)
            dk = hashlib.pbkdf2_hmac("sha256", supplied.encode("utf-8"), salt.encode("utf-8"), int(iterations))
            return hmac.compare_digest(dk.hex(), digest)
        except Exception:
            return False
    # Backward compatibility for old seeded/plaintext passwords. Successful login upgrades the stored password hash.
    return hmac.compare_digest(stored, supplied)

def password_is_strong(password: str) -> bool:
    password = password or ""
    if len(password) < 8:
        return False
    return any(c.isupper() for c in password) and any(c.islower() for c in password) and any(c.isdigit() for c in password)

def assert_not_locked(staff: StaffUser):
    locked_until = getattr(staff, "locked_until", None)
    if locked_until and locked_until > datetime.utcnow():
        remaining = int((locked_until - datetime.utcnow()).total_seconds() // 60) + 1
        raise HTTPException(status_code=423, detail=f"Account temporarily locked after repeated failed login attempts. Try again in about {remaining} minute(s).")

def assert_applicant_not_locked(user: User):
    locked_until = getattr(user, "locked_until", None)
    if locked_until and locked_until > datetime.utcnow():
        remaining = int((locked_until - datetime.utcnow()).total_seconds() // 60) + 1
        raise HTTPException(status_code=423, detail=f"Applicant account temporarily locked after repeated failed login attempts. Try again in about {remaining} minute(s).")


def record_applicant_login_failure(db: Session, user: User, request: Optional[Request] = None):
    user.failed_login_count = int(getattr(user, "failed_login_count", 0) or 0) + 1
    if user.failed_login_count >= 5:
        user.locked_until = datetime.utcnow() + timedelta(minutes=15)
        audit(db, "APPLICANT", user.service_number, "Applicant account locked after repeated failed login attempts", "user", user.id, client_ip(request))
    else:
        audit(db, "APPLICANT", user.service_number, "Failed applicant login attempt", "user", user.id, client_ip(request))
    db.commit()


def reset_applicant_login_failures(user: User):
    user.failed_login_count = 0
    user.locked_until = None

def ensure_schema():
    """Create PostgreSQL schema tables/indexes required for production operation."""
    Base.metadata.create_all(bind=engine)
    ensure_production_indexes()

def ensure_production_indexes():
    """Add high-impact indexes for dashboard, pagination, workflow and report queries.

    PostgreSQL IF NOT EXISTS keeps this idempotent and safe on repeated startups.
    """
    statements = [
        "CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status)",
        "CREATE INDEX IF NOT EXISTS idx_applications_workflow_state ON applications(workflow_state)",
        "CREATE INDEX IF NOT EXISTS idx_applications_created_at ON applications(created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_applications_updated_at ON applications(updated_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_applications_last_action_at ON applications(last_action_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_applications_pmg_status ON applications(pmg_status)",
        "CREATE INDEX IF NOT EXISTS idx_applications_pag_status ON applications(pag_status)",
        "CREATE INDEX IF NOT EXISTS idx_applications_pig_status ON applications(pig_status)",
        "CREATE INDEX IF NOT EXISTS idx_applications_pig_id_status ON applications(pig_id_status)",
        "CREATE INDEX IF NOT EXISTS idx_applications_archived_at ON applications(archived_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_users_service_number_lower ON users(LOWER(service_number))",
        "CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users(LOWER(email))",
        "CREATE INDEX IF NOT EXISTS idx_users_active_verified ON users(is_active, is_verified)",
        "CREATE INDEX IF NOT EXISTS idx_staff_role_active ON staff_users(role, is_active)",
        "CREATE INDEX IF NOT EXISTS idx_retirement_signals_category ON retirement_signals(category)",
        "CREATE INDEX IF NOT EXISTS idx_retirement_signals_created_at ON retirement_signals(created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_retirement_signals_service_lower ON retirement_signals(LOWER(service_number))",
        "CREATE INDEX IF NOT EXISTS idx_query_tickets_app_status ON query_tickets(application_id, status)",
        "CREATE INDEX IF NOT EXISTS idx_query_tickets_created_at ON query_tickets(created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_action ON audit_logs(actor_role, action)",
        "CREATE INDEX IF NOT EXISTS idx_workflow_events_app_created ON workflow_events(application_id, created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON applicant_notifications(user_id, created_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_documents_app_uploaded ON applicant_documents(application_id, uploaded_at DESC)",
        "CREATE INDEX IF NOT EXISTS idx_form9b_versions_app_version ON form9b_versions(application_id, version_number DESC)",
    ]
    schema_updates = [
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_login_count INTEGER DEFAULT 0",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP NULL",
    ]
    with engine.begin() as conn:
        for statement in schema_updates:
            conn.exec_driver_sql(statement)
        for statement in statements:
            conn.exec_driver_sql(statement)

def retirement_id_number_for(row: Application) -> str:
    return f"NAF/057PIG/RID/{datetime.utcnow().year}/{row.id:05d}"

def _safe_date(value: str):
    value = (value or '').strip()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d", "%d %b %Y", "%d %B %Y"):
        try:
            return datetime.strptime(value, fmt)
        except Exception:
            pass
    return None

def years_of_service_from(data: dict) -> str:
    start = _safe_date(data.get('dateOfEnlistment') or data.get('dateOfJoining') or data.get('dateJoinedService') or data.get('dateEnlisted') or '')
    end = _safe_date(data.get('dateOfRetirement') or data.get('retirementDate') or data.get('effectiveDate') or '')
    if start and end and end >= start:
        years = end.year - start.year - ((end.month, end.day) < (start.month, start.day))
        months = (end.month - start.month) % 12
        return f"{years} Year{'s' if years != 1 else ''}" + (f" {months} Month{'s' if months != 1 else ''}" if months else "")
    return str(data.get('yearsOfService') or data.get('serviceYears') or 'Not calculated')

def _format_id_date(value: str) -> str:
    dt = _safe_date(value or '')
    return dt.strftime('%d/%m/%Y') if dt else str(value or '')

def _default_expiry_date(retirement_date: str) -> str:
    base = _safe_date(retirement_date or '') or datetime.utcnow()
    try:
        return base.replace(year=base.year + 10).strftime('%d/%m/%Y')
    except ValueError:
        return base.replace(month=2, day=28, year=base.year + 10).strftime('%d/%m/%Y')

def _split_retirement_id_name(full_name: str) -> tuple[str, str]:
    parts = [p for p in str(full_name or '').strip().split() if p]
    if not parts:
        return '', ''
    if len(parts) == 1:
        return parts[0].upper(), ''
    return parts[-1].upper(), ' '.join(parts[:-1]).title()

def _stored_document_data_url(db: Session, application_id: int, document_types: list[str]) -> str:
    """Return a stored applicant document as a data URL, preferring the newest image upload.

    Used by 057 PIG retirement ID so the card always uses the applicant's
    uploaded passport/signature instead of a placeholder or stale text value.
    """
    if not application_id:
        return ""
    wanted = {str(x or "").strip().lower() for x in document_types if str(x or "").strip()}
    docs = db.query(ApplicantDocument).filter(ApplicantDocument.application_id == application_id).order_by(ApplicantDocument.uploaded_at.desc(), ApplicantDocument.id.desc()).all()
    for doc in docs:
        label = str(getattr(doc, "document_type", "") or "").strip().lower()
        name = str(getattr(doc, "file_name", "") or "").strip().lower()
        if label not in wanted and not any(x in label for x in wanted) and not any(x in name for x in wanted):
            continue
        media_type = getattr(doc, "mime_type", "") or "application/octet-stream"
        if not media_type.startswith("image/"):
            # ID cards need image sources. Skip PDFs/other docs.
            continue
        try:
            if getattr(doc, "file_path", ""):
                candidate = (UPLOAD_ROOT / doc.file_path).resolve()
                if str(candidate).startswith(str(UPLOAD_ROOT)) and candidate.exists():
                    raw = candidate.read_bytes()
                    return f"data:{media_type};base64," + base64.b64encode(raw).decode("ascii")
            if getattr(doc, "file_data", ""):
                raw, stored_mt = _parse_data_url_or_base64(doc.file_data or "")
                media_type = stored_mt or media_type
                return f"data:{media_type};base64," + base64.b64encode(raw).decode("ascii")
        except Exception:
            continue
    return ""


def retirement_id_payload_for(row: Application, db: Session) -> dict:
    data = json.loads(row.payload or '{}')
    user = db.query(User).filter(User.id == row.user_id).first()
    master = get_master_for_application(row, db)
    form9b = json.loads(row.form9b_payload or '{}') if getattr(row, 'form9b_payload', None) else {}
    merged = {**data, **(json.loads(master.master_payload or '{}') if master and master.master_payload else {}), **form9b}
    full_name = merged.get('fullName') or (master.full_name if master else '') or data.get('name') or ''
    surname, other_names = _split_retirement_id_name(full_name)
    service_no = merged.get('serviceNo') or merged.get('serviceNumber') or (user.service_number if user else '') or (master.service_number if master else '')
    rank = merged.get('rank') or (master.rank if master else '')
    retirement_date = merged.get('dateOfRetirement') or merged.get('retirementDate') or (master.reason_type_retirement if master else '')
    category = infer_category((user.personnel_type if user else '') or merged.get('personnelType') or merged.get('category'))
    dob = merged.get('dateOfBirth') or merged.get('dob') or (master.date_of_birth if master else '')
    passport_from_upload = _stored_document_data_url(db, row.id, ['Passport Photograph', 'passport'])
    signature_from_upload = _stored_document_data_url(db, row.id, ['Applicant Signature', 'signature'])
    return {
        'idNumber': getattr(row, 'pig_id_number', '') or retirement_id_number_for(row),
        'fullName': full_name,
        'surname': merged.get('surname') or surname,
        'otherNames': merged.get('otherNames') or merged.get('firstName') or other_names,
        'serviceNumber': service_no,
        'rank': rank,
        'dateOfRetirement': _format_id_date(retirement_date),
        'expiryDate': merged.get('expiryDate') or _default_expiry_date(retirement_date),
        'yearsOfService': years_of_service_from(merged),
        'height': merged.get('height') or merged.get('heightMeters') or '',
        'bloodGroup': merged.get('bloodGroup') or merged.get('bloodGrp') or merged.get('bloodType') or '',
        'dateOfBirth': _format_id_date(dob),
        'holderSignature': merged.get('holderSignature') or merged.get('signature') or merged.get('applicantSignature') or merged.get('signatureDataUrl') or signature_from_upload or '',
        'passport': passport_from_upload or merged.get('passportDataUrl') or merged.get('passport') or merged.get('passportPhoto') or merged.get('photo') or '',
        'category': category,
        'collectionCenter': getattr(row, 'certificate_collection_location', '') or merged.get('collectionCenter') or '',
        'generatedAt': datetime.utcnow().isoformat(),
    }


def ensure_retirement_id(row: Application, db: Session, actor_role: str, actor_name: str, force: bool = False) -> dict:
    if force or not getattr(row, 'pig_id_number', ''):
        row.pig_id_number = retirement_id_number_for(row)
    # Always refresh passport/signature from current applicant uploads while preserving PIG edits.
    existing = json.loads(getattr(row, 'pig_id_payload', '{}') or '{}') if getattr(row, 'pig_id_payload', None) else {}
    fresh = retirement_id_payload_for(row, db)
    if existing:
        # PIG-edited textual fields remain, but uploaded passport/signature are refreshed from source documents.
        fresh.update({k: v for k, v in existing.items() if v not in (None, '')})
        upload_passport = _stored_document_data_url(db, row.id, ['Passport Photograph', 'passport'])
        upload_signature = _stored_document_data_url(db, row.id, ['Applicant Signature', 'signature'])
        if upload_passport:
            fresh['passport'] = upload_passport
        if upload_signature and not fresh.get('holderSignature'):
            fresh['holderSignature'] = upload_signature
    if force or not getattr(row, 'pig_id_payload', '') or getattr(row, 'pig_id_payload', '{}') == '{}':
        row.pig_id_payload = json.dumps(fresh)
    row.pig_id_status = 'Awaiting Applicant Review'
    row.applicant_id_review_status = 'Pending Applicant Review'
    row.pig_id_generated_at = datetime.utcnow()
    touch_application(row)
    user = db.query(User).filter(User.id == row.user_id).first()
    if user:
        db.add(ApplicantNotification(user_id=user.id, application_id=row.id, title='057 PIG retirement ID ready for review', message='057 PIG has generated your retirement ID card. Review your passport, name, rank, retirement date and years of service before printing.', notification_type='pig_retirement_id', created_by=actor_name or '057 PIG'))
    audit(db, actor_role, actor_name or '', 'Generated 057 PIG retirement ID', 'application', row.id, row.pig_id_number)
    return json.loads(row.pig_id_payload or '{}')


def render_retirement_id_card(row: Application, db: Session) -> str:
    payload = json.loads(getattr(row, 'pig_id_payload', '{}') or '{}')
    fresh_defaults = retirement_id_payload_for(row, db)
    if not payload:
        payload = fresh_defaults
    # Always prefer the applicant's uploaded passport. This prevents the card from
    # showing the placeholder even after the applicant uploaded a passport.
    uploaded_passport = _stored_document_data_url(db, row.id, ['Passport Photograph', 'passport'])
    if uploaded_passport:
        payload['passport'] = uploaded_passport
    esc = lambda v: str(v or '').replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;')
    photo = payload.get('passport') or fresh_defaults.get('passport') or ''
    if photo and not str(photo).startswith('data:'):
        photo = 'data:image/jpeg;base64,' + str(photo)
    signature = payload.get('holderSignature') or fresh_defaults.get('holderSignature') or ''
    if signature and not str(signature).startswith('data:'):
        signature = 'data:image/png;base64,' + str(signature)
    photo_html = f"<img class='photo' src='{esc(photo)}'/>" if photo else "<div class='photo placeholder'>PASSPORT</div>"
    sig_html = f"<img class='signature' src='{esc(signature)}'/>" if signature else "<div class='signature placeholder'>SIGNATURE</div>"
    category = payload.get('category') or 'Officer'
    footer_type = 'Retired Officer' if 'officer' in str(category).lower() else 'Retired Airman'
    service_no = payload.get('serviceNumber') or fresh_defaults.get('serviceNumber') or ''
    barcode_seed = (payload.get('idNumber') or service_no or 'NAF057PIG')
    barcode_text = esc(str(barcode_seed).replace('/', ''))
    surname = esc(payload.get('surname') or fresh_defaults.get('surname') or '')
    other_names = esc(payload.get('otherNames') or fresh_defaults.get('otherNames') or '')
    return f"""
    <html><head><title>057 PIG Retirement ID</title><style>
    @page {{ size: 72mm 112mm; margin:0; }}
    * {{ box-sizing:border-box; }}
    body {{ margin:0; background:#dbe4ea; font-family:'Courier New', Courier, monospace; color:#111; }}
    .printbar {{ padding:12px; font-family:Arial,sans-serif; }}
    .printbar button {{ border:0; border-radius:10px; background:#0f172a; color:#fff; padding:10px 14px; font-weight:800; cursor:pointer; }}
    .wrap {{ min-height:100vh; display:flex; align-items:flex-start; justify-content:center; padding:16px; }}
    .card {{ width:72mm; height:112mm; position:relative; overflow:hidden; background:#fff; border:.28mm solid #111; border-radius:1.35mm; box-shadow:0 18px 45px rgba(15,23,42,.22); }}
    .top-blue {{ position:absolute; top:0; left:0; right:0; height:10.2mm; background:linear-gradient(90deg,#8fd9f4 0%,#bdf0ff 48%,#fff 100%); }}
    .title {{ position:absolute; top:1.85mm; left:2.4mm; right:1.5mm; font-family:Arial, Helvetica, sans-serif; font-weight:900; font-size:4.15mm; letter-spacing:.75mm; white-space:nowrap; color:#152a2f; overflow:hidden; }}
    .photo {{ position:absolute; top:15.2mm; left:2.4mm; width:32.2mm; height:38.2mm; object-fit:cover; object-position:center; image-orientation:from-image; border:.18mm solid #f1f5f9; background:#fb6d71; display:flex; align-items:center; justify-content:center; color:#1f2937; font-size:2.1mm; font-weight:900; }}
    .right {{ position:absolute; top:14.2mm; left:38.2mm; right:2.2mm; }}
    .label {{ font-size:2.72mm; letter-spacing:.55mm; line-height:1.05; margin-top:1.15mm; color:#111; white-space:normal; }}
    .value {{ font-size:2.82mm; font-weight:900; line-height:1.08; margin-top:.72mm; color:#050505; word-break:normal; overflow-wrap:anywhere; }}
    .value.big {{ font-size:3.15mm; letter-spacing:.12mm; }}
    .name-band {{ position:absolute; top:53.5mm; left:0; right:0; height:11.2mm; background:linear-gradient(90deg,#8bd5f6 0%,#aee7ff 50%,#d9f7ff 100%); border-top:.18mm solid #bfefff; border-bottom:.18mm solid #bfefff; }}
    .surname {{ position:absolute; left:2.1mm; top:1.05mm; font-family:Arial, Helvetica, sans-serif; font-size:4.65mm; font-weight:900; letter-spacing:.42mm; color:#050505; text-transform:uppercase; max-width:42mm; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
    .other-names {{ position:absolute; left:2.1mm; bottom:.85mm; max-width:36mm; font-size:3.25mm; font-weight:900; letter-spacing:.16mm; color:#050505; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
    .other-surname {{ position:absolute; right:2.2mm; bottom:.85mm; max-width:28mm; text-align:right; font-size:3.15mm; font-weight:900; letter-spacing:.16mm; color:#050505; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
    .holo {{ position:absolute; top:20mm; left:20mm; width:48mm; height:48mm; border-radius:50%; pointer-events:none; opacity:.27; background:radial-gradient(circle, transparent 0 36%, rgba(0,183,255,.18) 37% 40%, transparent 41% 49%, rgba(255,0,185,.18) 50% 53%, transparent 54%), conic-gradient(from 20deg, transparent, rgba(0,255,180,.30), transparent, rgba(255,0,220,.24), transparent); mix-blend-mode:multiply; }}
    .barcode {{ position:absolute; left:2.4mm; top:69mm; width:19.2mm; height:35.8mm; background:repeating-linear-gradient(90deg,#050505 0 .18mm,#fff .18mm .36mm,#050505 .36mm .58mm,#fff .58mm .96mm,#050505 .96mm 1.16mm,#fff 1.16mm 1.55mm); border:.14mm solid #111; }}
    .barcode-label {{ position:absolute; left:2.4mm; top:105.05mm; width:21.8mm; font-size:1.32mm; overflow:hidden; white-space:nowrap; }}
    .flag {{ position:absolute; left:26.5mm; top:69.4mm; width:14.2mm; height:9.4mm; display:grid; grid-template-columns:1fr 1fr 1fr; border:.12mm solid #d7e0e7; overflow:hidden; }}
    .flag span:nth-child(1), .flag span:nth-child(3) {{ background:#007a3d; }} .flag span:nth-child(2) {{ background:#fff; }}
    .chip {{ position:absolute; left:27.4mm; top:85mm; width:10.8mm; height:9.5mm; background:linear-gradient(135deg,#f2e8ae,#b99e4a); border:.25mm solid #6b5b20; border-radius:1mm; }}
    .chip:before, .chip:after {{ content:''; position:absolute; inset:1.75mm; border:.22mm solid #302713; border-radius:.7mm; }} .chip:after {{ inset:auto; width:100%; height:.22mm; left:0; top:4.55mm; background:#302713; border:0; }}
    .bio {{ position:absolute; top:68.8mm; left:43.4mm; right:2.2mm; }}
    .bio-row {{ display:grid; grid-template-columns:1fr 1fr; gap:1.25mm; margin-bottom:3.25mm; }}
    .bio-label {{ font-size:2.28mm; letter-spacing:.24mm; white-space:nowrap; overflow:visible; }}
    .bio-value {{ font-size:3.05mm; font-weight:900; margin-top:.72mm; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
    .dob-label {{ font-size:2.75mm; letter-spacing:.25mm; margin-top:.4mm; white-space:nowrap; overflow:visible; }}
    .dob-value {{ font-size:3.1mm; font-weight:900; margin-top:1mm; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
    .sig-label {{ font-size:2.42mm; letter-spacing:.12mm; margin-top:2.65mm; white-space:nowrap; overflow:visible; }}
    .signature {{ width:22mm; height:7.8mm; object-fit:contain; margin-top:.65mm; display:block; }}
    .signature.placeholder {{ border-bottom:.25mm solid #555; color:#94a3b8; font-size:1.35mm; display:flex; align-items:flex-end; justify-content:center; padding-bottom:.35mm; }}
    .footer-red {{ position:absolute; left:0; right:0; bottom:6.2mm; text-align:center; font-family:Arial, Helvetica, sans-serif; font-size:4.05mm; font-weight:900; color:#f51d31; letter-spacing:.28mm; white-space:nowrap; }}
    .footer-black {{ position:absolute; left:0; right:0; bottom:1.25mm; text-align:center; font-family:Arial, Helvetica, sans-serif; font-size:4.05mm; font-weight:900; color:#050505; letter-spacing:.22mm; white-space:nowrap; }}
    @media print {{ body {{ background:#fff; }} .printbar {{ display:none }} .wrap {{ padding:0; min-height:0; display:block; }} .card {{ box-shadow:none; border-radius:0; }} }}
    </style></head><body><div class='printbar'><button onclick='window.print()'>Print Retirement ID Card</button></div><div class='wrap'>
    <section class='card' aria-label='057 PIG Retirement ID Card'>
      <div class='top-blue'></div><div class='title'>NIGERIAN AIR FORCE</div><div class='holo'></div>
      {photo_html}
      <div class='right'>
        <div class='label'>Rank</div><div class='value'>{esc(payload.get('rank') or fresh_defaults.get('rank'))}</div>
        <div class='label'>Service Number</div><div class='value big'>{esc(service_no)}</div>
        <div class='label'>Expiry Date</div><div class='value big'>{esc(payload.get('expiryDate') or fresh_defaults.get('expiryDate'))}</div>
      </div>
      <div class='name-band'><div class='surname'>{surname}</div><div class='other-names'>{other_names}</div><div class='other-surname'>{surname}</div></div>
      <div class='barcode'></div><div class='barcode-label'>{barcode_text}</div><div class='flag'><span></span><span></span><span></span></div><div class='chip'></div>
      <div class='bio'>
        <div class='bio-row'><div><div class='bio-label'>Height</div><div class='bio-value'>{esc(payload.get('height') or fresh_defaults.get('height'))}</div></div><div><div class='bio-label'>Blood Grp</div><div class='bio-value'>{esc(payload.get('bloodGroup') or fresh_defaults.get('bloodGroup'))}</div></div></div>
        <div class='dob-label'>Date of Birth</div><div class='dob-value'>{esc(payload.get('dateOfBirth') or fresh_defaults.get('dateOfBirth'))}</div>
        <div class='sig-label'>Holder's Signature</div>{sig_html}
      </div>
      <div class='footer-red'>{esc(footer_type)}</div><div class='footer-black'>Identification Card</div>
    </section></div></body></html>"""

def database_public_info() -> dict:
    """Return safe PostgreSQL information for health checks without exposing credentials."""
    safe_url = engine.url
    return {
        "databaseEngine": safe_url.get_backend_name(),
        "databaseName": safe_url.database or "",
        "databaseHost": safe_url.host or "",
        "databasePort": safe_url.port or 5432,
        "databaseBackupMode": "postgresql-pg_dump",
    }

def require_postgresql_database():
    if not IS_POSTGRESQL:
        raise HTTPException(status_code=500, detail="PostgreSQL database is required for this build.")

def seed_staff(db: Session):
    """Seed demo staff accounts only when explicitly allowed.

    Production deployments should create staff users through a controlled admin
    process and set ALLOW_DEMO_SEED=false in the environment.
    """
    if not ALLOW_DEMO_SEED:
        return
    demo_password = (os.getenv("DEMO_STAFF_PASSWORD") or "").strip()
    if not password_is_strong(demo_password):
        raise RuntimeError("ALLOW_DEMO_SEED=true requires a strong DEMO_STAFF_PASSWORD in backend/.env")
    defaults = [
        ("admin", "ADMIN", "System Administrator", "ADMIN-ROOT", "Admin", "ADMIN"),
        ("pmg", "PMG", "051 Personnel Management Group Admin", "PMG-ADMIN", "Admin", "ADMIN"),
        ("pag", "PAG", "081 Pay and Accounts Group Admin", "PAG-ADMIN", "Admin", "ADMIN"),
        ("pig", "PIG", "057 Personnel Investigation Group Admin", "PIG-ADMIN", "Admin", "ADMIN"),
    ]
    for username, role, display, service_number, rank, pmg_role in defaults:
        password = demo_password
        row = db.query(StaffUser).filter(StaffUser.username == username).first()
        if not row:
            db.add(StaffUser(username=username, password=hash_password(password), role=role, display_name=display, service_number=service_number, rank=rank, pmg_role=pmg_role, is_active=True, force_password_change=FORCE_DEFAULT_PASSWORD_CHANGE, failed_login_count=0, locked_until=None))
        else:
            row.role = role
            row.display_name = display
            row.service_number = service_number
            row.rank = rank
            row.is_active = True
            row.failed_login_count = 0
            row.locked_until = None
            if role == "PMG" and not getattr(row, "pmg_role", None):
                row.pmg_role = "ADMIN"
            if role == "PMG" and username == "pmg":
                row.pmg_role = "ADMIN"
            if role in {"ADMIN", "PAG", "PIG"}:
                row.pmg_role = "ADMIN"
            # Keep the four baseline staff accounts reliable in local/LAN setup mode.
            # The demo password is supplied from the local .env and is never committed.
            if username in {"admin", "pmg", "pag", "pig"}:
                if not verify_password(row.password, password):
                    row.password = hash_password(password)
                row.force_password_change = bool(FORCE_DEFAULT_PASSWORD_CHANGE)
    db.commit()

def serialize_user(user: User):
    return {
        "id": user.id,
        "serviceNumber": user.service_number,
        "email": user.email,
        "authorityType": user.authority_type,
        "signalAuthority": user.signal_authority,
        "personnelType": user.personnel_type,
        "isVerified": bool(user.is_verified),
        "isActive": bool(getattr(user, "is_active", True)),
        "lastLoginAt": user.last_login_at.isoformat() if getattr(user, "last_login_at", None) else None,
        "lastLoginIp": getattr(user, "last_login_ip", "") or "",
        "createdAt": user.created_at.isoformat() if user.created_at else None,
    }

def serialize_staff(staff: StaffUser):
    return {
        "id": staff.id,
        "username": staff.username,
        "role": staff.role,
        "roleLabel": unit_role_label(staff.role),
        "displayName": staff.display_name,
        "serviceNumber": getattr(staff, "service_number", "") or "",
        "rank": getattr(staff, "rank", "") or "",
        "pmgRole": getattr(staff, "pmg_role", "CLERK") or "CLERK",
        "isActive": bool(getattr(staff, "is_active", True)),
        "forcePasswordChange": bool(getattr(staff, "force_password_change", False)),
        "lastLoginAt": staff.last_login_at.isoformat() if getattr(staff, "last_login_at", None) else None,
        "lastLoginIp": getattr(staff, "last_login_ip", "") or "",
        "createdAt": staff.created_at.isoformat() if getattr(staff, "created_at", None) else None,
    }

def serialize_master(row: Optional[PersonnelMaster]):
    if not row:
        return None
    extra = {}
    try:
        extra = json.loads(row.master_payload or "{}")
    except Exception:
        extra = {}
    base = {
        "id": row.id,
        "fullName": row.full_name,
        "serviceNumber": row.service_number,
        "rank": row.rank,
        "rankOnRetirement": extra.get("rankOnRetirement") or row.rank,
        "unit": row.unit,
        "lastUnit": extra.get("lastUnit") or row.unit,
        "afs": row.afs,
        "dateOfBirth": row.date_of_birth,
        "stateOfOrigin": row.state_of_origin,
        "dateOfEnlistment": row.date_of_enlistment,
        "dateOfEnlistmentReenlistment": extra.get("dateOfEnlistmentReenlistment") or row.date_of_enlistment,
        "dateOfLastPromotion": row.date_of_last_promotion,
        "tradeCategory": row.trade_category,
        "tradeCategoryAndDate": extra.get("tradeCategoryAndDate") or row.trade_category,
        "authorityForRetirement": row.authority_for_retirement,
        "reasonTypeRetirement": row.reason_type_retirement,
        "reasonAndTypeOfRetirement": extra.get("reasonAndTypeOfRetirement") or row.reason_type_retirement,
    }
    base.update(extra)
    base.update({
        "id": row.id,
        "fullName": row.full_name,
        "serviceNumber": row.service_number,
        "rank": base.get("rankOnRetirement") or row.rank,
        "unit": base.get("lastUnit") or row.unit,
        "lastUnit": base.get("lastUnit") or row.unit,
        "afs": row.afs,
        "dateOfBirth": row.date_of_birth,
    })
    return base



def get_public_base_url(request: Optional[Request] = None) -> str:
    configured = (os.getenv("APP_BASE_URL") or "").strip().rstrip("/")
    if configured:
        return configured
    if request:
        return str(request.base_url).rstrip("/")
    return "http://127.0.0.1:5000"

def env_bool(name: str, default: str = "False") -> bool:
    return (os.getenv(name) or default).strip().lower() in ("1", "true", "yes", "on")

EMAIL_PLACEHOLDERS = {
    "",
    "your_email@gmail.com",
    "your_new_app_password",
    "your_app_password",
    "PUT_YOUR_GMAIL_APP_PASSWORD_HERE",
    "PASTE_YOUR_GMAIL_APP_PASSWORD_HERE",
    "PASTE_YOUR_BREVO_API_KEY_HERE",
    "PASTE_YOUR_SENDGRID_API_KEY_HERE",
    "PASTE_YOUR_MAILJET_API_KEY_HERE",
    "PASTE_YOUR_MAILJET_SECRET_KEY_HERE",
    "PASTE_YOUR_ELASTICEMAIL_API_KEY_HERE",
    "DEMO_MODE_NO_REAL_EMAIL",
}

def mail_provider() -> str:
    # Demo mode is the safe default for development. Real email providers can be re-enabled during deployment.
    return (os.getenv("MAIL_PROVIDER") or "demo").strip().lower()

def smtp_config() -> dict:
    # Real SMTP configuration is read from backend/.env.
    # Gmail modes:
    #   TLS: MAIL_SERVER=smtp.gmail.com, MAIL_PORT=587, MAIL_USE_TLS=True, MAIL_USE_SSL=False
    #   SSL: MAIL_SERVER=smtp.gmail.com, MAIL_PORT=465, MAIL_USE_TLS=False, MAIL_USE_SSL=True
    return {
        "server": (os.getenv("MAIL_SERVER") or "smtp.gmail.com").strip(),
        "port": int(os.getenv("MAIL_PORT") or "587"),
        "use_tls": env_bool("MAIL_USE_TLS", "True"),
        "use_ssl": env_bool("MAIL_USE_SSL", "False"),
        "username": (os.getenv("MAIL_USERNAME") or "").strip(),
        "password": (os.getenv("MAIL_PASSWORD") or "").strip(),
        "default_sender": (os.getenv("MAIL_DEFAULT_SENDER") or os.getenv("MAIL_USERNAME") or "").strip(),
        "sender_name": (os.getenv("MAIL_SENDER_NAME") or "NAF Personnel Separation System").strip(),
        "timeout": int(os.getenv("SMTP_TIMEOUT") or "30"),
    }

def smtp_ready() -> bool:
    cfg = smtp_config()
    return cfg["server"] and cfg["username"] not in EMAIL_PLACEHOLDERS and cfg["password"] not in EMAIL_PLACEHOLDERS and cfg["default_sender"] not in EMAIL_PLACEHOLDERS

def brevo_ready() -> bool:
    key = (os.getenv("BREVO_API_KEY") or "").strip()
    sender = (os.getenv("MAIL_DEFAULT_SENDER") or os.getenv("MAIL_USERNAME") or "").strip()
    return key not in EMAIL_PLACEHOLDERS and sender not in EMAIL_PLACEHOLDERS

def sendgrid_ready() -> bool:
    key = (os.getenv("SENDGRID_API_KEY") or "").strip()
    sender = (os.getenv("MAIL_DEFAULT_SENDER") or os.getenv("MAIL_USERNAME") or "").strip()
    return key not in EMAIL_PLACEHOLDERS and sender not in EMAIL_PLACEHOLDERS

def mailjet_ready() -> bool:
    api_key = (os.getenv("MAILJET_API_KEY") or "").strip()
    secret_key = (os.getenv("MAILJET_SECRET_KEY") or "").strip()
    sender = (os.getenv("MAIL_DEFAULT_SENDER") or os.getenv("MAIL_USERNAME") or "").strip()
    return api_key not in EMAIL_PLACEHOLDERS and secret_key not in EMAIL_PLACEHOLDERS and sender not in EMAIL_PLACEHOLDERS

def elasticemail_ready() -> bool:
    key = (os.getenv("ELASTICEMAIL_API_KEY") or "").strip()
    sender = (os.getenv("MAIL_DEFAULT_SENDER") or os.getenv("MAIL_USERNAME") or "").strip()
    return key not in EMAIL_PLACEHOLDERS and sender not in EMAIL_PLACEHOLDERS

def send_json_post(url: str, headers: dict, payload: dict, timeout: int = 30) -> Tuple[int, str]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.getcode(), resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise HTTPException(status_code=502, detail=f"Email API rejected the request ({exc.code}). {body[:500]}")
    except TimeoutError as exc:
        raise HTTPException(status_code=502, detail=f"Email API request timed out over HTTPS. Check internet/firewall. Error: {str(exc)}")
    except OSError as exc:
        raise HTTPException(status_code=502, detail=f"Email API network connection failed over HTTPS. Check internet/firewall. Error: {str(exc)}")

def send_brevo_email(recipient: str, subject: str, body: str):
    if not brevo_ready():
        raise HTTPException(status_code=503, detail="Brevo is not configured. Add BREVO_API_KEY and MAIL_DEFAULT_SENDER in backend/.env, then restart the server.")
    cfg = smtp_config()
    payload = {
        "sender": {"name": cfg["sender_name"], "email": cfg["default_sender"]},
        "to": [{"email": recipient}],
        "subject": subject,
        "textContent": body,
    }
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "api-key": (os.getenv("BREVO_API_KEY") or "").strip(),
    }
    send_json_post("https://api.brevo.com/v3/smtp/email", headers, payload, timeout=cfg["timeout"])

def send_sendgrid_email(recipient: str, subject: str, body: str):
    if not sendgrid_ready():
        raise HTTPException(status_code=503, detail="SendGrid is not configured. Add SENDGRID_API_KEY and MAIL_DEFAULT_SENDER in backend/.env, then restart the server.")
    cfg = smtp_config()
    payload = {
        "personalizations": [{"to": [{"email": recipient}]}],
        "from": {"email": cfg["default_sender"], "name": cfg["sender_name"]},
        "subject": subject,
        "content": [{"type": "text/plain", "value": body}],
    }
    headers = {
        "Authorization": f"Bearer {(os.getenv('SENDGRID_API_KEY') or '').strip()}",
        "Content-Type": "application/json",
    }
    send_json_post("https://api.sendgrid.com/v3/mail/send", headers, payload, timeout=cfg["timeout"])

def send_mailjet_email(recipient: str, subject: str, body: str):
    if not mailjet_ready():
        raise HTTPException(status_code=503, detail="Mailjet is not configured. Add MAILJET_API_KEY, MAILJET_SECRET_KEY and MAIL_DEFAULT_SENDER in backend/.env, then restart the server.")
    cfg = smtp_config()
    payload = {
        "Messages": [
            {
                "From": {"Email": cfg["default_sender"], "Name": cfg["sender_name"]},
                "To": [{"Email": recipient}],
                "Subject": subject,
                "TextPart": body,
            }
        ]
    }
    auth_raw = f"{(os.getenv('MAILJET_API_KEY') or '').strip()}:{(os.getenv('MAILJET_SECRET_KEY') or '').strip()}"
    auth_token = base64.b64encode(auth_raw.encode("utf-8")).decode("ascii")
    headers = {
        "Authorization": f"Basic {auth_token}",
        "Content-Type": "application/json",
    }
    send_json_post("https://api.mailjet.com/v3.1/send", headers, payload, timeout=cfg["timeout"])

def send_elasticemail_email(recipient: str, subject: str, body: str):
    if not elasticemail_ready():
        raise HTTPException(status_code=503, detail="Elastic Email is not configured. Add ELASTICEMAIL_API_KEY and MAIL_DEFAULT_SENDER in backend/.env, then restart the server.")
    cfg = smtp_config()
    payload = {
        "Recipients": {"To": [recipient]},
        "Content": {
            "From": cfg["default_sender"],
            "Subject": subject,
            "Body": [{"ContentType": "PlainText", "Content": body}],
        },
    }
    headers = {
        "X-ElasticEmail-ApiKey": (os.getenv("ELASTICEMAIL_API_KEY") or "").strip(),
        "Content-Type": "application/json",
    }
    send_json_post("https://api.elasticemail.com/v4/emails/transactional", headers, payload, timeout=cfg["timeout"])

def send_smtp_email(recipient: str, subject: str, body: str):
    cfg = smtp_config()
    if not smtp_ready():
        raise HTTPException(status_code=503, detail="SMTP is not configured. Add MAIL_USERNAME and MAIL_PASSWORD in backend/.env, then restart the server.")
    if cfg["use_tls"] and cfg["use_ssl"]:
        raise HTTPException(status_code=503, detail="SMTP is misconfigured. Use either MAIL_USE_TLS=True or MAIL_USE_SSL=True, not both.")
    msg = MIMEMultipart()
    msg["From"] = cfg["default_sender"]
    msg["To"] = recipient
    msg["Subject"] = subject
    msg.attach(MIMEText(body, "plain", "utf-8"))
    try:
        if cfg["use_ssl"]:
            server = smtplib.SMTP_SSL(cfg["server"], cfg["port"], timeout=cfg["timeout"])
        else:
            server = smtplib.SMTP(cfg["server"], cfg["port"], timeout=cfg["timeout"])
        with server:
            server.ehlo()
            if cfg["use_tls"]:
                server.starttls()
                server.ehlo()
            server.login(cfg["username"], cfg["password"])
            server.sendmail(cfg["default_sender"], [recipient], msg.as_string())
    except HTTPException:
        raise
    except TimeoutError as exc:
        raise HTTPException(status_code=502, detail=f"SMTP connection timed out. Your network/firewall is blocking {cfg['server']}:{cfg['port']}. Use MAIL_PROVIDER=elasticemail, mailjet, brevo, or sendgrid because they send over HTTPS port 443. Error: {str(exc)}")
    except OSError as exc:
        raise HTTPException(status_code=502, detail=f"SMTP network connection failed on {cfg['server']}:{cfg['port']}. Your network likely blocks SMTP. Use MAIL_PROVIDER=elasticemail, mailjet, brevo, or sendgrid. Error: {str(exc)}")
    except smtplib.SMTPAuthenticationError:
        raise HTTPException(status_code=502, detail="Gmail authentication failed. Use a Gmail App Password, not your normal Gmail password.")
    except smtplib.SMTPException as exc:
        raise HTTPException(status_code=502, detail=f"SMTP error: {str(exc)}")
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"SMTP email could not be sent. Error: {str(exc)}")

def send_email(recipient: str, subject: str, body: str):
    provider = mail_provider()
    try:
        if provider == "demo":
            # Development/demo mode: do not call any external email service.
            # The verification link is returned to the frontend by send_applicant_verification_email.
            return {"demo": True, "recipient": recipient}
        if provider == "brevo":
            return send_brevo_email(recipient, subject, body)
        if provider == "sendgrid":
            return send_sendgrid_email(recipient, subject, body)
        if provider == "mailjet":
            return send_mailjet_email(recipient, subject, body)
        if provider == "elasticemail":
            return send_elasticemail_email(recipient, subject, body)
        if provider == "smtp":
            return send_smtp_email(recipient, subject, body)
        raise HTTPException(status_code=503, detail="Invalid MAIL_PROVIDER. Use demo, smtp, brevo, sendgrid, mailjet, or elasticemail.")
    except HTTPException as exc:
        raise HTTPException(status_code=exc.status_code, detail=f"Verification email could not be sent using {provider.upper()}. {exc.detail}")

def send_applicant_verification_email(db: Session, user: User, request: Optional[Request] = None, reason: str = "Verification email sent"):
    token = secrets.token_urlsafe(32)
    user.verification_token = token
    user.verification_sent_at = datetime.utcnow()
    db.commit(); db.refresh(user)
    verify_link = f"{get_public_base_url(request)}/verify-email?token={token}"
    body = f"""Hello,

Your NAF Personnel Separation account has been created for service number: {user.service_number}.

Please verify your email by clicking the link below:
{verify_link}

This verification link expires after 24 hours.

If you did not create this account, please ignore this email.

NAF Personnel Separation System
"""
    if mail_provider() != "demo":
        send_email(user.email, "Verify Your NAF Personnel Separation Account", body)
        audit(db, "APPLICANT", user.service_number, reason, "user", user.id, f"Verification link sent to {user.email}")
    else:
        audit(db, "APPLICANT", user.service_number, "Demo verification token generated", "user", user.id, f"Demo link generated for {user.email}")
    db.commit()
    return verify_link


UPLOAD_ROOT = Path(os.getenv("UPLOAD_ROOT", str(BASE_DIR / "uploads"))).resolve()
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(10 * 1024 * 1024)))
ALLOWED_UPLOAD_MIME_PREFIXES = ("image/", "text/")
ALLOWED_UPLOAD_MIME_TYPES = {"application/pdf", "application/octet-stream"}

def safe_download_name(name: str, fallback: str = "document"):
    cleaned = re.sub(r"[^A-Za-z0-9._ -]", "_", name or fallback).strip("._ ")
    return cleaned or fallback

def _parse_data_url_or_base64(payload: str):
    data = payload or ""
    media_type = "application/octet-stream"
    if data.startswith("data:"):
        header, _, body = data.partition(",")
        m = re.match(r"data:([^;]+);base64", header)
        if m:
            media_type = m.group(1)
        data = body
    try:
        return base64.b64decode(data), media_type
    except Exception:
        return data.encode("utf-8"), "text/plain"

def validate_upload(content: bytes, media_type: str, file_name: str):
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail=f"File exceeds maximum size of {MAX_UPLOAD_BYTES // (1024 * 1024)}MB")
    mt = (media_type or "application/octet-stream").lower()
    name = (file_name or "").lower()
    allowed_ext = name.endswith((".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".txt", ".csv"))
    allowed_mime = mt in ALLOWED_UPLOAD_MIME_TYPES or any(mt.startswith(prefix) for prefix in ALLOWED_UPLOAD_MIME_PREFIXES)
    if not (allowed_ext or allowed_mime):
        raise HTTPException(status_code=400, detail="Unsupported file type. Use PDF, image, text, or CSV files.")

def save_document_file(application_id: int, file_name: str, payload: str):
    content, media_type = _parse_data_url_or_base64(payload)
    cleaned_name = safe_download_name(file_name, "document")
    validate_upload(content, media_type, cleaned_name)
    folder = UPLOAD_ROOT / "applications" / str(application_id)
    folder.mkdir(parents=True, exist_ok=True)
    unique_name = f"{datetime.utcnow().strftime('%Y%m%d%H%M%S%f')}_{secrets.token_hex(4)}_{cleaned_name}"
    target = folder / unique_name
    target.write_bytes(content)
    return str(target.relative_to(UPLOAD_ROOT)), len(content), media_type, cleaned_name

def decode_document_payload(doc: ApplicantDocument):
    """Return (bytes, media_type) from Phase 4 disk storage or legacy base64 DB storage."""
    media_type = getattr(doc, "mime_type", None) or "application/octet-stream"
    file_path = getattr(doc, "file_path", "") or ""
    if file_path:
        candidate = (UPLOAD_ROOT / file_path).resolve()
        if not str(candidate).startswith(str(UPLOAD_ROOT)):
            raise HTTPException(status_code=400, detail="Invalid stored file path")
        if not candidate.exists():
            raise HTTPException(status_code=404, detail="Stored file is missing on disk")
        return candidate.read_bytes(), media_type
    return _parse_data_url_or_base64(doc.file_data or "")

def preview_supported(media_type: str, file_name: str = ""):
    mt = (media_type or "").lower()
    name = (file_name or "").lower()
    return (
        mt.startswith("image/")
        or mt == "application/pdf"
        or mt.startswith("text/")
        or name.endswith((".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".txt"))
    )

def serialize_pmg_upload(doc: ApplicantDocument, app_row: Application):
    applicant = json.loads(app_row.payload or "{}") if app_row and app_row.payload else {}
    file_size = 0
    media_type = "application/octet-stream"
    try:
        content, media_type = decode_document_payload(doc)
        file_size = len(content)
    except Exception:
        file_size = int(getattr(doc, "file_size", 0) or 0)
    return {
        "id": doc.id,
        "applicationId": doc.application_id,
        "documentType": doc.document_type,
        "fileName": doc.file_name or "document",
        "status": doc.status,
        "uploadedAt": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
        "reviewedAt": doc.reviewed_at.isoformat() if doc.reviewed_at else None,
        "reviewerRole": doc.reviewer_role,
        "reviewerName": doc.reviewer_name,
        "reviewNote": doc.review_note,
        "fileSize": file_size,
        "mimeType": media_type,
        "storageVersion": getattr(doc, "storage_version", "legacy_base64") or "legacy_base64",
        "canPreview": preview_supported(media_type, doc.file_name or ""),
        "previewUrl": f"/api/admin/uploads/{doc.id}/preview",
        "applicantName": applicant.get("fullName") or applicant.get("name") or "Unnamed Applicant",
        "serviceNo": applicant.get("serviceNo") or applicant.get("serviceNumber") or "",
        "rank": applicant.get("rank") or "",
        "unit": applicant.get("lastUnit") or applicant.get("unit") or "",
    }

def serialize_discrepancy(row: Discrepancy):
    return {"id": row.id, "applicationId": row.application_id, "fieldName": row.field_name, "expectedValue": row.expected_value, "submittedValue": row.submitted_value, "status": row.status, "createdAt": row.created_at.isoformat() if row.created_at else None}

def serialize_query(row: QueryTicket):
    return {"id": row.id, "applicationId": row.application_id, "raisedByRole": row.raised_by_role, "raisedByName": row.raised_by_name, "subject": row.subject, "message": row.message, "responseMessage": row.response_message, "responseAttachmentName": row.response_attachment_name, "responseAttachmentData": row.response_attachment_data, "status": row.status, "createdAt": row.created_at.isoformat() if row.created_at else None, "respondedAt": row.responded_at.isoformat() if row.responded_at else None, "resolvedAt": row.resolved_at.isoformat() if row.resolved_at else None}


def audit(db: Session, actor_role: str, actor_name: str, action: str, target_type: str = "", target_id: Optional[int] = None, details: str = ""):
    db.add(AuditLog(actor_role=actor_role, actor_name=actor_name, action=action, target_type=target_type, target_id=target_id, details=details or ""))

def final_completion_readiness(row: Application, db: Optional[Session] = None) -> dict:
    """Authoritative final-case readiness check.

    A case should not move to the bulk room merely because PAG/PIG/Form 9B
    are cleared. In the developed workflow, completion requires the final
    citizen-facing outputs to be accepted/issued too: 057 PIG retirement ID
    and 051 PMG retirement certificate collection instruction.
    """
    cert = None
    if db is not None:
        try:
            cert = latest_certificate(row, db)
        except Exception:
            cert = None
    certificate_reviewed = bool(cert and getattr(cert, "status", "") == "Applicant Reviewed")
    checks = [
        ("form9b_final", "Form 9B finally approved/locked", form9b_is_final_locked(row)),
        ("certificate_reviewed", "Applicant reviewed PMG digital certificate", certificate_reviewed),
        ("certificate_instruction_sent", "051 PMG sent certificate collection instruction", str(getattr(row, "pmg_status", "")) == "Certificate Collection Instruction Sent"),
        ("not_rejected", "Application is not rejected", not is_rejected_case(row)),
    ]
    missing = [label for _, label, ok in checks if not ok]
    return {
        "ready": not missing,
        "missing": missing,
        "checks": [{"key": key, "label": label, "passed": ok} for key, label, ok in checks],
        "certificateStatus": getattr(cert, "status", "Not Started") if cert else "Not Started",
    }

def mark_completed_if_ready(row: Application, db: Optional[Session] = None):
    readiness = final_completion_readiness(row, db) if db is not None else {
        "ready": row.pag_status == "Cleared" and row.pig_status == "Cleared" and row.form9b_status in ["Applicant Approved", "Final Approved"]
    }
    if readiness.get("ready"):
        if not row.completed_at:
            row.completed_at = datetime.utcnow()
        if not row.archived_at:
            row.archived_at = datetime.utcnow()
        row.status = "Completed"
        row.pmg_status = "Completed - Archived"
        row.workflow_state = "ARCHIVED"
    return readiness

def serialize_signal(row: RetirementSignal):
    return {"id": row.id, "fullName": row.full_name, "serviceNumber": row.service_number, "signalReference": row.signal_reference, "rank": getattr(row, "rank", "") or "", "category": getattr(row, "category", "Officers") or "Officers", "retirementDate": row.retirement_date, "note": row.note, "source": getattr(row, "source", "manual") or "manual", "importBatch": getattr(row, "import_batch", "") or "", "createdBy": getattr(row, "created_by", "PMG") or "PMG", "createdAt": row.created_at.isoformat() if row.created_at else None}

def serialize_audit(row: AuditLog):
    return {"id": row.id, "actorRole": row.actor_role, "actorName": row.actor_name, "action": row.action, "targetType": row.target_type, "targetId": row.target_id, "details": row.details, "createdAt": row.created_at.isoformat() if row.created_at else None}


def serialize_document(row: ApplicantDocument):
    return {
        "id": row.id,
        "applicationId": row.application_id,
        "documentType": row.document_type,
        "fileName": row.file_name,
        "fileData": "",
        "fileSize": int(getattr(row, "file_size", 0) or 0),
        "mimeType": getattr(row, "mime_type", "application/octet-stream") or "application/octet-stream",
        "storageVersion": getattr(row, "storage_version", "legacy_base64") or "legacy_base64",
        "previewUrl": f"/api/admin/uploads/{row.id}/preview",
        "downloadUrl": f"/api/admin/uploads/{row.id}/download",
        "status": row.status,
        "reviewerRole": row.reviewer_role,
        "reviewerName": row.reviewer_name,
        "reviewNote": row.review_note,
        "uploadedAt": row.uploaded_at.isoformat() if row.uploaded_at else None,
        "reviewedAt": row.reviewed_at.isoformat() if row.reviewed_at else None,
    }

def serialize_case_message(row: CaseMessage):
    return {"id": row.id, "applicationId": row.application_id, "senderStaffId": row.sender_staff_id, "senderRole": row.sender_role, "senderName": row.sender_name, "message": row.message, "actionTag": row.action_tag or "INFO", "status": row.status or "Open", "resolvedByRole": row.resolved_by_role, "resolvedByName": row.resolved_by_name, "resolvedAt": row.resolved_at.isoformat() if row.resolved_at else None, "attachmentName": row.attachment_name, "attachmentData": row.attachment_data, "createdAt": row.created_at.isoformat() if row.created_at else None}

def serialize_workflow_event(row: WorkflowEvent):
    return {"id": row.id, "applicationId": row.application_id, "action": row.action, "fromState": row.from_state, "toState": row.to_state, "actorRole": row.actor_role, "actorName": row.actor_name, "note": row.note, "createdAt": row.created_at.isoformat() if row.created_at else None}

def build_timeline(row: Application, db: Session):
    events = []
    if row.created_at:
        events.append({"time": row.created_at.isoformat(), "title": "Application submitted", "detail": "Applicant submitted separation request"})
    for log in db.query(AuditLog).filter(AuditLog.target_type == "application", AuditLog.target_id == row.id).order_by(AuditLog.created_at.asc()).all():
        events.append({"time": log.created_at.isoformat() if log.created_at else "", "title": log.action, "detail": log.details or f"{log.actor_role} - {log.actor_name}"})
    if row.completed_at:
        events.append({"time": row.completed_at.isoformat(), "title": "Case completed", "detail": "All required clearance stages completed"})
    return events

def infer_category(value):
    v = str(value or "").strip().lower()
    if "officer" in v and "air" not in v:
        return "Officer"
    if "airman" in v or "airwoman" in v or "airmen" in v:
        return "Airman/Airwoman"
    return "Unspecified"

def touch_application(row):
    """Update timestamp fields safely for Application-like records."""
    now = datetime.utcnow()
    if hasattr(row, "updated_at"):
        row.updated_at = now
    if hasattr(row, "last_action_at"):
        row.last_action_at = now

# Backward-compatible alias for older route code.
def app_touch_application(row: Application):
    return touch_application(row)


def is_rejected_case(row: Application) -> bool:
    return str(row.status or "").lower().startswith("rejected") or "rejected" in str(row.pmg_status or "").lower()

def is_completed_case(row: Application) -> bool:
    return str(row.status or "").lower() in {"completed", "archived"} or bool(getattr(row, "archived_at", None))

def ensure_case_open_for_action(row: Application):
    if is_rejected_case(row):
        raise HTTPException(status_code=423, detail="This application has been rejected and is locked. Rejected cases are view-only.")
    if is_completed_case(row):
        raise HTTPException(status_code=423, detail="This application has been completed/archived and is locked. Completed cases are view-only except export/download.")

def case_aging(row: Application):
    now = datetime.utcnow()
    last_action = getattr(row, "last_action_at", None) or row.updated_at or row.created_at or now
    days = max(0, (now - last_action).days)
    if days <= 3:
        age_status = "normal"
        age_label = "Active"
    elif days <= 7:
        age_status = "warning"
        age_label = "Aging"
    else:
        age_status = "critical"
        age_label = "Stuck"

    stage = "PMG"
    reason = ""
    if (row.status or "").lower().startswith("rejected") or "Rejected" in (row.pmg_status or ""):
        stage = "Rejected"
        reason = "Rejected case awaiting correction or closure"
    elif row.pag_status not in ["Not Sent", "Cleared", "", None]:
        stage = "PAG"
        reason = f"Waiting in PAG for {days} day(s)"
    elif row.pig_status not in ["Not Sent", "Cleared", "", None]:
        stage = "PIG"
        reason = f"Waiting in PIG for {days} day(s)"
    elif row.pmg_status in ["Pending Review", "Submitted", "", None]:
        stage = "PMG"
        reason = f"Pending PMG action for {days} day(s)"
    elif row.form9b_status in ["Draft", "Pending", "Available"]:
        stage = "Form 9B"
        reason = f"Form 9B action pending for {days} day(s)"
    else:
        reason = f"No case movement for {days} day(s)"

    completed = row.status == "Completed" or bool(getattr(row, "archived_at", None))
    requires_attention = (not completed) and (days > 7 or stage in ["PAG", "PIG", "Rejected"] or row.pmg_status == "Returned with Query")
    return {
        "lastActionAt": last_action.isoformat() if last_action else None,
        "daysSinceLastAction": days,
        "ageStatus": age_status,
        "ageLabel": age_label,
        "currentStage": stage,
        "requiresAttention": requires_attention,
        "attentionReason": reason if requires_attention else "",
    }


def get_current_user(authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required")
    token = authorization.replace("Bearer ", "").strip()
    user = db.query(User).filter(User.auth_token == token).first()
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    if not bool(getattr(user, "is_active", True)):
        user.auth_token = None
        db.commit()
        raise HTTPException(status_code=403, detail="This applicant account has been disabled by PMG Admin")
    last_login = getattr(user, "last_login_at", None)
    if last_login and datetime.utcnow() - last_login > timedelta(hours=8):
        user.auth_token = None
        db.commit()
        raise HTTPException(status_code=401, detail="Session expired after 8 hours. Please login again.")
    return user

def get_current_staff(request: Request, authorization: Optional[str] = Header(default=None), db: Session = Depends(get_db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Staff authentication required")
    token = authorization.replace("Bearer ", "").strip()
    staff = db.query(StaffUser).filter(StaffUser.auth_token == token).first()
    if not staff:
        raise HTTPException(status_code=401, detail="Invalid or expired staff session")
    last_login = getattr(staff, "last_login_at", None)
    if last_login and datetime.utcnow() - last_login > timedelta(hours=8):
        staff.auth_token = None
        db.commit()
        raise HTTPException(status_code=401, detail="Staff session expired after 8 hours. Please login again.")
    allowed_paths = {"/api/admin/me", "/api/admin/change-password"}
    if bool(getattr(staff, "force_password_change", False)) and request.url.path not in allowed_paths:
        raise HTTPException(status_code=403, detail="Password change required before accessing staff console")
    return staff

def require_role(staff: StaffUser, role: str):
    if staff.role != role:
        raise HTTPException(status_code=403, detail=f"Only {role} can perform this action")

def is_pmg_admin(staff: StaffUser):
    return staff.role == "PMG" and (getattr(staff, "pmg_role", "CLERK") or "CLERK") == "ADMIN"

def require_pmg_admin(staff: StaffUser):
    if not is_pmg_admin(staff):
        raise HTTPException(status_code=403, detail="Only PMG Admin can perform this action")

def require_pmg_staff(staff: StaffUser):
    if staff.role != "PMG":
        raise HTTPException(status_code=403, detail="Only PMG staff can perform this action")

def default_system_controls():
    return {
        "registrationOpen": True,
        "loginOpen": True,
        "submissionOpen": True,
        "maintenanceMode": False,
        "maintenanceMessage": "Applicant portal is currently closed by PMG. Please check back later or contact the appropriate office.",
        "shutdownReason": "",
    }

def get_system_controls(db: Session):
    row = db.query(RoleSetting).filter(RoleSetting.role == "SYSTEM").first()
    controls = default_system_controls()
    if row:
        try:
            controls.update(json.loads(row.settings_json or "{}"))
        except Exception:
            pass
    return controls

def save_system_controls(db: Session, controls: dict):
    merged = default_system_controls()
    merged.update(controls or {})
    row = db.query(RoleSetting).filter(RoleSetting.role == "SYSTEM").first()
    if not row:
        row = RoleSetting(role="SYSTEM", settings_json=json.dumps(merged))
        db.add(row)
    else:
        row.settings_json = json.dumps(merged)
        touch_application(row)
    return merged


def default_certifying_officer_profile():
    return {
        "id": "",
        "name": "",
        "rank": "",
        "appointment": "",
        "unit": "051 PMG - IKEJA",
        "signature": "",
        "isActive": False,
        "createdBy": "",
        "createdAt": "",
        "updatedBy": "",
        "updatedAt": "",
    }

def _certifying_configured(profile: dict) -> bool:
    return bool((profile or {}).get("name") and (profile or {}).get("rank") and (profile or {}).get("signature"))

def _normalise_certifying_profile(profile: dict, actor: str = "", existing: Optional[dict] = None):
    now = datetime.utcnow().isoformat()
    merged = default_certifying_officer_profile()
    if existing:
        merged.update(existing or {})
    merged.update(profile or {})
    merged["id"] = str(merged.get("id") or secrets.token_hex(8))
    merged["name"] = str(merged.get("name") or "").strip().upper()
    merged["rank"] = str(merged.get("rank") or "").strip().upper()
    merged["appointment"] = str(merged.get("appointment") or "Certifying Officer").strip()
    merged["unit"] = str(merged.get("unit") or "051 PMG - IKEJA").strip()
    merged["signature"] = str(merged.get("signature") or "").strip()
    merged["createdBy"] = merged.get("createdBy") or actor or ""
    merged["createdAt"] = merged.get("createdAt") or now
    merged["updatedBy"] = actor or merged.get("updatedBy") or ""
    merged["updatedAt"] = now
    merged["configured"] = _certifying_configured(merged)
    merged["isActive"] = bool(merged.get("isActive"))
    return merged

def _read_certifying_officer_store(db: Session):
    row = db.query(RoleSetting).filter(RoleSetting.role == "CERTIFYING_OFFICER").first()
    raw = {}
    if row:
        try:
            raw = json.loads(row.settings_json or "{}")
        except Exception:
            raw = {}
    profiles = raw.get("profiles") if isinstance(raw, dict) else []
    active_id = str(raw.get("activeId") or "") if isinstance(raw, dict) else ""
    # Backward compatibility with the earlier single-profile storage.
    if not profiles and isinstance(raw, dict) and any(raw.get(k) for k in ["name", "rank", "signature"]):
        legacy = _normalise_certifying_profile(raw, raw.get("updatedBy") or "")
        legacy["isActive"] = True
        profiles = [legacy]
        active_id = legacy["id"]
    cleaned = []
    for item in profiles or []:
        cleaned.append(_normalise_certifying_profile(item or {}, item.get("updatedBy") or "" if isinstance(item, dict) else ""))
    if cleaned and not active_id:
        active_id = cleaned[0]["id"]
    for item in cleaned:
        item["isActive"] = item.get("id") == active_id
        item["configured"] = _certifying_configured(item)
    return row, {"profiles": cleaned, "activeId": active_id}

def get_certifying_officer_profiles(db: Session):
    _, store = _read_certifying_officer_store(db)
    active = None
    for item in store["profiles"]:
        if item.get("id") == store.get("activeId"):
            active = item
            break
    if not active and store["profiles"]:
        active = store["profiles"][0]
        active["isActive"] = True
        store["activeId"] = active["id"]
    return {"profiles": store["profiles"], "activeId": store.get("activeId") or "", "profile": active or default_certifying_officer_profile()}

def get_certifying_officer_profile(db: Session):
    bundle = get_certifying_officer_profiles(db)
    profile = dict(bundle.get("profile") or default_certifying_officer_profile())
    profile["configured"] = _certifying_configured(profile)
    profile["isActive"] = True if profile.get("id") and profile.get("id") == bundle.get("activeId") else bool(profile.get("isActive"))
    return profile

def save_certifying_officer_profile(db: Session, profile: dict, actor: str = ""):
    row, store = _read_certifying_officer_store(db)
    payload = dict(profile or {})
    profile_id = str(payload.get("id") or "")
    existing = None
    for item in store["profiles"]:
        if profile_id and item.get("id") == profile_id:
            existing = item
            break
    merged = _normalise_certifying_profile(payload, actor, existing)
    # Saving an officer makes that officer the active signing authority unless explicitly false.
    make_active = bool(payload.get("makeActive", True))
    updated_profiles = []
    replaced = False
    for item in store["profiles"]:
        if item.get("id") == merged["id"]:
            updated_profiles.append(merged); replaced = True
        else:
            updated_profiles.append(item)
    if not replaced:
        updated_profiles.append(merged)
    active_id = merged["id"] if make_active or not store.get("activeId") else store.get("activeId")
    for item in updated_profiles:
        item["isActive"] = item.get("id") == active_id
        item["configured"] = _certifying_configured(item)
    out = {"profiles": updated_profiles, "activeId": active_id}
    if not row:
        row = RoleSetting(role="CERTIFYING_OFFICER", settings_json=json.dumps(out)); db.add(row)
    else:
        row.settings_json = json.dumps(out); touch_application(row)
    merged["isActive"] = merged.get("id") == active_id
    merged["configured"] = _certifying_configured(merged)
    return merged

def require_certifying_officer_profile(db: Session):
    profile = get_certifying_officer_profile(db)
    missing = []
    if not profile.get("name"): missing.append("name")
    if not profile.get("rank"): missing.append("rank")
    if not profile.get("signature"): missing.append("signature")
    if missing:
        raise HTTPException(status_code=400, detail=f"Certifying Officer profile is not fully configured. Missing: {', '.join(missing)}. Configure it from the Certifying Officer tab before generating this document.")
    return profile

def apply_certifying_officer_to_payload(data: dict, db: Session, require_complete: bool = True, when: Optional[datetime] = None):
    profile = require_certifying_officer_profile(db) if require_complete else get_certifying_officer_profile(db)
    if not profile.get("configured") and require_complete:
        raise HTTPException(status_code=400, detail="Certifying Officer profile is not configured.")
    date_value = (when or datetime.utcnow()).strftime("%Y-%m-%d")
    officer_name = profile.get("name") or ""
    officer_rank = profile.get("rank") or ""
    appointment = profile.get("appointment") or "Certifying Officer"
    unit = profile.get("unit") or "051 PMG - IKEJA"
    signature = profile.get("signature") or ""
    target = dict(data or {})
    # Form 9B fields
    target["certifyingFullName"] = officer_name
    target["certifyingOfficerName"] = officer_name
    target["certifyingRank"] = officer_rank
    target["certifyingOfficerRank"] = officer_rank
    target["certifyingOfficerSignature"] = signature
    target["certifyingDate"] = date_value
    target["certificationDate"] = date_value
    target["certifyingAppointment"] = appointment
    target["certifyingUnit"] = unit
    # Certificate booklet fields. The certificate generator will snapshot these
    # values, so old certificates remain unchanged after the profile is edited.
    target["pmgCommanderName"] = officer_name
    target["pmgCommanderRank"] = officer_rank
    target["pmgCommanderSignature"] = signature
    target["pmgCommanderDate"] = date_value
    target["authOfficerName"] = officer_name
    target["authOfficerRank"] = officer_rank
    target["authOfficerUnit"] = unit
    target["authOfficerAppointment"] = appointment
    target["authOfficerSignature"] = signature
    target["authOfficerDate"] = date_value
    target["certifyingOfficerProfile"] = {
        "name": officer_name,
        "rank": officer_rank,
        "appointment": appointment,
        "unit": unit,
        "signature": signature,
        "date": date_value,
    }
    return target


def _merge_master_extra_preserve_manual(existing_extra: dict, updates: dict):
    merged = dict(existing_extra or {})
    # Signal-owned fields must sync; manually completed Form 9B fields stay intact.
    for key, value in (updates or {}).items():
        if value is not None:
            merged[key] = value
    return merged

def sync_retirement_signal_to_form9b_registry(db: Session, signal: RetirementSignal, actor: str = ""):
    """Create/update a Form 9B registry draft whenever PMG adds a retirement signal.

    Service number is the stable link key. The sync updates only signal-owned
    fields and preserves PMG-completed Form 9B registry details in master_payload.
    """
    if not signal or not (signal.service_number or "").strip():
        raise HTTPException(status_code=400, detail="Retirement signal has no service number to link to Form 9B registry")
    svc = (signal.service_number or "").strip().upper()
    row = db.query(PersonnelMaster).filter(PersonnelMaster.service_number == svc).first()
    created = False
    if not row:
        created = True
        row = PersonnelMaster(
            full_name=(signal.full_name or "").strip() or svc,
            service_number=svc,
            rank=(signal.rank or "").strip(),
            unit="",
            authority_for_retirement=(signal.signal_reference or "").strip(),
            reason_type_retirement=(signal.retirement_date or "").strip(),
            created_by=actor or "PMG",
        )
        db.add(row)
        db.flush()
    # Signal list is the source for basic identity/signal fields.
    if signal.full_name:
        row.full_name = signal.full_name.strip()
    if signal.rank:
        row.rank = signal.rank.strip()
    row.authority_for_retirement = signal.signal_reference or row.authority_for_retirement or ""
    row.reason_type_retirement = signal.retirement_date or row.reason_type_retirement or ""
    extra = {}
    try:
        extra = json.loads(row.master_payload or "{}")
    except Exception:
        extra = {}
    is_deceased_signal = str(signal.category or "").strip() == "Deceased Personnel"
    registry_category = "Deceased Personnel" if is_deceased_signal else "Retiring Personnel"
    source_label = "Deceased Personnel Signal List" if is_deceased_signal else "Retirement Signal List"
    updates = {
        "signalReference": signal.signal_reference or "",
        "retirementSignalReference": signal.signal_reference or "",
        "deceasedSignalReference": signal.signal_reference or "" if is_deceased_signal else extra.get("deceasedSignalReference", ""),
        "retirementSignalDate": signal.retirement_date or "",
        "dateOfRetirement": signal.retirement_date or extra.get("dateOfRetirement") or "",
        "dateOfDeath": signal.retirement_date if is_deceased_signal else extra.get("dateOfDeath", ""),
        "reasonAndTypeOfRetirement": extra.get("reasonAndTypeOfRetirement") or signal.note or ("Deceased Personnel" if is_deceased_signal else "Retirement"),
        "retirementSignalNote": signal.note or "",
        "retirementCategory": signal.category or "",
        "form9bRegistryCategory": registry_category,
        "caseType": "NOK_DECEASED" if is_deceased_signal else extra.get("caseType", "RETIREMENT"),
        "deceasedName": signal.full_name if is_deceased_signal else extra.get("deceasedName", ""),
        "deceasedServiceNo": svc if is_deceased_signal else extra.get("deceasedServiceNo", ""),
        "deceasedRank": signal.rank if is_deceased_signal else extra.get("deceasedRank", ""),
        "deceasedLastUnit": extra.get("deceasedLastUnit", ""),
        "retirementSignalSource": signal.source or "manual",
        "form9bRegistryStatus": extra.get("form9bRegistryStatus") or "Pending Completion",
        "form9bRegistrySource": source_label,
        "rankOnRetirement": signal.rank or extra.get("rankOnRetirement") or "",
        "syncedFromRetirementSignalAt": datetime.utcnow().isoformat(),
        "syncedFromRetirementSignalBy": actor or "PMG",
    }
    row.master_payload = json.dumps(_merge_master_extra_preserve_manual(extra, updates))
    row.updated_at = datetime.utcnow()
    return row, created

def sync_all_retirement_signals_to_form9b_registry(db: Session, actor: str = ""):
    created = updated = skipped = 0
    for signal in db.query(RetirementSignal).order_by(RetirementSignal.created_at.asc()).all():
        try:
            _, was_created = sync_retirement_signal_to_form9b_registry(db, signal, actor)
            if was_created:
                created += 1
            else:
                updated += 1
        except Exception:
            skipped += 1
    return {"created": created, "updated": updated, "skipped": skipped}

def ensure_applicant_portal_open(db: Session, key: str):
    controls = get_system_controls(db)
    if controls.get("maintenanceMode"):
        raise HTTPException(status_code=503, detail=controls.get("maintenanceMessage") or "Applicant portal is currently under PMG maintenance.")
    if not controls.get(key, True):
        messages = {
            "registrationOpen": "Applicant registration has been closed by PMG.",
            "loginOpen": "Applicant login has been closed by PMG.",
            "submissionOpen": "Application submission has been closed by PMG.",
        }
        raise HTTPException(status_code=403, detail=controls.get("maintenanceMessage") or messages.get(key, "Applicant portal action is closed by PMG."))

def normalize_value(value):
    return str(value or "").strip().lower().replace("  ", " ")

def get_application_or_404(application_id: int, db: Session):
    row = db.query(Application).filter(Application.id == application_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Application not found")
    return row

def get_master_for_application(row: Application, db: Session):
    data = json.loads(row.payload or "{}")
    service_no = data.get("serviceNo") or ""
    return db.query(PersonnelMaster).filter(PersonnelMaster.service_number == service_no).first()

def run_discrepancy_check(app_row: Application, db: Session):
    data = json.loads(app_row.payload or "{}")
    service_no = data.get("serviceNo") or data.get("serviceNumber") or ""
    master = db.query(PersonnelMaster).filter(PersonnelMaster.service_number == service_no).first()
    db.query(Discrepancy).filter(Discrepancy.application_id == app_row.id).delete()
    if not master:
        db.add(Discrepancy(application_id=app_row.id, field_name="Service Number", expected_value="Existing PMG Form 9B master record", submitted_value=service_no or "Not provided", status="Open"))
        app_row.pmg_status = "Discrepancy Found"
        db.commit()
        return
    master_dict = serialize_master(master) or {}
    checks = [
        ("Full Name", master_dict.get("fullName"), data.get("fullName")),
        ("Service Number", master_dict.get("serviceNumber"), data.get("serviceNo")),
        ("Rank on Retirement", master_dict.get("rankOnRetirement") or master_dict.get("rank"), data.get("rank")),
        ("Last Unit", master_dict.get("lastUnit") or master_dict.get("unit"), data.get("lastUnit")),
        ("AFS / Trade", master_dict.get("afs") or master_dict.get("tradeCategoryAndDate"), data.get("afs")),
        ("Date of Birth", master_dict.get("dateOfBirth"), data.get("dateOfBirth")),
        ("State of Origin", master_dict.get("stateOfOrigin"), data.get("stateOfOrigin")),
        ("Set / Intake", master_dict.get("setIntake"), data.get("setIntake")),
        ("Blood Group", master_dict.get("bloodGroup"), data.get("bloodGroup")),
        ("Permanent Address", master_dict.get("permanentAddressForPension") or master_dict.get("permanentHomeAddress"), data.get("permanentHomeAddress")),
        ("Phone", master_dict.get("telNo") or master_dict.get("phone"), data.get("phone")),
        ("Email", master_dict.get("email"), data.get("email")),
        ("Next of Kin", master_dict.get("nextOfKin") or master_dict.get("nokName"), data.get("nokName")),
        ("NOK Phone", master_dict.get("nokPhone"), data.get("nokPhone")),
        ("Alternate NOK", master_dict.get("altNextOfKin") or master_dict.get("altNokName"), data.get("altNokName")),
        ("Bank Account", master_dict.get("accountNumber") or master_dict.get("bankAddressAccountNo"), data.get("accountNumber")),
    ]
    opened = 0
    for field, expected, submitted in checks:
        if normalize_value(expected) and normalize_value(submitted) and normalize_value(expected) != normalize_value(submitted):
            db.add(Discrepancy(application_id=app_row.id, field_name=field, expected_value=str(expected or ""), submitted_value=str(submitted or ""), status="Open"))
            opened += 1
    app_row.pmg_status = "Discrepancy Found" if opened else "Pending Review"
    db.commit()

def esc(value):
    return str(value or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

def asset_data_uri(filename: str, mime: str = "image/png"):
    path = BASE_DIR / "assets" / filename
    if not path.exists():
        return ""
    return f"data:{mime};base64," + base64.b64encode(path.read_bytes()).decode("ascii")

def image_html(src, class_name="photo", alt="image"):
    return f"<img class='{esc(class_name)}' src='{esc(src)}' alt='{esc(alt)}'/>" if src else f"<div class='{esc(class_name)}'></div>"

def signature_html(src_or_text, class_name="signature"):
    value = str(src_or_text or "")
    if value.startswith("data:image"):
        return f"<img class='{esc(class_name)}' src='{esc(value)}' alt='Signature'/>"
    return esc(value)


def serialize_form9b_version(v: Form9BVersion):
    return {
        "id": v.id,
        "applicationId": v.application_id,
        "versionNumber": v.version_number,
        "status": v.status,
        "changeNote": v.change_note,
        "createdByRole": v.created_by_role,
        "createdByName": v.created_by_name,
        "createdAt": v.created_at.isoformat() if v.created_at else None,
    }

def create_form9b_version(db: Session, row: Application, staff: StaffUser, status: str, note: str = ""):
    current = int(getattr(row, "form9b_version", 0) or 0) + 1
    row.form9b_version = current
    version = Form9BVersion(
        application_id=row.id,
        version_number=current,
        status=status,
        payload_snapshot=row.form9b_payload or "{}",
        change_note=note or "",
        created_by_role=staff.role,
        created_by_name=staff.display_name,
    )
    db.add(version)
    return version

def ensure_form9b_not_locked(row: Application):
    if bool(getattr(row, "form9b_locked", False)):
        raise HTTPException(status_code=403, detail="Form 9B is finally locked. Recall it before making any change.")

def build_form9b_data(row: Application, db: Session, extra: Optional[dict] = None):
    data = json.loads(row.payload or "{}")
    master = get_master_for_application(row, db)
    master_data = serialize_master(master) or {}
    extra = extra or {}
    combined = {}
    combined.update(data)
    combined.update(master_data)  # PMG Form 9B registry is the authority
    combined.update(extra)        # PMG final completion fields override both
    combined["fullName"] = combined.get("fullName") or data.get("fullName") or ""
    combined["serviceNo"] = combined.get("serviceNumber") or data.get("serviceNo") or ""
    combined["rank"] = combined.get("rankOnRetirement") or combined.get("rank") or data.get("rank") or ""
    combined["lastUnit"] = combined.get("lastUnit") or combined.get("unit") or data.get("lastUnit") or ""
    combined["dateOfBirth"] = combined.get("dateOfBirth") or data.get("dateOfBirth") or ""
    combined["dateOfLastPromotion"] = combined.get("dateOfLastPromotion") or ""
    combined["tradeCategoryAndDate"] = combined.get("tradeCategoryAndDate") or combined.get("tradeCategory") or combined.get("afs") or data.get("afs") or ""
    combined["reasonAndTypeOfRetirement"] = combined.get("reasonAndTypeOfRetirement") or combined.get("reasonTypeRetirement") or ""
    combined["dateOfEnlistmentReenlistment"] = combined.get("dateOfEnlistmentReenlistment") or combined.get("dateOfEnlistment") or ""
    combined["permanentAddressForPension"] = combined.get("permanentAddressForPension") or data.get("permanentHomeAddress") or ""
    combined["contactAddress"] = combined.get("contactAddress") or data.get("permanentHomeAddress") or ""
    combined["telNo"] = combined.get("telNo") or data.get("phone") or ""
    combined["email"] = combined.get("email") or data.get("email") or ""
    combined["bankAddressAccountNo"] = combined.get("bankAddressAccountNo") or f"{data.get('bankName','')} / {data.get('accountNumber','')}"
    combined["nextOfKin"] = combined.get("nextOfKin") or data.get("nokName") or ""
    combined["addressOfNok"] = combined.get("addressOfNok") or data.get("nokAddress") or ""
    combined["nokPhone"] = combined.get("nokPhone") or data.get("nokPhone") or ""
    combined["nokEmail"] = combined.get("nokEmail") or data.get("nokEmail") or ""
    combined["altNextOfKin"] = combined.get("altNextOfKin") or data.get("altNokName") or ""
    combined["addressOfAltNok"] = combined.get("addressOfAltNok") or data.get("altNokAddress") or ""
    combined["altNokPhone"] = combined.get("altNokPhone") or data.get("altNokPhone") or ""
    combined["altNokEmail"] = combined.get("altNokEmail") or data.get("altNokEmail") or ""
    combined["lastRateOfPayPerAnnum"] = combined.get("lastRateOfPayPerAnnum") or combined.get("lastRateOfPay") or ""
    combined["housingAndLoan"] = combined.get("housingAndLoan") or combined.get("housingLoan") or ""
    combined["motorCycleAdvance"] = combined.get("motorCycleAdvance") or combined.get("motorcycleAdvance") or ""
    # Certifying Officer details are centrally managed. Do not rely on per-case
    # manual entries here; snapshot the current saved officer when Form 9B is generated.
    combined = apply_certifying_officer_to_payload(combined, db, require_complete=True)
    combined["passportDataUrl"] = data.get("passportDataUrl") or combined.get("passportDataUrl") or ""
    return combined




# Authoritative workflow engine: one place validates every official case movement.
WORKFLOW_STATE_LABELS = {
    "DRAFT": "Draft",
    "SUBMITTED": "Submitted by Applicant",
    "PMG_SCREENING": "051 PMG Screening",
    "PMG_QUERY_RAISED": "PMG Query Raised",
    "QUERY_RESPONDED": "Applicant Responded to Query",
    "FORM9B_GENERATED": "Form 9B Generated",
    "FORM9B_RELEASED": "Form 9B Released to Applicant",
    "FORM9B_QUERY_RAISED": "Applicant Raised Form 9B Query",
    "FORM9B_ACCEPTED": "Form 9B Accepted by Applicant",
    "FORM9B_FINAL_APPROVED": "Form 9B Finally Approved",
    "SENT_TO_PAG": "Sent to 081 PAG",
    "PAG_QUERY_RAISED": "081 PAG Query / Hold",
    "PAG_CLEARED": "081 PAG Cleared",
    "SENT_TO_PIG": "Sent to 057 PIG",
    "PIG_QUERY_RAISED": "057 PIG Query / Hold",
    "PIG_CLEARED": "057 PIG Cleared",
    "READY_FOR_CERTIFICATE": "Ready for Digital Certificate",
    "CERTIFICATE_GENERATED": "Certificate Generated",
    "CERTIFICATE_REVIEWED": "Certificate Reviewed by Applicant",
    "CERTIFICATE_QUERY_RAISED": "Applicant Raised Certificate Query",
    "COLLECTION_NOTICE_SENT": "Collection Instruction Sent",
    "COMPLETED": "Completed",
    "ARCHIVED": "Archived",
    "REJECTED": "Rejected",
}

WORKFLOW_ACTIONS = {
    "SAVE_DRAFT": {"roles": {"APPLICANT"}, "to": "DRAFT"},
    "SUBMIT_APPLICATION": {"roles": {"APPLICANT"}, "to": "SUBMITTED"},
    "START_PMG_SCREENING": {"roles": {"PMG", "ADMIN"}, "to": "PMG_SCREENING"},
    "RAISE_PMG_QUERY": {"roles": {"PMG", "ADMIN"}, "to": "PMG_QUERY_RAISED"},
    "RESPOND_TO_QUERY": {"roles": {"APPLICANT"}, "to": "QUERY_RESPONDED"},
    "GENERATE_FORM9B": {"roles": {"PMG", "ADMIN"}, "to": "FORM9B_GENERATED"},
    "RELEASE_FORM9B": {"roles": {"PMG", "ADMIN"}, "to": "FORM9B_RELEASED"},
    "APPLICANT_APPROVE_FORM9B": {"roles": {"APPLICANT"}, "to": "FORM9B_ACCEPTED"},
    "APPLICANT_QUERY_FORM9B": {"roles": {"APPLICANT"}, "to": "FORM9B_QUERY_RAISED"},
    "FINAL_APPROVE_FORM9B": {"roles": {"PMG", "ADMIN"}, "to": "FORM9B_FINAL_APPROVED"},
    "RECALL_FORM9B": {"roles": {"PMG", "ADMIN"}, "to": "FORM9B_GENERATED"},
    "SEND_TO_PAG": {"roles": {"PMG", "ADMIN"}, "to": "SENT_TO_PAG"},
    "PAG_CLEAR": {"roles": {"PAG", "ADMIN"}, "to": "PAG_CLEARED"},
    "PAG_QUERY": {"roles": {"PAG", "ADMIN"}, "to": "PAG_QUERY_RAISED"},
    "SEND_TO_PIG": {"roles": {"PMG", "ADMIN"}, "to": "SENT_TO_PIG"},
    "PIG_CLEAR": {"roles": {"PIG", "ADMIN"}, "to": "PIG_CLEARED"},
    "PIG_QUERY": {"roles": {"PIG", "ADMIN"}, "to": "PIG_QUERY_RAISED"},
    "CERTIFICATE_GENERATED": {"roles": {"PMG", "ADMIN"}, "to": "CERTIFICATE_GENERATED"},
    "CERTIFICATE_REVIEWED": {"roles": {"APPLICANT"}, "to": "CERTIFICATE_REVIEWED"},
    "CERTIFICATE_QUERY": {"roles": {"APPLICANT"}, "to": "CERTIFICATE_QUERY_RAISED"},
    "SEND_COLLECTION_NOTICE": {"roles": {"PMG", "ADMIN"}, "to": "COLLECTION_NOTICE_SENT"},
    "COMPLETE_CASE": {"roles": {"PMG", "ADMIN"}, "to": "COMPLETED"},
    "ARCHIVE_CASE": {"roles": {"PMG", "ADMIN"}, "to": "ARCHIVED"},
    "REJECT_CASE": {"roles": {"PMG", "ADMIN"}, "to": "REJECTED"},
}

def infer_workflow_state(row: Application, db: Optional[Session] = None) -> str:
    if not row:
        return "DRAFT"
    current = (getattr(row, "workflow_state", "") or "").strip()
    if current in WORKFLOW_STATE_LABELS and current not in {"SUBMITTED"}:
        return current
    if getattr(row, "archived_at", None):
        return "ARCHIVED"
    status_lower = str(getattr(row, "status", "")).lower()
    if status_lower == "archived":
        return "ARCHIVED"
    if status_lower == "completed":
        try:
            ready = final_completion_readiness(row, db).get("ready") if db else False
        except Exception:
            ready = False
        if ready:
            return "COMPLETED"
    if is_rejected_case(row):
        return "REJECTED"
    cert = latest_certificate(row, db) if db else None
    if cert and getattr(cert, "status", "") == "Applicant Query":
        return "CERTIFICATE_QUERY_RAISED"
    if cert and getattr(cert, "status", "") == "Applicant Reviewed":
        if getattr(row, "pmg_status", "") == "Certificate Collection Instruction Sent":
            return "COLLECTION_NOTICE_SENT"
        return "CERTIFICATE_REVIEWED"
    if cert:
        return "CERTIFICATE_GENERATED"
    if form9b_is_final_locked(row):
        return "READY_FOR_CERTIFICATE"
        return "FORM9B_FINAL_APPROVED"
    if getattr(row, "form9b_status", "") == "Applicant Approved":
        return "FORM9B_ACCEPTED"
    if getattr(row, "form9b_status", "") == "Applicant Query":
        return "FORM9B_QUERY_RAISED"
    if getattr(row, "form9b_status", "") == "Released to Applicant":
        return "FORM9B_RELEASED"
    if getattr(row, "form9b_status", "") in ["Draft", "Available"] or getattr(row, "form9b_url", None):
        return "FORM9B_GENERATED"
    if getattr(row, "pmg_status", "") == "Returned with Query":
        return "PMG_QUERY_RAISED"
    if getattr(row, "pmg_status", "") == "Applicant Responded to Query":
        return "QUERY_RESPONDED"
    return current or "SUBMITTED"

def _workflow_requirements(row: Application, action: str, db: Session):
    if action not in {"REJECT_CASE", "ARCHIVE_CASE"}:
        ensure_case_open_for_action(row)
    if action in {"SEND_TO_PAG", "SEND_TO_PIG"}:
        # PAG and PIG are independent departmental workflows. They may receive a submitted case
        # without waiting for PMG Form 9B final lock or certificate work.
        pass
    if action == "PAG_CLEAR" and getattr(row, "pag_status", "") in {"Not Sent", "", None}:
        row.pag_status = "Pending"
    if action == "PIG_CLEAR" and getattr(row, "pig_status", "") in {"Not Sent", "", None}:
        row.pig_status = "Pending"
    if action == "CERTIFICATE_GENERATED":
        require_certificate_eligible(row, db)
    if action == "SEND_COLLECTION_NOTICE":
        cert = latest_certificate(row, db)
        if not cert or cert.status != "Applicant Reviewed":
            raise HTTPException(status_code=400, detail="Applicant must review the digital certificate before collection notice can be sent.")

def transition_application(row: Application, db: Session, action: str, actor_role: str, actor_name: str, note: str = "") -> str:
    action = (action or "").strip().upper()
    spec = WORKFLOW_ACTIONS.get(action)
    if not spec:
        raise HTTPException(status_code=400, detail=f"Unknown workflow action: {action}")
    actor_role = (actor_role or "").strip().upper()
    if actor_role not in spec["roles"]:
        raise HTTPException(status_code=403, detail=f"{actor_role or 'This user'} cannot perform workflow action {action}.")
    from_state = infer_workflow_state(row, db)
    _workflow_requirements(row, action, db)
    to_state = spec["to"]
    row.workflow_state = to_state
    touch_application(row)
    db.add(WorkflowEvent(application_id=row.id, action=action, from_state=from_state, to_state=to_state, actor_role=actor_role, actor_name=actor_name or "", note=note or ""))
    audit(db, actor_role, actor_name or "", f"Workflow: {from_state} -> {to_state}", "application", row.id, note or action)
    return to_state

def sync_workflow_state(row: Application, db: Session):
    row.workflow_state = infer_workflow_state(row, db)
    return row.workflow_state

# Phase 9: authoritative operational workflow engine.
WORKFLOW_STAGES = [
    {"key":"retirement_signal", "label":"Retirement Signal Registered", "owner":"051 PMG"},
    {"key":"applicant_submission", "label":"Applicant Submitted Application", "owner":"Applicant"},
    {"key":"pmg_review", "label":"Awaiting 051 PMG Review", "owner":"051 PMG"},
    {"key":"form9b", "label":"Form 9B Generation / Applicant Review", "owner":"051 PMG"},
    {"key":"form9b_lock", "label":"Form 9B Final Lock", "owner":"051 PMG"},
    {"key":"pag_clearance", "label":"081 PAG Independent Finance / Mortgage Review", "owner":"081 PAG"},
    {"key":"pig_clearance", "label":"057 PIG Independent Retirement ID Desk", "owner":"057 PIG"},
    {"key":"pig_id_review", "label":"057 PIG Retirement ID Review", "owner":"057 PIG / Applicant"},
    {"key":"certificate_workspace", "label":"Digital Service Certificate Workspace", "owner":"051 PMG"},
    {"key":"pmg_certificate_preview", "label":"051 PMG Certificate Preview", "owner":"051 PMG"},
    {"key":"applicant_certificate_review", "label":"Applicant Certificate Review", "owner":"Applicant"},
    {"key":"certificate_lock", "label":"Certificate Final Lock / Collection Approval", "owner":"051 PMG"},
    {"key":"collection", "label":"Ready For Collection / Collected", "owner":"051 PMG"},
]

def latest_certificate(row: Application, db: Session):
    return db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first()

def _norm(v: object) -> str:
    return str(v or "").strip().lower()

def form9b_is_final_locked(row: Application) -> bool:
    """Single source of truth for the Form 9B final-lock gate.

    Older builds wrote the final-lock state into different fields. The PMG UI
    could therefore show "Form 9B Final Locked" while the certificate gate
    still rejected the case because it checked only one exact field pair. This
    helper treats the record as finally locked when any authoritative final-lock
    marker is present, then the caller can normalize the row.
    """
    status = _norm(getattr(row, "form9b_status", ""))
    applicant_status = _norm(getattr(row, "applicant_form9b_status", ""))
    workflow_state = _norm(getattr(row, "workflow_state", ""))
    pmg_status = _norm(getattr(row, "pmg_status", ""))
    return any([
        bool(getattr(row, "form9b_locked", False)),
        status in {"final approved", "final locked", "finally locked"},
        applicant_status in {"final approved", "final locked", "finally locked"},
        workflow_state == "form9b_final_approved",
        "finally locked" in pmg_status,
        getattr(row, "form9b_finalized_at", None) is not None,
    ])

def normalize_certificate_prerequisites(row: Application, db: Optional[Session] = None) -> None:
    """Repair legacy/mismatched workflow flags before certificate checks.

    This prevents the case where PMG has genuinely locked Form 9B, PAG has
    cleared, and PIG has cleared, but certificate generation still fails because
    one stale field was not updated by an older route/build.
    """
    changed = False
    if form9b_is_final_locked(row):
        if not bool(getattr(row, "form9b_locked", False)):
            row.form9b_locked = True; changed = True
        if str(getattr(row, "form9b_status", "") or "") != "Final Approved":
            row.form9b_status = "Final Approved"; changed = True
        if str(getattr(row, "applicant_form9b_status", "") or "") != "Final Approved":
            row.applicant_form9b_status = "Final Approved"; changed = True
        if not getattr(row, "form9b_finalized_at", None):
            row.form9b_finalized_at = datetime.utcnow(); changed = True
        if _norm(getattr(row, "workflow_state", "")) in {"submitted", "form9b_accepted", "sent_to_pag", "pag_cleared", "sent_to_pig", "pig_cleared", "ready_for_certificate"}:
            # Do not push workflow backwards if PAG/PIG/certificate already moved ahead.
            pass
    if str(getattr(row, "pag_status", "") or "").strip().lower() == "cleared" and getattr(row, "pag_status", "") != "Cleared":
        row.pag_status = "Cleared"; changed = True
    if str(getattr(row, "pig_status", "") or "").strip().lower() == "cleared" and getattr(row, "pig_status", "") != "Cleared":
        row.pig_status = "Cleared"; changed = True
    if changed and db is not None:
        touch_application(row)
        db.add(row)
        db.flush()

def certificate_eligibility(row: Application, db: Session) -> dict:
    """Authoritative 051 PMG certificate gate.

    PMG certificate generation is independent of 081 PAG and 057 PIG. PAG and PIG
    work their own departmental queues after applicant submission; their approvals
    must not block PMG certificate generation.
    """
    normalize_certificate_prerequisites(row, db)
    cert = latest_certificate(row, db)
    checks = [
        ("form9b_locked", "Form 9B must be finally locked", form9b_is_final_locked(row)),
        ("not_rejected", "Application must not be rejected", "rejected" not in str(getattr(row, "status", "")).lower() and "rejected" not in str(getattr(row, "pmg_status", "")).lower()),
    ]
    missing = [label for _, label, ok in checks if not ok]
    return {
        "eligible": not missing,
        "missing": missing,
        "checks": [{"key": key, "label": label, "passed": ok} for key, label, ok in checks],
        "certificateStatus": getattr(cert, "status", "Not Started") if cert else "Not Started",
    }

def operational_workflow(row: Application, db: Session) -> dict:
    cert = latest_certificate(row, db)
    cert_status = getattr(cert, "status", "") if cert else ""
    eligibility = certificate_eligibility(row, db)
    final_ready = False
    try:
        final_ready = bool(final_completion_readiness(row, db).get("ready"))
    except Exception:
        final_ready = False
    if getattr(row, "archived_at", None) or str(getattr(row, "status", "")).lower() == "archived" or (str(getattr(row, "status", "")).lower() == "completed" and final_ready):
        key = "collection"; label = "Collected / Archived"; owner = "051 PMG"
    elif cert_status == "Applicant Reviewed" and str(getattr(row, "pmg_status", "")) == "Certificate Collection Instruction Sent":
        key = "collection"; label = "Ready For Collection"; owner = "Applicant / 051 PMG"
    elif cert_status == "Applicant Reviewed":
        key = "certificate_lock"; label = "Awaiting 051 PMG Final Lock / Collection Instruction"; owner = "051 PMG"
    elif cert_status == "Applicant Query":
        key = "pmg_certificate_preview"; label = "Applicant Raised Certificate Query - 051 PMG Correction Required"; owner = "051 PMG"
    elif cert_status == "Pending Applicant Review":
        key = "applicant_certificate_review"; label = "Awaiting Applicant Certificate Review"; owner = "Applicant"
    elif cert_status == "PMG Previewed":
        key = "pmg_certificate_preview"; label = "Certificate Previewed by 051 PMG - Ready to Generate"; owner = "051 PMG"
    elif eligibility["eligible"]:
        key = "certificate_workspace"; label = "Eligible For Digital Service Certificate"; owner = "051 PMG"
    elif not form9b_is_final_locked(row):
        if str(getattr(row, "form9b_status", "")) in {"Released to Applicant", "Applicant Query", "Applicant Approved"}:
            key = "form9b"; label = "Form 9B Applicant Review / Finalization"; owner = "051 PMG / Applicant"
        else:
            key = "form9b"; label = "Form 9B Required Before PMG Certificate"; owner = "051 PMG"
    elif str(getattr(row, "applicant_id_review_status", "")) == "Correction Requested":
        key = "pig_id_review"; label = "057 PIG Retirement ID Correction Required"; owner = "057 PIG"
    elif str(getattr(row, "pmg_status", "")) in {"Pending Review", "Applicant Responded to Query", "Returned with Query"}:
        key = "pmg_review"; label = "Awaiting 051 PMG Review"; owner = "051 PMG"
    else:
        key = "applicant_submission"; label = "Application Submitted"; owner = "051 PMG"
    keys = [x["key"] for x in WORKFLOW_STAGES]
    current_index = keys.index(key) if key in keys else 0
    return {"currentKey": key, "currentStage": label, "currentOwner": owner, "currentIndex": current_index, "totalStages": len(WORKFLOW_STAGES), "stages": WORKFLOW_STAGES, "certificateEligibility": eligibility}

def require_certificate_eligible(row: Application, db: Session):
    info = certificate_eligibility(row, db)
    if not info["eligible"]:
        raise HTTPException(status_code=400, detail="Digital Service Certificate is locked until workflow prerequisites are complete: " + "; ".join(info["missing"]))
    return info

def workflow_action_readiness(row: Application, db: Optional[Session] = None) -> dict:
    """One authoritative checklist for major workflow actions.

    This is used by dashboards and support checks so PMG/PAG/PIG see the same
    blockers that the backend routes enforce. It prevents the old problem where
    a page looked complete while an action remained blocked by a different
    hidden condition.
    """
    cert = None
    certificate_info = None
    final_info = None
    if db is not None:
        try:
            cert = latest_certificate(row, db)
        except Exception:
            cert = None
        try:
            certificate_info = certificate_eligibility(row, db)
        except Exception as exc:
            certificate_info = {"eligible": False, "missing": [str(exc)], "checks": []}
        try:
            final_info = final_completion_readiness(row, db)
        except Exception as exc:
            final_info = {"ready": False, "missing": [str(exc)], "checks": []}
    else:
        certificate_info = {"eligible": False, "missing": ["Database session required for certificate check"], "checks": []}
        final_info = {"ready": False, "missing": ["Database session required for final completion check"], "checks": []}

    def result(can: bool, label: str, blockers: list):
        return {"canProceed": bool(can), "label": label, "blockers": [b for b in blockers if b]}

    form9b_final = form9b_is_final_locked(row)
    submitted = str(getattr(row, "status", "")).lower() not in {"draft", ""}
    pag_status = str(getattr(row, "pag_status", "") or "Pending")
    pig_status = str(getattr(row, "pig_status", "") or "Pending")
    pag_cleared = pag_status == "Cleared"
    pig_cleared = pig_status == "Cleared"
    cert_status = str(getattr(cert, "status", "Not Started") if cert else "Not Started")

    return {
        "finalLockForm9B": result(
            str(getattr(row, "applicant_form9b_status", "")) in {"Applicant Approved", "Final Approved"} or form9b_final,
            "Final-lock Form 9B",
            [] if str(getattr(row, "applicant_form9b_status", "")) in {"Applicant Approved", "Final Approved"} or form9b_final else ["Applicant must approve Form 9B first"],
        ),
        "pagAvailability": result(
            submitted,
            "Available to 081 PAG automatically",
            [] if submitted else ["Applicant must submit the application first"],
        ),
        "pagClearance": result(
            submitted and not pag_cleared,
            "081 PAG independent clearance",
            [] if submitted else ["Applicant must submit the application first"],
        ),
        "pigAvailability": result(
            submitted,
            "Available to 057 PIG automatically",
            [] if submitted else ["Applicant must submit the application first"],
        ),
        "pigClearance": result(
            submitted and not pig_cleared,
            "057 PIG independent retirement ID work",
            [] if submitted else ["Applicant must submit the application first"],
        ),
        "generateCertificate": result(
            bool(certificate_info.get("eligible")),
            "Generate PMG digital certificate",
            certificate_info.get("missing", []),
        ),
        "sendCollectionNotice": result(
            cert_status == "Applicant Reviewed",
            "Send certificate collection instruction",
            [] if cert_status == "Applicant Reviewed" else ["Applicant must approve/review the generated certificate first" if cert_status != "Applicant Query" else "Applicant raised a certificate query; correct and re-release certificate"],
        ),
        "finalArchive": result(
            bool(final_info.get("ready")),
            "Complete and archive case",
            final_info.get("missing", []),
        ),
    }

def certificate_number_for(row: Application) -> str:
    return f"NAF/051PMG/CERT/{datetime.utcnow().year}/{row.id:05d}"

def serialize_digital_certificate(cert: Optional[DigitalCertificate]):
    if not cert:
        return None
    return {"id": cert.id, "applicationId": cert.application_id, "certificateNumber": cert.certificate_number, "status": cert.status, "payload": json.loads(cert.payload_snapshot or "{}"), "generatedByRole": unit_role_label(cert.generated_by_role), "generatedByName": cert.generated_by_name, "reviewedByServiceNumber": cert.reviewed_by_service_number, "reviewedAt": cert.reviewed_at.isoformat() if cert.reviewed_at else None, "createdAt": cert.created_at.isoformat() if cert.created_at else None, "updatedAt": cert.updated_at.isoformat() if cert.updated_at else None}

def build_application(row: Optional[Application], db: Optional[Session] = None):
    if not row:
        return None
    data = json.loads(row.payload or "{}")
    applicant = None
    if db:
        user = db.query(User).filter(User.id == row.user_id).first()
        applicant = serialize_user(user) if user else None
    sync_workflow_state(row, db) if db else None
    data.update({"id": row.id, "userId": row.user_id, "applicant": applicant, "caseType": data.get("caseType") or ("NOK_DECEASED" if ((applicant or {}).get("personnelType") == "Next of Kin / Deceased Personnel") else "RETIREMENT"), "status": row.status, "workflowState": getattr(row, "workflow_state", "SUBMITTED") or "SUBMITTED", "workflowStateLabel": WORKFLOW_STATE_LABELS.get(getattr(row, "workflow_state", "SUBMITTED") or "SUBMITTED", getattr(row, "workflow_state", "SUBMITTED") or "SUBMITTED"), "pmgStatus": row.pmg_status, "pagStatus": row.pag_status, "pigStatus": row.pig_status, "pagQuery": row.pag_query, "pagFinancialRemarks": getattr(row, "pag_financial_remarks", ""), "pagClearanceMemoName": getattr(row, "pag_clearance_memo_name", ""), "pagClearanceMemoData": getattr(row, "pag_clearance_memo_data", ""), "pagReviewedAt": getattr(row, "pag_reviewed_at", ""), "pagSalaryStatus": getattr(row, "pag_salary_status", "Not Reviewed"), "pagLoanStatus": getattr(row, "pag_loan_status", "Not Reviewed"), "pagAllowanceStatus": getattr(row, "pag_allowance_status", "Not Reviewed"), "pagDeductionStatus": getattr(row, "pag_deduction_status", "Not Reviewed"), "pagNetPosition": getattr(row, "pag_net_position", ""), "pagLiabilityAmount": getattr(row, "pag_liability_amount", ""), "pagDecisionReason": getattr(row, "pag_decision_reason", ""), "pagHoldReason": getattr(row, "pag_hold_reason", ""), "pagAuthorityStatus": getattr(row, "pag_authority_status", "Not Prepared"), "pagPreparedBy": getattr(row, "pag_prepared_by", ""), "pagPreparedAt": getattr(row, "pag_prepared_at", ""), "pagReviewerName": getattr(row, "pag_reviewer_name", ""), "pagReviewerRank": getattr(row, "pag_reviewer_rank", ""), "pagFinalApprovedBy": getattr(row, "pag_final_approved_by", ""), "pagFinalApprovedAt": getattr(row, "pag_final_approved_at", ""), "pagFinancialDocumentName": getattr(row, "pag_financial_document_name", ""), "pagFinancialDocumentData": getattr(row, "pag_financial_document_data", ""), "pigQuery": row.pig_query, "pigIdStatus": getattr(row, "pig_id_status", "Not Started"), "pigIdNumber": getattr(row, "pig_id_number", ""), "pigIdPayload": json.loads(getattr(row, "pig_id_payload", "{}") or "{}"), "pigIdGeneratedAt": row.pig_id_generated_at.isoformat() if getattr(row, "pig_id_generated_at", None) else None, "pigIdPrintedAt": row.pig_id_printed_at.isoformat() if getattr(row, "pig_id_printed_at", None) else None, "pigIdIssuedAt": row.pig_id_issued_at.isoformat() if getattr(row, "pig_id_issued_at", None) else None, "applicantIdReviewStatus": getattr(row, "applicant_id_review_status", "Not Sent"), "applicantIdReviewNote": getattr(row, "applicant_id_review_note", ""), "applicantIdReviewedAt": row.applicant_id_reviewed_at.isoformat() if getattr(row, "applicant_id_reviewed_at", None) else None, "form9bStatus": row.form9b_status, "form9bUrl": row.form9b_url, "form9bPayload": json.loads(row.form9b_payload or "{}"), "form9bVersion": getattr(row, "form9b_version", 0) or 0, "form9bLocked": form9b_is_final_locked(row), "form9bFinalizedAt": row.form9b_finalized_at.isoformat() if getattr(row, "form9b_finalized_at", None) else None, "form9bRecalledAt": row.form9b_recalled_at.isoformat() if getattr(row, "form9b_recalled_at", None) else None, "form9bRecallReason": getattr(row, "form9b_recall_reason", ""), "applicantForm9bStatus": getattr(row, "applicant_form9b_status", "Pending Applicant Review"), "applicantForm9bQuery": getattr(row, "applicant_form9b_query", ""), "applicantForm9bDecisionAt": getattr(row, "applicant_form9b_decision_at", ""), "nhisStatus": row.nhis_status, "dhmlOfficerName": row.dhml_officer_name, "dhmlOfficerSignature": row.dhml_officer_signature, "dhmlCompletionDate": row.dhml_completion_date, "mortgageStatus": row.mortgage_status, "mortgageQuery": row.mortgage_query, "mortgageClearanceNote": row.mortgage_clearance_note, "certificateCollectionLocation": getattr(row, "certificate_collection_location", ""), "rejectionReason": getattr(row, "rejection_reason", "") or "", "rejectedBy": getattr(row, "rejected_by", "") or "", "rejectedAt": row.rejected_at.isoformat() if getattr(row, "rejected_at", None) else None, "completedAt": row.completed_at.isoformat() if getattr(row, "completed_at", None) else None, "archivedAt": row.archived_at.isoformat() if getattr(row, "archived_at", None) else None, "submittedAt": row.created_at.isoformat() if row.created_at else None, "updatedAt": row.updated_at.isoformat() if row.updated_at else None})
    data.update(case_aging(row))
    data["category"] = infer_category((applicant or {}).get("personnelType") or data.get("personnelType") or data.get("category"))
    if db:
        data["masterRecord"] = serialize_master(get_master_for_application(row, db))
        data["discrepancies"] = [serialize_discrepancy(d) for d in db.query(Discrepancy).filter(Discrepancy.application_id == row.id).all()]
        data["queries"] = [serialize_query(q) for q in db.query(QueryTicket).filter(QueryTicket.application_id == row.id).order_by(QueryTicket.created_at.desc()).all()]
        data["documents"] = [serialize_document(d) for d in db.query(ApplicantDocument).filter(ApplicantDocument.application_id == row.id).order_by(ApplicantDocument.uploaded_at.desc()).all()]
        data["caseMessages"] = [serialize_case_message(m) for m in db.query(CaseMessage).filter(CaseMessage.application_id == row.id).order_by(CaseMessage.created_at.asc()).all()]
        data["form9bVersions"] = [serialize_form9b_version(v) for v in db.query(Form9BVersion).filter(Form9BVersion.application_id == row.id).order_by(Form9BVersion.version_number.desc()).all()]
        data["digitalCertificate"] = serialize_digital_certificate(db.query(DigitalCertificate).filter(DigitalCertificate.application_id == row.id).order_by(DigitalCertificate.created_at.desc()).first())
        data["operationalWorkflow"] = operational_workflow(row, db)
        data["certificateEligibility"] = data["operationalWorkflow"].get("certificateEligibility", {})
        data["finalCompletionReadiness"] = final_completion_readiness(row, db)
        data["workflowActionReadiness"] = workflow_action_readiness(row, db)
        data["timeline"] = build_timeline(row, db)
        data["workflowEvents"] = [serialize_workflow_event(e) for e in db.query(WorkflowEvent).filter(WorkflowEvent.application_id == row.id).order_by(WorkflowEvent.created_at.asc()).all()]
        data["openQueryCount"] = db.query(QueryTicket).filter(QueryTicket.application_id == row.id, QueryTicket.status != "Resolved").count()
    return data



def _list_from_any(value):
    if not value:
        return []
    if isinstance(value, list):
        return [str(x).strip() for x in value if str(x).strip()]
    if isinstance(value, str):
        return [x.strip(" -•\t") for x in re.split(r"[\n;]+", value) if x.strip(" -•\t")]
    return [str(value).strip()]

def _letters(items):
    letters = "abcdefghijklmnopqrstuvwxyz"
    rows = []
    for i, item in enumerate(_list_from_any(items)):
        label = letters[i] if i < len(letters) else str(i+1)
        rows.append(f"<p class='item'><b>{label}.</b> {esc(item)}</p>")
    return "".join(rows) or "<p class='muted'>No entry recorded.</p>"

def _cert_hash(cert_no: str, service_no: str, generated_at: str) -> str:
    raw = f"{cert_no}|{service_no}|{generated_at}|NAF-PSMS-DSC"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest().upper()[:24]

def _naf_logo_data_uri() -> str:
    candidates = [
        Path(__file__).resolve().parents[2] / "frontend" / "src" / "assets" / "naf-logo.png",
        Path(__file__).resolve().parents[2] / "frontend" / "public" / "favicon.png",
        Path(__file__).resolve().parents[1] / "assets" / "naf-logo.png",
    ]
    for path in candidates:
        if path.exists():
            try:
                return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")
            except Exception:
                pass
    return ""

def render_digital_certificate_booklet(row: Application, cert: DigitalCertificate, db: Optional[Session] = None) -> str:
    """Render the 125mm x 88mm 9-page booklet: cover, 7 pages, back cover."""
    data = build_application(row, db) or {}
    payload = json.loads(cert.payload_snapshot or "{}")
    cert_data = payload.get("certificateData") or {}
    def get(*keys, default=""):
        for key in keys:
            if key in cert_data and cert_data.get(key) not in [None, ""]:
                return cert_data.get(key)
            if key in payload and payload.get(key) not in [None, ""]:
                return payload.get(key)
            if key in data and data.get(key) not in [None, ""]:
                return data.get(key)
        return default
    cert_no = getattr(cert, "certificate_number", "") or cert_data.get("certificateNumber") or certificate_number_for(row)
    generated_at = get("generatedAt", default=datetime.utcnow().isoformat())
    full_name = get("fullName", "name", default="—")
    rank = get("rank", default="—")
    service_no = get("serviceNo", "serviceNumber", default="—")
    category = infer_category(get("category", "personnelType", default=""))
    is_officer = category == "Officer" or str(rank).lower() in "pilot officer flying officer flight lieutenant squadron leader wing commander group captain air commodore air vice marshal air marshal air chief marshal".split("  ")
    theme = "officer" if is_officer else "airman"
    logo = _naf_logo_data_uri()
    passport = get("passportDataUrl", default="")
    if passport and not str(passport).startswith("data:"):
        passport = ""
    control_no = get("controlNumber", "certificateNumber", default=cert_no)
    anti_hash = get("antiTamperHash", default=_cert_hash(cert_no, service_no, generated_at))
    def field(label, value):
        return f"<div class='field'><b>{esc(label)}</b><span>{esc(value or '—')}</span></div>"
    def page(num, title, body, extra=""):
        return f"<section class='page inner {theme}'><img class='wm' src='{logo}'/><div class='page-head'><span>NAF DIGITAL SERVICE CERTIFICATE</span><b>Page {num} of 7</b></div><h2>{esc(title)}</h2>{body}<div class='page-foot'><span>Control No: {esc(control_no)}</span><span>Generated: {esc(generated_at)}</span></div>{extra}</section>"
    biodata = "".join([
        field("Rank", rank), field("Name", full_name), field("Service Number", service_no),
        field("Date of Entry", get("dateOfEntry", "dateOfEnlistmentReenlistment", default="—")),
        field("Date of Commission", get("dateOfCommission", default="—")),
        field("Date of Birth", get("dateOfBirth", default="—")), field("State of Origin", get("stateOfOrigin", default="—")),
        field("Local Govt Area", get("lgaOfOrigin", "lga", default="—")), field("Blood Group", get("bloodGroup", default="—")), field("Height", get("height", default="—")),
    ])
    bio_extra = f"<div class='control'>CONTROL NUMBER<br/><b>{esc(control_no)}</b></div>" + (f"<img class='passport' src='{passport}'/>" if passport else "<div class='passport empty'>PASSPORT</div>")
    entry = get("dateOfEntry", "dateOfEnlistmentReenlistment", default="—")
    retirement = get("dateOfRetirement", "dateOfExit", default="—")
    afs = get("afs", "trade", "specialtyOnEntry", default="—")
    article = "an" if str(afs).strip()[:1].lower() in "aeiou" else "a"
    postings_text = f"<p class='para'>{esc(rank)} {esc(full_name)} served in the Nigerian Air Force from {esc(entry)} to {esc(retirement)}. While in service, his conduct was adjudged very good. He was a very loyal and hardworking officer who displayed commendable military and professional qualities as {article} {esc(afs)}. He held several command and staff appointments, some of which include:</p>" + _letters(get("postingsAppointments", "appointments", default=""))
    transfers = cert_data.get("transfers") or cert_data.get("serviceWithColours") or []
    if isinstance(transfers, str):
        transfers = [{"unit": x, "from": "", "to": ""} for x in _list_from_any(transfers)]
    transfer_rows = "".join([f"<tr><td>{esc(t.get('unit','') if isinstance(t, dict) else str(t))}</td><td>{esc(t.get('from','') if isinstance(t, dict) else '')}</td><td>{esc(t.get('to','') if isinstance(t, dict) else '')}</td><td>{esc(t.get('years','') if isinstance(t, dict) else '')}</td><td>{esc(t.get('days','') if isinstance(t, dict) else '')}</td></tr>" for t in transfers]) or "<tr><td colspan='5'>No transfer recorded.</td></tr>"
    service_colours = f"<p class='para'>Service with the colours showing transfers, if any.</p><table><thead><tr><th>Unit</th><th>From</th><th>To</th><th>Length of Service Years</th><th>Length of Service Days</th></tr></thead><tbody>{transfer_rows}</tbody></table>"
    mil = field("Specialty on Entry", afs) + "<h3>Courses Attended</h3>" + _letters(get("coursesAttended", "courses", default="")) + "<h3>Campaigns / Medals</h3>" + _letters(get("campaignsMedals", "medals", default=""))
    def signature_block(title, name_rank, signature, date):
        sig = str(signature or '')
        sig_html = f"<img class='sig-img' src='{sig}'/>" if sig.startswith('data:image/') else (f"<b>{esc(sig)}</b>" if sig else "<b>________________________</b>")
        return f"<div class='signature'><span>{esc(title)}</span>{sig_html}<b>{esc(name_rank or '')}</b><em>{esc(date or '')}</em></div>"
    acad = "<h3>Academic Qualifications</h3>" + _letters(get("academicQualifications", default="")) + "<h3>Professional Memberships</h3>" + _letters(get("professionalMemberships", default="")) + signature_block('051 PMG Certifying Officer Signature', (str(get('pmgCommanderRank', default='')) + ' ' + str(get('pmgCommanderName', default=''))).strip() or '051 PMG Certifying Officer', get('pmgCommanderSignature', default=''), get('pmgCommanderDate', default=''))
    exit_desc = "".join([
        field("Rank", rank), field("Name", full_name), field("Service Number", service_no), field("Date of Exit", get("dateOfExit", "dateOfRetirement", default="—")),
        field("Type of Exit", get("typeOfExit", "reasonAndTypeOfRetirement", default="—")), field("Authority of Exit", get("authorityOfExit", "authorityForRetirement", default="—")),
        field("Last Unit", get("lastUnit", "unit", default="—")), field("Years With Colours", get("yearsWithColours", "totalLengthOfService", default="—")), field("Age on Exit", get("ageOnExit", default="—")),
    ])
    auth = "".join([field("Rank", get("authOfficerRank", default="—")), field("Name", get("authOfficerName", default="—")), field("Unit", get("authOfficerUnit", default="051 PMG")), field("Appointment", get("authOfficerAppointment", default="—")), field("Date", get("authOfficerDate", default="—"))]) + signature_block('Authenticating Officer Signature / Unit Seal', (str(get('authOfficerRank', default='')) + ' ' + str(get('authOfficerName', default=''))).strip(), get('authOfficerSignature', default=''), get('authOfficerDate', default=''))
    cover_title = "DIGITAL SERVICE CERTIFICATE"
    html = f"""<!doctype html><html><head><meta charset='utf-8'><title>Digital Service Certificate Booklet</title><style>
    @page{{size:125mm 88mm;margin:0}}*{{box-sizing:border-box}}body{{margin:0;background:#e5e7eb;font-family:Arial,Helvetica,sans-serif;color:#111827}}.actions{{max-width:125mm;margin:12px auto;display:flex;gap:8px}}button{{background:#0f172a;color:white;border:0;border-radius:10px;padding:9px 12px;font-weight:800}}.page{{width:125mm;height:88mm;margin:10px auto;background:white;position:relative;overflow:hidden;padding:7mm;border-radius:7mm;box-shadow:0 14px 40px rgba(15,23,42,.22);page-break-after:always}}.cover,.back{{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;border:0}}.officer.cover,.officer.back{{background:linear-gradient(135deg,#7f1d1d,#f9a8d4)}}.airman.cover,.airman.back{{background:linear-gradient(135deg,#082f49,#38bdf8)}}.cover img,.back img{{width:26mm;height:26mm;object-fit:contain;margin-bottom:4mm;filter:drop-shadow(0 6px 12px rgba(0,0,0,.28))}}.cover h1{{font-size:13pt;line-height:1.15;margin:2mm 0;text-transform:uppercase;letter-spacing:.06em}}.cover p,.back p{{font-size:7.2pt;font-weight:800;margin:1mm 0}}.inner{{border:1.4mm solid rgba(15,23,42,.22)}}.inner.officer{{background:#fff1f7}}.inner.airman{{background:#eff8ff}}.wm{{position:absolute;width:58mm;height:58mm;object-fit:contain;left:33.5mm;top:15mm;opacity:.075;z-index:0}}.page>*:not(.wm){{position:relative;z-index:1}}.page-head,.page-foot{{display:flex;justify-content:space-between;align-items:center;font-size:5.8pt;font-weight:900;color:#334155;text-transform:uppercase}}.page-foot{{position:absolute;left:7mm;right:7mm;bottom:4.5mm}}h2{{font-size:10pt;text-align:center;text-decoration:underline;margin:4mm 0 3mm;text-transform:uppercase}}h3{{font-size:7.8pt;margin:2.4mm 0 1mm;text-decoration:underline}}.field{{display:grid;grid-template-columns:40% 1fr;border-bottom:.25mm solid #475569;min-height:5.2mm;font-size:6.8pt;padding:1mm 0;gap:2mm}}.field b{{text-transform:uppercase}}.field span{{font-weight:700}}.para{{font-size:7.2pt;line-height:1.45;text-align:justify;margin:1.5mm 0 2.5mm}}.item{{font-size:7.1pt;margin:1.2mm 0;line-height:1.25}}table{{width:100%;border-collapse:collapse;font-size:5.6pt;background:rgba(255,255,255,.65)}}th,td{{border:.25mm solid #334155;padding:1mm;text-align:left}}th{{background:#0f172a;color:#fff}}.control{{position:absolute;left:7mm;top:14mm;font-size:5.8pt;font-weight:900;color:#831843;text-transform:uppercase}}.passport{{position:absolute;right:7mm;top:14mm;width:18mm;height:22mm;border:.45mm solid #0f172a;object-fit:cover;background:white}}.passport.empty{{display:flex;align-items:center;justify-content:center;font-size:5pt;font-weight:900;color:#64748b}}.signature{{margin-top:4mm;border-top:.5mm solid #0f172a;padding-top:2mm;text-align:center;font-size:7pt;font-weight:800}}.signature span,.signature em{{display:block;font-size:6pt;color:#475569;font-style:normal;margin-top:1mm}}.sig-img{{display:block;max-width:34mm;max-height:12mm;margin:1mm auto;object-fit:contain}}.muted{{font-size:7pt;color:#64748b;font-weight:700}}.hash{{font-family:monospace;font-size:6pt;word-break:break-all;background:rgba(255,255,255,.22);padding:2mm;border-radius:2mm;margin-top:2mm}}.qr{{width:20mm;height:20mm;margin:3mm auto 1mm;background:repeating-linear-gradient(45deg,#fff 0 1mm,#111 1mm 2mm);border:1mm solid #fff;box-shadow:0 0 0 .4mm rgba(255,255,255,.6)}}.reviewmark{{position:absolute;right:-16mm;top:8mm;transform:rotate(35deg);font-size:8pt;font-weight:900;letter-spacing:.08em;color:rgba(255,255,255,.72);border:.35mm solid rgba(255,255,255,.55);padding:1.5mm 14mm}}@media print{{body{{background:white}}.actions{{display:none}}.page{{margin:0;box-shadow:none;border-radius:7mm}}}}
    </style></head><body><div class='actions'><button onclick='window.print()'>Print / Save as PDF</button></div>
    <section class='page cover {theme}'><div class='reviewmark'>{esc(getattr(cert, 'status', 'PMG Draft Preview')).upper()}</div>{f"<img src='{logo}'/>" if logo else ""}<p>NIGERIAN AIR FORCE</p><h1>{cover_title}</h1><p>{esc(full_name)}</p><p>{esc(rank)} • {esc(service_no)}</p><p>Control No: {esc(control_no)}</p></section>
    {page(1,'Biodata',biodata,bio_extra)}
    {page(2,'Postings and Appointments',postings_text)}
    {page(3,'Service With The Colours',service_colours)}
    {page(4,'Military Qualifications and Campaigns/Medals',mil)}
    {page(5,'Academic Qualifications and Professional Memberships',acad)}
    {page(6,'Description of Exit',exit_desc)}
    {page(7,'Officer Authenticating Certificate',auth)}
    <section class='page back {theme}'>{f"<img src='{logo}'/>" if logo else ""}<h1>VERIFICATION</h1><div class='qr'></div><p>Scan/verify with official certificate number</p><p>Certificate No: {esc(cert_no)}</p><p>Generated: {esc(generated_at)}</p><p>Status: {esc(getattr(cert, "status", "PMG Draft Preview"))}</p><div class='hash'>ANTI-TAMPER HASH<br/>{esc(anti_hash)}</div><p style='margin-top:4mm'>UNAUTHORIZED ALTERATION INVALIDATES THIS CERTIFICATE</p></section>
    </body></html>"""
    return html


def sanitize_application_for_staff(item: dict, role: str) -> dict:
    """Strict role-based data filtering for staff dashboards."""
    if role == "PMG":
        return item
    base_keys = ["id", "caseType", "fullName", "serviceNo", "rank", "lastUnit", "unit", "afs", "setIntake", "status", "category", "submittedAt", "updatedAt", "deceasedName", "deceasedServiceNo", "deceasedRank", "deceasedLastUnit", "nokFullName", "nokRelationship", "nokDateOfBirth", "nokAge", "nokStateOfOrigin", "nokPhone", "nokEmail", "nokAddress", "guardianName", "guardianRelationship", "nokBankName", "nokAccountNumber", "nokBank", "nokAcctNo", "documents", "openQueryCount", "queries"]
    if role == "PAG":
        allowed = base_keys + ["caseMessages", "pagStatus", "pagQuery", "mortgageStatus", "mortgageQuery", "mortgageClearanceNote", "bankName", "accountNumber", "nameOfBank", "accountNo", "bankAddressAccountNo", "mortgageBankName", "mortgageAccountNumber", "mortgageContributorNo", "mortgageMonthlyContribution", "mortgageEmployer", "mortgageDateOfFirstContribution", "mortgageWithdrawalReason", "pagFinancialRemarks", "pagClearanceMemoName", "pagClearanceMemoData", "pagReviewedAt", "pagSalaryStatus", "pagLoanStatus", "pagAllowanceStatus", "pagDeductionStatus", "pagNetPosition", "pagLiabilityAmount", "pagDecisionReason", "pagHoldReason", "pagAuthorityStatus", "pagPreparedBy", "pagPreparedAt", "pagReviewerName", "pagReviewerRank", "pagFinalApprovedBy", "pagFinalApprovedAt", "pagFinancialDocumentName", "pagFinancialDocumentData", "passportDataUrl", "form9bStatus"]
    elif role == "PIG":
        allowed = base_keys + ["caseMessages", "pigStatus", "pigQuery", "stateOfOrigin", "dateOfBirth", "dateOfRetirement", "passportDataUrl", "pigIdStatus", "pigIdNumber", "pigIdPayload", "pigIdGeneratedAt", "pigIdPrintedAt", "pigIdIssuedAt", "applicantIdReviewStatus", "applicantIdReviewNote", "applicantIdReviewedAt", "certificateCollectionLocation", "pagStatus", "form9bStatus", "form9bLocked"]
    else:
        allowed = base_keys + ["pmgStatus", "pagStatus", "pigStatus", "form9bStatus", "nhisStatus", "mortgageStatus"]
    return {k: item.get(k) for k in allowed if k in item}
