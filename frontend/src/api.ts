export const API_URL = import.meta.env.VITE_API_URL || (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5000` : 'http://127.0.0.1:5000');

type TokenType = 'applicant' | 'staff';

function processingStart(message = 'Processing your request...') {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('naf:processing-start', { detail: { message } }));
  }
}

function processingStop() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('naf:processing-stop'));
  }
}

function processingMessage(path: string, method = 'GET') {
  const target = `${method} ${path}`.toLowerCase();
  if (target.includes('login')) return 'Signing you in securely...';
  if (target.includes('register')) return 'Creating account and preparing verification...';
  if (target.includes('verify-email')) return 'Verifying email address...';
  if (target.includes('resend-verification')) return 'Sending verification email...';
  if (target.includes('digital-certificate')) return 'Preparing digital certificate...';
  if (target.includes('generate-form9b') || target.includes('finalize-form9b') || target.includes('approve-form9b')) return 'Processing Form 9B action...';
  if (target.includes('pig-retirement-id')) return 'Processing retirement ID action...';
  if (target.includes('pag-decision') || target.includes('pig-decision') || target.includes('bulk-action')) return 'Processing clearance action...';
  if (target.includes('backup')) return 'Preparing database backup...';
  if (target.includes('restore')) return 'Restoring database. Please wait...';
  if (target.includes('report') || target.includes('csv')) return 'Preparing report...';
  if (target.includes('settings') || target.includes('password') || target.includes('username')) return 'Saving settings securely...';
  if (method !== 'GET') return 'Processing action...';
  return 'Loading data...';
}

function shouldShowProcessing(path: string, method = 'GET') {
  const target = `${method} ${path}`.toLowerCase();
  if (method === 'GET') return false;
  if (target.includes('/api/application/draft')) return false;
  if (target.includes('/api/application') && method !== 'POST') return false;
  return [
    'login', 'register', 'verify-email', 'resend-verification',
    '/api/application', '/api/admin/applications/', 'generate-form9b', 'approve-form9b', 'finalize-form9b',
    'digital-certificate', 'certificate-notification', 'pig-retirement-id', 'pig-decision', 'pag-decision',
    'bulk-action', 'backup', 'restore', 'settings', 'password', 'username', 'reports'
  ].some(key => target.includes(key));
}


async function downloadFile(path: string, filename: string, tokenType: TokenType = 'staff') {
  processingStart('Preparing secure download...');
  try {
    const token = localStorage.getItem(tokenType === 'staff' ? 'nafStaffToken' : 'nafToken');
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_URL}${path}`, { headers });
    const blob = await response.blob();
    if (!response.ok) {
      let message = 'Download failed';
      try { message = JSON.parse(await blob.text()).detail || message; } catch {}
      throw new Error(message);
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return { message: 'Download started' };
  } finally {
    processingStop();
  }
}


async function getFileObjectUrl(path: string, tokenType: TokenType = 'staff') {
  processingStart('Opening secure preview...');
  try {
    const token = localStorage.getItem(tokenType === 'staff' ? 'nafStaffToken' : 'nafToken');
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_URL}${path}`, { headers });
    const blob = await response.blob();
    if (!response.ok) {
      let message = 'Preview failed';
      try { message = JSON.parse(await blob.text()).detail || message; } catch {}
      throw new Error(message);
    }
    return { url: URL.createObjectURL(blob), mimeType: blob.type || 'application/octet-stream' };
  } finally {
    processingStop();
  }
}

async function viewFile(path: string, tokenType: TokenType = 'staff') {
  const result = await getFileObjectUrl(path, tokenType);
  window.open(result.url, '_blank');
  setTimeout(() => URL.revokeObjectURL(result.url), 60000);
  return { message: 'File opened' };
}

async function request(path: string, options: RequestInit = {}, tokenType: TokenType = 'applicant') {
  const method = (options.method || 'GET').toString().toUpperCase();
  const showProcessing = shouldShowProcessing(path, method);
  if (showProcessing) processingStart(processingMessage(path, method));
  try {
    const token = localStorage.getItem(tokenType === 'staff' ? 'nafStaffToken' : 'nafToken');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API_URL}${path}`, { ...options, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.detail || data.message || 'Request failed');
    return data;
  } finally {
    if (showProcessing) processingStop();
  }
}

export const api = {
  systemStatus: () => request('/api/system-status'),
  register: (payload: any) => request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  verifyEmail: (token: string) => request('/api/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) }),
  resendVerification: (payload: any) => request('/api/auth/resend-verification', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: any) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/me'),
  submitApplication: (payload: any) => request('/api/application', { method: 'POST', body: JSON.stringify(payload) }),
  saveApplicationDraft: (payload: any) => request('/api/application/draft', { method: 'POST', body: JSON.stringify(payload) }),
  getApplication: () => request('/api/application'),
  getApplicationSummary: () => request('/api/application/summary'),
  openApplicationPreview: () => viewFile('/api/application-preview', 'applicant'),
  openForm9BPreview: () => viewFile('/api/form9b-preview', 'applicant'),
  openCertificatePreview: () => viewFile('/api/certificate-preview', 'applicant'),
  openRetirementIdPreview: () => viewFile('/api/retirement-id-preview', 'applicant'),
  previewApplicantDocument: (documentId: number) => viewFile(`/api/application/documents/${documentId}/preview`, 'applicant'),
  downloadApplicantDocument: (documentId: number, filename = 'uploaded_document') => downloadFile(`/api/application/documents/${documentId}/download`, filename, 'applicant'),
  getForm9B: () => request('/api/form9b'),
  decideForm9B: (payload: any) => request('/api/form9b/decision', { method: 'POST', body: JSON.stringify(payload) }),
  queries: () => request('/api/queries'),
  notifications: () => request('/api/notifications'),
  certificate: () => request('/api/certificate'),
  reviewCertificate: (payload: any = { decision: 'Approve' }) => request('/api/certificate/review', { method: 'POST', body: JSON.stringify(payload) }),
  retirementId: () => request('/api/retirement-id'),
  reviewRetirementId: (payload: any) => request('/api/retirement-id/review', { method: 'POST', body: JSON.stringify(payload) }),
  respondQuery: (id: number, payload: any) => request(`/api/queries/${id}/respond`, { method: 'POST', body: JSON.stringify(payload) }),
};

export const staffApi = {
  login: (payload: any) => request('/api/admin/login', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  me: () => request('/api/admin/me', {}, 'staff'),
  applications: (params = '') => request(`/api/admin/applications${params}`, {}, 'staff'),
  applicationDetail: (id: number) => request(`/api/admin/applications/${id}`, {}, 'staff'),
  pmgUploads: (params = '') => request(`/api/admin/uploads${params}`, {}, 'staff'),
  downloadUpload: (documentId: number, filename = 'applicant_upload') => downloadFile(`/api/admin/uploads/${documentId}/download`, filename, 'staff'),
  viewUpload: (documentId: number) => viewFile(`/api/admin/uploads/${documentId}/view`, 'staff'),
  previewUpload: (documentId: number) => getFileObjectUrl(`/api/admin/uploads/${documentId}/preview`, 'staff'),
  downloadApplicationUploadsZip: (applicationId: number, filename = 'applicant_uploads.zip') => downloadFile(`/api/admin/applications/${applicationId}/uploads.zip`, filename, 'staff'),
  updateApplication: (id: number, payload: any) => request(`/api/admin/applications/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'staff'),
  listPersonnel: (params = '') => request(`/api/admin/personnel${params}`, {}, 'staff'),
  savePersonnel: (payload: any) => request('/api/admin/personnel', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  sendToPag: (id: number) => request(`/api/admin/applications/${id}/send-pag`, { method: 'POST', body: JSON.stringify({}) }, 'staff'),
  sendToPig: (id: number) => request(`/api/admin/applications/${id}/send-pig`, { method: 'POST', body: JSON.stringify({}) }, 'staff'),
  sendForm9B: (id: number, form9bUrl: string) => request(`/api/admin/applications/${id}/form9b`, { method: 'POST', body: JSON.stringify({ form9bUrl }) }, 'staff'),
  generateForm9B: (id: number, payload: any) => request(`/api/admin/applications/${id}/generate-form9b`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  approveForm9B: (id: number, note = '') => request(`/api/admin/applications/${id}/approve-form9b`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  finalizeForm9B: (id: number, note = '') => request(`/api/admin/applications/${id}/finalize-form9b`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  form9BVersions: (id: number) => request(`/api/admin/applications/${id}/form9b-versions`, {}, 'staff'),
  openStaffForm9BPreview: (id: number) => viewFile(`/api/admin/applications/${id}/form9b-preview`, 'staff'),
  returnQuery: (id: number, note: string) => request(`/api/admin/applications/${id}/pmg-query`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  resolveDiscrepancy: (applicationId: number, discrepancyId: number) => request(`/api/admin/applications/${applicationId}/discrepancies/${discrepancyId}/resolve`, { method: 'POST', body: JSON.stringify({}) }, 'staff'),
  pagDecision: (id: number, decision: 'Cleared' | 'Query' | 'On Hold', note: string, memoName = '', memoData = '', extras: any = {}) => request(`/api/admin/applications/${id}/pag-decision`, { method: 'POST', body: JSON.stringify({ decision, note, memoName, memoData, ...extras }) }, 'staff'),
  pagMemo: (id: number, note: string, memoName: string, memoData: string) => request(`/api/admin/applications/${id}/pag-memo`, { method: 'POST', body: JSON.stringify({ decision: 'Cleared', note, memoName, memoData }) }, 'staff'),
  pagPrepare: (id: number, payload: any) => request(`/api/admin/applications/${id}/pag-prepare`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  pagFinalApproval: (id: number, payload: any) => request(`/api/admin/applications/${id}/pag-final-approval`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  pagBulkClear: (applicationIds: number[], note = '') => request('/api/admin/applications/pag-bulk-clear', { method: 'POST', body: JSON.stringify({ applicationIds, note }) }, 'staff'),
  pigDecision: (id: number, decision: 'Cleared' | 'Query', note: string) => request(`/api/admin/applications/${id}/pig-decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }, 'staff'),
  generatePigRetirementId: (id: number, note = '') => request(`/api/admin/applications/${id}/pig-retirement-id/generate`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  getPigRetirementIdDetails: (id: number) => request(`/api/admin/applications/${id}/pig-retirement-id/details`, {}, 'staff'),
  updatePigRetirementIdDetails: (id: number, payload: any) => request(`/api/admin/applications/${id}/pig-retirement-id/details`, { method: 'PUT', body: JSON.stringify(payload) }, 'staff'),
  pigRetirementIdPreviewUrl: (id: number) => `${API_URL}/api/admin/applications/${id}/pig-retirement-id/preview`,
  openPigRetirementIdPreview: (id: number) => viewFile(`/api/admin/applications/${id}/pig-retirement-id/preview`, 'staff'),
  printPigRetirementId: (id: number, note = '') => request(`/api/admin/applications/${id}/pig-retirement-id/print`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  issuePigRetirementId: (id: number, note = '') => request(`/api/admin/applications/${id}/pig-retirement-id/issue`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  mortgageDecision: (id: number, decision: 'Cleared' | 'Query', note: string) => request(`/api/admin/applications/${id}/mortgage-decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }, 'staff'),
  completeNhis: (id: number, payload: any) => request(`/api/admin/applications/${id}/nhis-complete`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  queries: (params = '') => request(`/api/admin/queries${params}`, {}, 'staff'),
  queryDecision: (id: number, decision: 'Resolve' | 'Reject', note = '') => request(`/api/admin/queries/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }, 'staff'),
  rejectApplication: (id: number, note = '') => request(`/api/admin/applications/${id}/reject`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  nokPmgDecision: (id: number, decision: 'Verify' | 'Query', note = '') => request(`/api/admin/applications/${id}/nok-pmg-decision`, { method: 'POST', body: JSON.stringify({ subject: decision, note }) }, 'staff'),
  nokBenefitsDecision: (id: number, decision: 'Cleared' | 'Query', note = '') => request(`/api/admin/applications/${id}/nok-benefits-decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }, 'staff'),
  recallForm9B: (id: number, note = '') => request(`/api/admin/applications/${id}/recall-form9b`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  archiveCompleted: (id: number) => request(`/api/admin/applications/${id}/archive-completed`, { method: 'POST', body: JSON.stringify({}) }, 'staff'),
  generateDigitalCertificate: (id: number, payload: any = {}) => request(`/api/admin/applications/${id}/digital-certificate`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  digitalCertificatePreviewUrl: (id: number) => `${API_URL}/api/admin/applications/${id}/digital-certificate-preview`,
  openDigitalCertificatePreview: (id: number) => viewFile(`/api/admin/applications/${id}/digital-certificate-preview`, 'staff'),
  digitalCertificateDraftPreviewUrl: (id: number) => `${API_URL}/api/admin/applications/${id}/digital-certificate-draft-preview`,
  openDigitalCertificateDraftPreview: (id: number) => viewFile(`/api/admin/applications/${id}/digital-certificate-draft-preview`, 'staff'),
  sendCertificateNotification: (id: number, payload: any) => request(`/api/admin/applications/${id}/certificate-notification`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  retirementSignals: (params = '') => request(`/api/admin/retirement-signals${params}`, {}, 'staff'),
  saveRetirementSignal: (payload: any) => request('/api/admin/retirement-signals', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  updateRetirementSignal: (id: number, payload: any) => request(`/api/admin/retirement-signals/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'staff'),
  deleteRetirementSignal: (id: number) => request(`/api/admin/retirement-signals/${id}`, { method: 'DELETE' }, 'staff'),
  importRetirementSignalsCsv: (payload: any) => request('/api/admin/retirement-signals/import', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  syncRetirementSignalsRegistry: () => request('/api/admin/retirement-signals/sync-form9b-registry', { method: 'POST', body: JSON.stringify({}) }, 'staff'),
  downloadRetirementSignalTemplate: () => downloadFile('/api/admin/retirement-signals/template.csv', 'retirement_signal_template.csv', 'staff'),
  auditLogs: (params = '') => request(`/api/admin/audit-logs${params}`, {}, 'staff'),
  commandCenter: () => request('/api/admin/command-center', {}, 'staff'),
  supervisionApplications: (params = '') => request(`/api/admin/applications/supervision${params}`, {}, 'staff'),
  workflowOverride: (id: number, payload: any) => request(`/api/admin/applications/${id}/workflow-override`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  applicantAccounts: (params = '') => request(`/api/admin/applicant-accounts${params}`, {}, 'staff'),
  applicantAccountDetail: (id: number) => request(`/api/admin/applicant-accounts/${id}`, {}, 'staff'),
  updateApplicantAccount: (id: number, payload: any) => request(`/api/admin/applicant-accounts/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'staff'),
  resetApplicantPassword: (id: number, password: string) => request(`/api/admin/applicant-accounts/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) }, 'staff'),
  applicantLoginHistory: (id: number) => request(`/api/admin/applicant-accounts/${id}/login-history`, {}, 'staff'),
  archiveRoom: (params = '') => request(`/api/admin/archive-room${params}`, {}, 'staff'),
  restoreFromArchive: (id: number, note = '') => request(`/api/admin/applications/${id}/restore-from-archive`, { method: 'POST', body: JSON.stringify({ note }) }, 'staff'),
  certificateQueue: (params = '') => request(`/api/admin/certificate-queue${params}`, {}, 'staff'),
  downloadAuditCsv: () => downloadFile('/api/admin/audit-logs.csv', 'naf_audit_logs.csv', 'staff'),
  pmgUsers: (params = '') => request(`/api/admin/pmg-users${params}`, {}, 'staff'),
  createPmgUser: (payload: any) => request('/api/admin/pmg-users', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  updatePmgUser: (id: number, payload: any) => request(`/api/admin/pmg-users/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, 'staff'),
  resetPmgUserPassword: (id: number, password: string) => request(`/api/admin/pmg-users/${id}/reset-password`, { method: 'POST', body: JSON.stringify({ password }) }, 'staff'),
  deletePmgUser: (id: number) => request(`/api/admin/pmg-users/${id}`, { method: 'DELETE' }, 'staff'),
  notifications: (params = '') => request(`/api/admin/notifications${params}`, {}, 'staff'),
  getSettings: () => request('/api/admin/settings', {}, 'staff'),
  getCertifyingOfficer: () => request('/api/admin/certifying-officer', {}, 'staff'),
  saveCertifyingOfficer: (settings: any) => request('/api/admin/certifying-officer', { method: 'PUT', body: JSON.stringify({ settings }) }, 'staff'),
  saveSettings: (settings: any) => request('/api/admin/settings', { method: 'POST', body: JSON.stringify({ settings }) }, 'staff'),
  changePassword: (payload: any) => request('/api/admin/change-password', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  updateUsername: (payload: any) => request('/api/admin/update-username', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  systemControls: () => request('/api/admin/system-controls', {}, 'staff'),
  saveSystemControls: (payload: any) => request('/api/admin/system-controls', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  downloadApplicationsCsv: () => downloadFile('/api/admin/reports/applications.csv', 'naf_applications_full_report.csv', 'staff'),
  downloadMonthlyReportCsv: () => downloadFile('/api/admin/reports/monthly.csv', 'naf_monthly_retirement_report.csv', 'staff'),
  downloadUnitReportCsv: () => downloadFile('/api/admin/reports/unit.csv', 'naf_unit_retirement_report.csv', 'staff'),
  reportSummary: () => request('/api/admin/reports/summary', {}, 'staff'),
  reportApplicationsPreview: (params = '') => request(`/api/admin/reports/applications-preview${params}`, {}, 'staff'),
  openCommandReport: () => viewFile('/api/admin/reports/command-report.html', 'staff'),
  backupDatabase: () => downloadFile('/api/admin/backup/database', 'naf_separation_postgres_backup.notice.txt', 'staff'),
  restoreDatabase: (payload: any) => request('/api/admin/restore/database', { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  systemHealth: () => request('/api/admin/system-health', {}, 'staff'),
  bulkAction: (applicationIds: number[], action: string, note = '') => request('/api/admin/applications/bulk-action', { method: 'POST', body: JSON.stringify({ applicationIds, action, note }) }, 'staff'),
  applicationTimeline: (id: number) => request(`/api/admin/applications/${id}/timeline`, {}, 'staff'),
  caseMessages: (id: number) => request(`/api/admin/applications/${id}/messages`, {}, 'staff'),
  sendCaseMessage: (id: number, payload: any) => request(`/api/admin/applications/${id}/messages`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  updateCaseMessageStatus: (appId: number, messageId: number, status: 'Open' | 'Resolved') => request(`/api/admin/applications/${appId}/messages/${messageId}/status`, { method: 'POST', body: JSON.stringify({ status }) }, 'staff'),
  addDocument: (id: number, payload: any) => request(`/api/admin/applications/${id}/documents`, { method: 'POST', body: JSON.stringify(payload) }, 'staff'),
  decideDocument: (appId: number, docId: number, decision: 'Approve' | 'Reject', note = '') => request(`/api/admin/applications/${appId}/documents/${docId}/decision`, { method: 'POST', body: JSON.stringify({ decision, note }) }, 'staff'),
};
