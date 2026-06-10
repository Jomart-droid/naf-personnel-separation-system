import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Bell,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  FileText,
  FolderOpen,
  HeartPulse,
  Home,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  ShieldCheck,
  UploadCloud,
  UserRound,
} from 'lucide-react';
import { api } from '../api';
import nafLogo from '../assets/naf-logo.png';
import Toast from '../components/Toast';


type AppData = any;

type StepState = 'complete' | 'current' | 'pending' | 'danger';

export default function DashboardPage() {
  const [user, setUser] = useState<any>(null);
  const [application, setApplication] = useState<AppData>(null);
  const [queries, setQueries] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [certificate, setCertificate] = useState<any>(null);
  const [retirementId, setRetirementId] = useState<any>(null);
  const [retirementIdCorrection, setRetirementIdCorrection] = useState('');
  const [certificateQuery, setCertificateQuery] = useState('');
  const [queryResponse, setQueryResponse] = useState<Record<number, string>>({});
  const [queryAttachment, setQueryAttachment] = useState<Record<number, any>>({});
  const [form9bQuery, setForm9bQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [warning, setWarning] = useState('');
  const [mobileMenu, setMobileMenu] = useState(false);

  const load = async () => {
    try {
      const me = await api.me();
      setUser(me.user);
      const [app, q, n, cert, rid] = await Promise.all([
        api.getApplicationSummary(),
        api.queries(),
        api.notifications().catch(() => ({ notifications: [] })),
        api.certificate().catch(() => ({ certificate: null })),
        api.retirementId().catch(() => ({ retirementId: null })),
      ]);
      setApplication(app.application);
      setQueries(q.queries || []);
      setNotifications(n.notifications || []);
      setCertificate(cert.certificate || null);
      setRetirementId(rid.retirementId || null);
    } catch (err: any) {
      setError(err.message || 'Unable to load dashboard.');
    }
  };

  useEffect(() => { load(); }, []);

  const logout = () => {
    localStorage.removeItem('nafToken');
    window.location.href = '/login';
  };

  async function submitQueryResponse(queryId: number) {
    try {
      const attachment = queryAttachment[queryId];
      let attachmentData = '';
      let attachmentName = '';
      if (attachment) {
        attachmentName = attachment.name;
        attachmentData = await fileToDataUrl(attachment);
      }
      const res = await api.respondQuery(queryId, { message: queryResponse[queryId] || '', attachmentName, attachmentData });
      setNotice(res.message || 'Query response submitted');
      await load();
    } catch (err: any) {
      setError(err.message || 'Unable to submit query response');
    }
  }

  const passport = application?.passportDataUrl;
  const isNokCase = application?.caseType === 'NOK_DECEASED' || user?.personnelType === 'Next of Kin / Deceased Personnel';
  const hasDraft = Boolean(application) && String(application?.status || '').toLowerCase() === 'draft';
  const rejected = Boolean(application) && (
    String(application?.status || '').toLowerCase().includes('reject') ||
    String(application?.pmgStatus || '').toLowerCase().includes('reject')
  );
  const submitted = Boolean(application) && !hasDraft && !rejected;
  const completed = Boolean(application) && String(application?.status || '').toLowerCase().includes('complete');
  const form9bStatusText = String(application?.form9bStatus || '');
  const applicantForm9bStatusText = String(application?.applicantForm9bStatus || '');
  const form9bReady = Boolean(application?.form9bUrl) && ['Released to Applicant', 'Applicant Approved', 'Applicant Query', 'Final Approved'].includes(form9bStatusText);
  const form9bAccepted = ['Applicant Approved', 'Final Approved'].includes(form9bStatusText) || ['Applicant Approved', 'Final Approved'].includes(applicantForm9bStatusText) || Boolean(application?.form9bLocked);
  const form9bNeedsReview = form9bReady && !form9bAccepted && !['Applicant Raised Query', 'Applicant Query'].includes(applicantForm9bStatusText);
  const retirementIdReviewStatus = String(retirementId?.reviewStatus || application?.applicantIdReviewStatus || '');
  const retirementIdNeedsReview = Boolean(retirementId) && retirementIdReviewStatus !== 'Applicant Approved' && retirementIdReviewStatus !== 'Correction Requested';
  const mortgageCleared = application?.mortgageStatus === 'Cleared';
  const pigCleared = String(application?.pigStatus || '').toLowerCase().includes('clear');
  const pagCleared = String(application?.pagStatus || '').toLowerCase().includes('clear') || mortgageCleared;
  const openQueries = (queries || []).filter((q: any) => q.status !== 'Resolved');
  const nokPmgVerified = String(application?.pmgStatus || '').toLowerCase().includes('verified') || String(application?.pmgStatus || '').toLowerCase().includes('approved');
  const nokPagCleared = String(application?.pagStatus || '').toLowerCase().includes('clear');
  const nokQueried = String(application?.pmgStatus || '').toLowerCase().includes('query') || String(application?.pagStatus || '').toLowerCase().includes('query') || openQueries.length > 0;

  const currentStage = useMemo(() => {
    if (rejected) return 'Rejected';
    if (hasDraft) return 'Draft Application';
    if (!submitted) return isNokCase ? 'NOK Claim Pending' : 'Application Pending';
    if (isNokCase) {
      if (nokQueried) return 'NOK Claim Query';
      if (nokPmgVerified && nokPagCleared) return 'NOK Claim Completed';
      if (nokPagCleared) return 'PAG Benefits Cleared';
      if (nokPmgVerified) return 'PMG Verified';
      return 'NOK Claim Processing';
    }
    if (!form9bReady) return '051 PMG / Form 9B';
    if (!pagCleared) return '081 PAG Clearance';
    if (!pigCleared) return '057 PIG Clearance';
    if (form9bAccepted || completed) return 'Certificate Stage';
    return 'Applicant Form 9B Review';
  }, [rejected, hasDraft, submitted, isNokCase, nokQueried, nokPmgVerified, nokPagCleared, form9bReady, pagCleared, pigCleared, form9bAccepted, completed]);

  const progress = useMemo(() => {
    if (rejected) return 0;
    let score = 15;
    if (hasDraft) score = 20;
    if (submitted) score = 35;
    if (isNokCase) {
      if (nokQueried) return 45;
      if (nokPmgVerified) score = 65;
      if (nokPagCleared) score = 85;
      if (completed || (nokPmgVerified && nokPagCleared)) score = 100;
      return score;
    }
    if (form9bReady) score = 50;
    if (pagCleared) score = 65;
    if (pigCleared) score = 78;
    if (form9bReady) score = 80;
    if (form9bAccepted || completed) score = 92;
    if (completed) score = 100;
    return score;
  }, [rejected, hasDraft, submitted, isNokCase, nokQueried, nokPmgVerified, nokPagCleared, form9bReady, pagCleared, pigCleared, form9bAccepted, completed]);

  const steps = isNokCase ? [
    { title: 'NOK Claim', text: hasDraft ? 'Draft saved. Complete and submit when ready.' : submitted ? 'NOK claim submitted.' : 'Complete the NOK claim form.', state: rejected ? 'danger' : submitted ? 'complete' : 'current', time: application?.createdAt || application?.submittedAt },
    { title: 'PMG Verification', text: nokPmgVerified ? 'PMG verification completed.' : nokQueried ? 'PMG/PAG query requires response.' : 'PMG verifies deceased personnel and NOK details.', state: rejected ? 'danger' : nokPmgVerified ? 'complete' : submitted ? 'current' : 'pending', time: application?.updatedAt },
    { title: 'PAG Benefits', text: nokPagCleared ? 'PAG benefits review cleared.' : 'PAG reviews bank and benefits details.', state: rejected ? 'danger' : nokPagCleared ? 'complete' : nokPmgVerified ? 'current' : submitted ? 'current' : 'pending', time: application?.pagUpdatedAt },
    { title: 'Final Notice', text: completed || (nokPmgVerified && nokPagCleared) ? 'Claim processing completed.' : 'Await office decision and notice.', state: rejected ? 'danger' : (completed || (nokPmgVerified && nokPagCleared)) ? 'complete' : submitted ? 'current' : 'pending', time: application?.completedAt },
  ] as { title: string; text: string; state: StepState; time?: string }[] : [
    { title: 'Application', text: hasDraft ? 'Draft saved. Resume and submit when complete.' : submitted ? 'Application submitted and recorded.' : 'Complete and submit your application.', state: rejected ? 'danger' : submitted ? 'complete' : 'current', time: application?.createdAt || application?.submittedAt },
    { title: '051 PMG / Form 9B', text: form9bReady ? 'Form 9B released for applicant review.' : '051 PMG prepares and releases Form 9B.', state: rejected ? 'danger' : form9bReady ? 'complete' : submitted ? 'current' : 'pending', time: application?.form9bReleasedAt },
    { title: '081 PAG Review', text: pagCleared ? 'Financial clearance completed.' : 'Awaiting financial clearance.', state: rejected ? 'danger' : pagCleared ? 'complete' : form9bReady ? 'current' : 'pending', time: application?.pagUpdatedAt },
    { title: '057 PIG Review', text: pigCleared ? 'Investigation clearance completed.' : 'Awaiting investigation clearance.', state: rejected ? 'danger' : pigCleared ? 'complete' : pagCleared ? 'current' : 'pending', time: application?.pigUpdatedAt },
    { title: 'Certificate', text: completed ? 'Case completed and certificate processing finalized.' : 'Certificate notification comes after final approval.', state: rejected ? 'danger' : completed ? 'complete' : form9bReady ? 'current' : 'pending', time: application?.completedAt },
  ] as { title: string; text: string; state: StepState; time?: string }[];

  async function decideForm9B(decision: 'Approve' | 'Query') {
    try {
      const res = await api.decideForm9B({ decision, note: form9bQuery });
      setNotice(res.message || 'Form 9B decision submitted');
      setForm9bQuery('');
      await load();
    } catch (err: any) {
      setError(err.message || 'Unable to submit Form 9B decision');
    }
  }

  async function reviewRetirementId(decision: 'Approve' | 'Correction') { try { const res = await api.reviewRetirementId({ decision, note: retirementIdCorrection }); setNotice(res.message || 'Retirement ID reviewed'); setRetirementIdCorrection(''); await load(); } catch (err: any) { setError(err.message || 'Unable to review retirement ID'); } }
  async function reviewCertificate(decision: 'Approve' | 'Query' = 'Approve') { try { const res = await api.reviewCertificate({ decision, note: certificateQuery }); setNotice(res.message || 'Digital certificate reviewed'); setCertificateQuery(''); await load(); } catch (err: any) { setError(err.message || 'Unable to review certificate'); } }

  return (
    <main className="min-h-screen bg-[#071426] text-slate-900">
      <Toast message={notice} type="success" onClose={() => setNotice('')} />
      <Toast message={warning} type="warning" onClose={() => setWarning('')} />
      <Toast message={error} type="error" onClose={() => setError('')} />

      <div className="relative min-h-screen overflow-hidden">
        <div className="pointer-events-none absolute inset-0 opacity-[0.045]" style={{ backgroundImage: `url(${nafLogo})`, backgroundRepeat: 'no-repeat', backgroundPosition: 'center 160px', backgroundSize: 'min(78vw, 760px)' }} />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(212,160,23,.22),transparent_28%),linear-gradient(135deg,rgba(10,26,47,.95),rgba(7,20,38,.98)_45%,rgba(2,6,23,1))]" />

        <div className="relative z-10 flex min-h-screen">
          <ApplicantSidebar mobileOpen={mobileMenu} setMobileOpen={setMobileMenu} notifications={notifications.length} isNokCase={isNokCase} />

          <section className="flex min-w-0 flex-1 flex-col">
            <header className="sticky top-0 z-30 border-b border-white/10 bg-[#071426]/80 px-4 py-4 backdrop-blur-xl lg:px-7">
              <div className="flex items-center justify-between gap-4">
                <button onClick={() => setMobileMenu(true)} className="rounded-2xl border border-white/10 bg-white/10 px-4 py-3 font-black text-white lg:hidden">Menu</button>
                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-[0.24em] text-[#d4a017]">{isNokCase ? 'NOK Claim Portal' : 'Applicant Portal'}</p>
                  <h1 className="truncate text-2xl font-black text-white md:text-3xl">Welcome, {isNokCase ? (application?.nokFullName || user?.serviceNumber || 'Next of Kin') : (application?.fullName || user?.serviceNumber || 'Applicant')}</h1>
                </div>
                <button onClick={logout} className="inline-flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-3 font-black text-white transition hover:bg-white/20"><LogOut className="h-5 w-5" /> <span className="hidden sm:inline">Logout</span></button>
              </div>
            </header>

            <div className="grid flex-1 gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:p-7 2xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="min-w-0 space-y-6">
                <section className="rounded-[2rem] border border-white/10 bg-white/[0.97] p-5 shadow-2xl shadow-black/25 md:p-7">
                  <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.22em] text-[#b8840d]">Current Processing Stage</p>
                      <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-950 md:text-4xl">{currentStage}</h2>
                      <p className="mt-2 max-w-2xl font-semibold text-slate-600">Track your application and office actions.</p>
                    </div>
                    <div className="rounded-[1.75rem] border border-amber-200 bg-amber-50 p-4 text-center xl:min-w-48">
                      <p className="text-xs font-black uppercase tracking-widest text-amber-700">Progress</p>
                      <p className="mt-1 text-4xl font-black text-slate-950">{progress}%</p>
                    </div>
                  </div>
                  <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full transition-all ${rejected ? 'bg-red-600' : 'bg-gradient-to-r from-[#d4a017] to-emerald-500'}`} style={{ width: `${progress}%` }} />
                  </div>
                </section>

                <section className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
                  <MetricCard title={isNokCase ? "Claim Status" : "Application Status"} value={rejected ? 'Rejected' : submitted ? (isNokCase ? 'Submitted Claim' : 'Submitted') : 'Not Submitted'} tone={rejected ? 'danger' : submitted ? 'success' : 'warning'} icon={<ClipboardCheck />} />
                  <MetricCard title="Current Stage" value={currentStage} tone={rejected ? 'danger' : 'info'} icon={<Clock3 />} />
                  {!isNokCase && <MetricCard title="Certificate Status" value={application?.certificateNotificationSent ? 'Ready Notice Sent' : completed ? 'Ready' : 'Not Ready'} tone={application?.certificateNotificationSent || completed ? 'success' : 'warning'} icon={<ShieldCheck />} />}
                  {isNokCase && <MetricCard title="PAG Benefits" value={nokPagCleared ? 'Cleared' : nokQueried ? 'Query' : 'Pending'} tone={nokPagCleared ? 'success' : nokQueried ? 'warning' : 'info'} icon={<HeartPulse />} />}
                  <MetricCard title="Pending Queries" value={String(openQueries.length)} tone={openQueries.length ? 'warning' : 'success'} icon={<MessageSquare />} />
                </section>

                {rejected && <RejectedCard application={application} />}
                <QueryResponsePanel queries={queries} queryResponse={queryResponse} setQueryResponse={setQueryResponse} setQueryAttachment={setQueryAttachment} submitQueryResponse={submitQueryResponse} />

                <section id="clearance" className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl shadow-black/10 md:p-7">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.22em] text-sky-700">{isNokCase ? 'Claim Timeline' : 'Clearance Timeline'}</p>
                      <h2 className="mt-1 text-2xl font-black text-slate-950 md:text-3xl">{isNokCase ? 'NOK Processing Roadmap' : 'Processing Roadmap'}</h2>
                    </div>
                    {(!submitted || rejected) && <a href="/apply" className="rounded-2xl bg-[#d4a017] px-6 py-3 text-center font-black text-slate-950 shadow-lg shadow-amber-900/20 transition hover:bg-[#eab308]">{rejected ? 'Reapply' : hasDraft ? 'Resume Draft' : 'Start Application'}</a>}
                  </div>
                  <div className="mt-7 grid gap-4 2xl:grid-cols-5">
                    {steps.map((step, idx) => <ProcessStep key={step.title} step={step} index={idx + 1} />)}
                  </div>
                </section>

                <section id="documents" className="grid gap-5 xl:grid-cols-2">
                  <DocumentStatus submitted={submitted} application={application} mortgageCleared={mortgageCleared} form9bReady={form9bReady} isNokCase={isNokCase} />
                  <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl shadow-black/10 md:p-7">
                    <p className="text-xs font-black uppercase tracking-[0.22em] text-sky-700">Applicant Actions</p>
                    <h2 className="mt-1 text-2xl font-black text-slate-950">What You Can Do Now</h2>
                    <div className="mt-5 grid gap-3">
                      {(!submitted || rejected) && <ActionLink href="/apply" icon={<ClipboardCheck />} title={rejected ? 'Reapply' : hasDraft ? 'Resume Draft' : 'Start Application'} text={rejected ? 'Correct the application and submit again.' : hasDraft ? 'Continue your saved draft.' : 'Complete and submit your forms.'} />}
                      {submitted && <ActionButton icon={<FileText />} title="View Submitted Details" text="View submitted record." onClick={() => api.openApplicationPreview().catch((err:any)=>setError(err.message || 'Unable to open application preview'))} />}
                      {!isNokCase && (form9bReady ? <ActionButton icon={<FileText />} title={form9bAccepted ? "View Approved Form 9B" : "View / Print Form 9B"} text={form9bAccepted ? "Review completed." : "Review Form 9B."} onClick={() => api.openForm9BPreview().catch((err:any)=>setError(err.message || 'Unable to open Form 9B'))} /> : <ActionButton icon={<FileText />} title="Form 9B Pending" text="Pending PMG release." onClick={() => setWarning('Form 9B is still pending. 051 PMG has not released it to you yet.')} />)}
                      {!isNokCase && retirementId && (retirementIdNeedsReview ? <ActionLink href="#retirement-id" icon={<ShieldCheck />} title="Review 057 PIG ID" text="Review retirement ID." /> : <ActionButton icon={<ShieldCheck />} title="View Approved 057 PIG ID" text="ID review completed." onClick={() => api.openRetirementIdPreview().catch((err:any)=>setError(err.message || 'Unable to open retirement ID'))} />)}
                      <ActionLink href="#notifications" icon={<Bell />} title="Check Notifications" text="View messages and notices." />
                    </div>
                  </section>
                </section>

                {!isNokCase && form9bNeedsReview && !rejected && (
                  <section className="rounded-[2rem] border border-amber-200 bg-amber-50 p-5 shadow-2xl shadow-black/10 md:p-7">
                    <p className="text-xs font-black uppercase tracking-[0.22em] text-amber-700">Applicant Form 9B Review</p>
                    <h2 className="mt-1 text-2xl font-black text-slate-950">Review Form 9B</h2>
                    <p className="mt-2 font-semibold text-slate-700">Open and review your Form 9B. Approve it if correct. If any detail is wrong, raise a query for 051 PMG correction.</p>
                    <textarea value={form9bQuery} onChange={(e) => setForm9bQuery(e.target.value)} placeholder="Enter query here if any detail on Form 9B is incorrect..." className="form-input mt-5 min-h-28" />
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <button onClick={() => decideForm9B('Approve')} className="rounded-2xl bg-emerald-700 px-6 py-4 font-black text-white hover:bg-emerald-800">Approve Form 9B</button>
                      <button onClick={() => decideForm9B('Query')} className="rounded-2xl bg-amber-600 px-6 py-4 font-black text-white hover:bg-amber-700">Raise Form 9B Query</button>
                    </div>
                  </section>
                )}

                {!isNokCase && form9bAccepted && !form9bNeedsReview && <p className="rounded-[2rem] bg-emerald-50 p-5 font-black text-emerald-800 shadow-xl shadow-black/5">Form 9B already approved. It will not return for review unless PMG recalls or re-releases it after correction.</p>}
                {retirementIdNeedsReview && (
                  <section id="retirement-id" className="rounded-[2rem] border border-emerald-200 bg-emerald-50 p-5 shadow-2xl shadow-black/10 md:p-7">
                    <p className="text-xs font-black uppercase tracking-[0.22em] text-emerald-700">057 PIG Retirement ID Review</p>
                    <h2 className="mt-1 text-2xl font-black text-slate-950">Review Your Retirement ID Card</h2>
                    <p className="mt-2 font-semibold text-slate-700">057 PIG has generated your retirement ID card. Confirm your passport, name, rank, retirement date and years of service before printing.</p>
                    <div className="mt-4 rounded-2xl bg-white p-4 text-sm font-bold text-slate-700">ID No: <span className="text-slate-950">{retirementId.idNumber}</span><br/>Status: <span className="text-emerald-800">{retirementId.status}</span><br/>Applicant Review: <span className="text-emerald-800">{retirementId.reviewStatus}</span></div>
                    <textarea value={retirementIdCorrection} onChange={(e)=>setRetirementIdCorrection(e.target.value)} placeholder="If any detail is wrong, type the correction required here before requesting correction..." className="form-input mt-5 min-h-24" />
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <button onClick={() => api.openRetirementIdPreview().catch((err:any)=>setError(err.message || 'Unable to open ID preview'))} className="rounded-2xl bg-slate-900 px-6 py-4 text-center font-black text-white hover:bg-black">Open ID Preview</button>
                      {retirementId.reviewStatus !== 'Applicant Approved' && <button onClick={()=>reviewRetirementId('Approve')} className="rounded-2xl bg-emerald-700 px-6 py-4 font-black text-white hover:bg-emerald-800">Approve ID Details</button>}
                      {retirementId.reviewStatus !== 'Applicant Approved' && <button onClick={()=>reviewRetirementId('Correction')} className="rounded-2xl bg-amber-600 px-6 py-4 font-black text-white hover:bg-amber-700">Request Correction</button>}
                    </div>
                  </section>
                )}
                {!isNokCase && retirementId && !retirementIdNeedsReview && (
                  <p className="rounded-[2rem] bg-emerald-50 p-5 font-black text-emerald-800 shadow-xl shadow-black/5">057 PIG Retirement ID already approved. It will not return for review unless PIG re-releases a corrected ID.</p>
                )}
                {certificate && (
                  <section id="certificate" className="rounded-[2rem] border border-sky-200 bg-sky-50 p-5 shadow-2xl shadow-black/10 md:p-7">
                    <p className="text-xs font-black uppercase tracking-[0.22em] text-sky-700">Digital Certificate Review</p>
                    <h2 className="mt-1 text-2xl font-black text-slate-950">Review Digital Retirement Certificate</h2>
                    <p className="mt-2 font-semibold text-slate-700">051 PMG has generated your digital certificate. Approve it if the details are correct, or raise a certificate query if PMG must correct anything.</p>
                    <div className="mt-4 rounded-2xl bg-white p-4 text-sm font-bold text-slate-700">Certificate No: <span className="text-slate-950">{certificate.certificateNumber}</span><br/>Status: <span className="text-sky-800">{certificate.status}</span></div>
                    {certificate.status === 'Applicant Query' && <p className="mt-4 rounded-2xl bg-amber-100 p-4 font-black text-amber-800">Certificate query already sent to 051 PMG. The corrected certificate will return here for review.</p>}
                    {certificate.status !== 'Applicant Reviewed' && certificate.status !== 'Applicant Query' && <textarea value={certificateQuery} onChange={(e)=>setCertificateQuery(e.target.value)} placeholder="If any certificate detail is wrong, type the correction/query here before sending to 051 PMG..." className="form-input mt-5 min-h-24" />}
                    <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                      <button onClick={() => api.openCertificatePreview().catch((err:any)=>setError(err.message || 'Unable to open certificate'))} className="rounded-2xl bg-sky-800 px-6 py-4 text-center font-black text-white hover:bg-sky-900">Open Certificate</button>
                      {certificate.status !== 'Applicant Reviewed' && certificate.status !== 'Applicant Query' && <button onClick={()=>reviewCertificate('Approve')} className="rounded-2xl bg-emerald-700 px-6 py-4 font-black text-white hover:bg-emerald-800">Approve Certificate</button>}
                      {certificate.status !== 'Applicant Reviewed' && certificate.status !== 'Applicant Query' && <button onClick={()=>reviewCertificate('Query')} className="rounded-2xl bg-amber-600 px-6 py-4 font-black text-white hover:bg-amber-700">Raise Certificate Query</button>}
                    </div>
                  </section>
                )}

              </div>

              <aside className="min-w-0 space-y-6">
                <ProfileCard user={user} application={application} passport={passport} />
                <NextAction submitted={submitted} rejected={rejected} form9bReady={form9bReady} form9bAccepted={form9bAccepted} completed={completed} isNokCase={isNokCase} nokPmgVerified={nokPmgVerified} nokPagCleared={nokPagCleared} />
                <NotificationsPanel notifications={notifications} />
                <RecentActivity application={application} notifications={notifications} queries={queries} isNokCase={isNokCase} />
              </aside>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function ApplicantSidebar({ mobileOpen, setMobileOpen, notifications, isNokCase }: { mobileOpen: boolean; setMobileOpen: (v: boolean) => void; notifications: number; isNokCase?: boolean }) {
  const items = [
    { label: 'Overview', icon: <LayoutDashboard className="h-5 w-5" />, href: '/dashboard' },
    { label: isNokCase ? 'My Claim' : 'My Application', icon: <ClipboardCheck className="h-5 w-5" />, href: '/apply' },
    { label: isNokCase ? 'Claim Status' : 'Clearance Status', icon: <ShieldCheck className="h-5 w-5" />, href: '#clearance' },
    { label: 'Documents', icon: <FolderOpen className="h-5 w-5" />, href: '#documents' },
    ...(!isNokCase ? [{ label: 'Certificate Status', icon: <FileText className="h-5 w-5" />, href: '#certificate' }] : []),
    { label: 'Notifications', icon: <Bell className="h-5 w-5" />, href: '#notifications', badge: notifications },
    { label: 'Profile', icon: <UserRound className="h-5 w-5" />, href: '#profile' },
  ];
  return <>
    {mobileOpen && <button aria-label="Close menu" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-black/60 lg:hidden" />}
    <aside className={`fixed inset-y-0 left-0 z-50 w-80 border-r border-white/10 bg-[#06101f]/95 p-5 text-white shadow-2xl backdrop-blur-xl transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src={nafLogo} className="h-12 w-12 object-contain" alt="NAF logo" />
          <div><p className="text-xs font-black uppercase tracking-[0.2em] text-[#d4a017]">NAF</p><h2 className="text-lg font-black leading-tight">{isNokCase ? 'NOK Claim Portal' : 'Applicant Portal'}</h2></div>
        </div>
        <button onClick={() => setMobileOpen(false)} className="rounded-xl bg-white/10 px-3 py-2 text-sm font-black lg:hidden">Close</button>
      </div>
      <nav className="mt-8 space-y-2">
        {items.map(item => <a key={item.label} href={item.href} onClick={() => setMobileOpen(false)} className="group flex items-center justify-between rounded-2xl px-4 py-3 font-black text-slate-200 transition hover:bg-white/10 hover:text-white">
          <span className="flex items-center gap-3">{item.icon}{item.label}</span>
          {item.badge ? <span className="rounded-full bg-[#d4a017] px-2 py-0.5 text-xs text-slate-950">{item.badge}</span> : <ChevronRight className="h-4 w-4 opacity-40 group-hover:opacity-100" />}
        </a>)}
      </nav>
      <div className="mt-8 rounded-[1.5rem] border border-white/10 bg-white/5 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-[#d4a017]">Need Help?</p>
        <p className="mt-2 text-sm font-semibold text-slate-300">Use notifications and queries to respond to office corrections.</p>
      </div>
    </aside>
  </>;
}

function MetricCard({ title, value, icon, tone }: { title: string; value: string; icon: any; tone: 'success' | 'danger' | 'warning' | 'info' }) {
  const styles: Record<string, string> = {
    success: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    danger: 'bg-red-50 text-red-700 border-red-100',
    warning: 'bg-amber-50 text-amber-700 border-amber-100',
    info: 'bg-sky-50 text-sky-700 border-sky-100',
  };
  return <div className="min-w-0 rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl shadow-black/10">
    <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border ${styles[tone]}`}>{icon}</div>
    <p className="text-xs font-black uppercase tracking-wide text-slate-500">{title}</p>
    <p className="mt-2 break-words text-xl font-black leading-tight text-slate-950">{value}</p>
  </div>;
}

function ProcessStep({ step, index }: { key?: string; step: { title: string; text: string; state: StepState; time?: string }; index: number }) {
  const complete = step.state === 'complete';
  const current = step.state === 'current';
  const danger = step.state === 'danger';
  const bg = danger ? 'border-red-200 bg-red-50' : complete ? 'border-emerald-200 bg-emerald-50' : current ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-slate-50';
  const icon = danger ? 'bg-red-600 text-white' : complete ? 'bg-emerald-600 text-white' : current ? 'bg-[#d4a017] text-slate-950' : 'bg-slate-200 text-slate-500';
  return <div className={`relative min-w-0 rounded-[1.75rem] border p-4 ${bg}`}>
    <div className={`flex h-11 w-11 items-center justify-center rounded-full font-black ${icon}`}>{complete ? <CheckCircle2 className="h-6 w-6" /> : danger ? <Ban className="h-6 w-6" /> : index}</div>
    <h3 className="mt-4 text-lg font-black text-slate-950">{step.title}</h3>
    <p className="mt-2 text-sm font-semibold leading-relaxed text-slate-600">{step.text}</p>
    <p className="mt-3 text-xs font-bold text-slate-500">{step.time ? new Date(step.time).toLocaleString() : current ? 'In progress' : complete ? 'Completed' : 'Pending'}</p>
  </div>;
}

function ProfileCard({ user, application, passport }: any) {
  return <section id="profile" className="rounded-[2rem] border border-white/10 bg-white/[0.97] p-5 shadow-2xl shadow-black/25">
    <div className="flex items-center gap-4">
      {passport ? <img src={passport} alt="Applicant passport" className="h-20 w-20 rounded-3xl border-4 border-amber-100 object-cover shadow-lg" /> : <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-sky-100 text-sky-700"><UserRound className="h-10 w-10" /></div>}
      <div className="min-w-0">
        <p className="text-xs font-black uppercase tracking-widest text-[#b8840d]">Applicant Profile</p>
        <h2 className="truncate text-xl font-black text-slate-950">{application?.fullName || user?.serviceNumber || 'Applicant'}</h2>
        <p className="truncate text-sm font-semibold text-slate-500">{user?.email}</p>
      </div>
    </div>
    <div className="mt-5 grid gap-3 text-sm font-semibold text-slate-700">
      <InfoRow label="Service No" value={user?.serviceNumber} />
      <InfoRow label="Rank" value={application?.rank || user?.rank || 'Not provided'} />
      <InfoRow label="Category" value={user?.personnelType || application?.personnelType || 'Not provided'} />
      <InfoRow label="Authority" value={user?.authorityType || 'Not provided'} />
      <InfoRow label="Pickup Location" value={application?.certificateCollectionLocation || 'Not selected'} />
    </div>
  </section>;
}

function InfoRow({ label, value }: { label: string; value: any }) {
  return <div className="rounded-2xl bg-slate-50 p-3"><p className="text-xs font-black uppercase tracking-widest text-slate-400">{label}</p><p className="mt-1 break-words font-black text-slate-900">{value || 'N/A'}</p></div>;
}

function NextAction({ submitted, rejected, form9bReady, form9bAccepted, completed, isNokCase, nokPmgVerified, nokPagCleared }: { submitted: boolean; rejected: boolean; form9bReady: boolean; form9bAccepted: boolean; completed: boolean; isNokCase?: boolean; nokPmgVerified?: boolean; nokPagCleared?: boolean }) {
  let title = isNokCase ? 'Start NOK claim' : 'Start your application';
  let text = isNokCase ? 'Complete the NOK deceased personnel claim form and upload required documents.' : 'Complete your application form and upload required details.';
  let tone = 'bg-amber-50 border-amber-200 text-amber-900';
  if (rejected) { title = isNokCase ? 'Claim rejected' : 'Application rejected'; text = 'Review the rejection reason and contact 051 PMG for clarification.'; tone = 'bg-red-50 border-red-200 text-red-900'; }
  else if (completed || (isNokCase && nokPmgVerified && nokPagCleared)) { title = 'Processing completed'; text = isNokCase ? 'PMG/PAG processing is complete. Watch for final notice.' : 'Watch for certificate collection instructions from PMG.'; tone = 'bg-emerald-50 border-emerald-200 text-emerald-900'; }
  else if (!isNokCase && form9bReady && !form9bAccepted) { title = 'Review Form 9B'; text = 'Open Form 9B and approve or raise a query.'; }
  else if (submitted) { title = isNokCase ? 'Wait for PMG/PAG updates' : 'Wait for clearance updates'; text = isNokCase ? 'Your claim is being verified by PMG and reviewed by PAG.' : 'Your application is being processed by the responsible units.'; tone = 'bg-sky-50 border-sky-200 text-sky-900'; }
  return <section className={`rounded-[2rem] border p-5 shadow-2xl shadow-black/10 ${tone}`}>
    <p className="text-xs font-black uppercase tracking-widest opacity-70">Next Action</p>
    <h2 className="mt-1 text-xl font-black">{title}</h2>
    <p className="mt-2 text-sm font-semibold leading-relaxed">{text}</p>
  </section>;
}

function NotificationsPanel({ notifications }: { notifications: any[] }) {
  return <section id="notifications" className="rounded-[2rem] border border-white/10 bg-white/[0.97] p-5 shadow-2xl shadow-black/25">
    <div className="flex items-center justify-between gap-3">
      <div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Notifications</p><h2 className="text-xl font-black text-slate-950">Latest Updates</h2></div>
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-700"><Bell className="h-6 w-6" /></div>
    </div>
    <div className="mt-5 space-y-3">
      {notifications.length ? notifications.slice(0, 5).map((n: any, i: number) => <div key={i} className="rounded-2xl bg-slate-50 p-4">
        <p className="font-black text-slate-950">{n.title || 'Notification'}</p>
        <p className="mt-1 text-sm font-semibold text-slate-600">{n.message}</p>
        {n.createdAt && <p className="mt-2 text-xs font-bold text-slate-400">{new Date(n.createdAt).toLocaleString()}</p>}
      </div>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No notifications yet.</p>}
    </div>
  </section>;
}

function RecentActivity({ application, notifications, queries, isNokCase }: { application: any; notifications: any[]; queries: any[]; isNokCase?: boolean }) {
  const events = [
    application?.createdAt && { title: isNokCase ? 'NOK claim submitted' : 'Application submitted', time: application.createdAt, icon: <ClipboardCheck className="h-4 w-4" /> },
    !isNokCase && application?.form9bReleasedAt && { title: 'Form 9B released', time: application.form9bReleasedAt, icon: <FileText className="h-4 w-4" /> },
    ...(queries || []).slice(0, 2).map((q: any) => ({ title: q.subject || 'PMG query raised', time: q.createdAt, icon: <MessageSquare className="h-4 w-4" /> })),
    ...(notifications || []).slice(0, 2).map((n: any) => ({ title: n.title || 'Notification received', time: n.createdAt, icon: <Mail className="h-4 w-4" /> })),
  ].filter(Boolean) as any[];
  return <section className="rounded-[2rem] border border-white/10 bg-white/[0.97] p-5 shadow-2xl shadow-black/25">
    <p className="text-xs font-black uppercase tracking-widest text-sky-700">Activity</p>
    <h2 className="text-xl font-black text-slate-950">Recent Movement</h2>
    <div className="mt-5 space-y-3">
      {events.length ? events.map((e, idx) => <div key={idx} className="flex gap-3 rounded-2xl bg-slate-50 p-3">
        <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">{e.icon}</div>
        <div className="min-w-0"><p className="font-black text-slate-900">{e.title}</p><p className="text-xs font-bold text-slate-400">{e.time ? new Date(e.time).toLocaleString() : 'Recently'}</p></div>
      </div>) : <p className="rounded-2xl bg-slate-50 p-4 text-sm font-semibold text-slate-500">No activity yet.</p>}
    </div>
  </section>;
}

function RejectedCard({ application }: { application: any }) {
  return <section className="rounded-[2rem] border-2 border-red-200 bg-red-50 p-5 shadow-2xl shadow-red-950/10 md:p-7">
    <div className="flex gap-4">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red-600 text-white"><Ban className="h-7 w-7" /></div>
      <div className="min-w-0">
        <p className="text-xs font-black uppercase tracking-widest text-red-700">Application Rejected</p>
        <h2 className="mt-1 text-2xl font-black text-red-950">Your application was rejected by PMG</h2>
        <p className="mt-3 font-bold text-red-900">Reason:</p>
        <p className="mt-1 whitespace-pre-wrap rounded-2xl bg-white p-4 text-slate-800 shadow-sm">{application?.rejectionReason || application?.pagQuery || 'PMG did not provide a detailed reason. Please contact 051 PMG for clarification.'}</p>
        <p className="mt-3 text-sm font-semibold text-red-900">Rejected by: {application?.rejectedBy || 'PMG'} {application?.rejectedAt ? `• ${new Date(application.rejectedAt).toLocaleString()}` : ''}</p><a href="/apply" className="mt-5 inline-flex rounded-2xl bg-red-700 px-5 py-3 font-black text-white hover:bg-red-800">Correct and Reapply</a>
      </div>
    </div>
  </section>;
}

function DocumentStatus({ submitted, application, mortgageCleared, form9bReady, isNokCase }: { submitted: boolean; application: any; mortgageCleared: boolean; form9bReady: boolean; isNokCase?: boolean }) {
  const docs = isNokCase ? [
    { title: 'NOK Claim Package', ready: submitted, text: submitted ? 'Submitted' : 'Not submitted' },
    { title: 'NOK Passport', ready: Boolean(application?.attachments?.nokPassport || application?.documents?.some?.((d:any)=>String(d.documentType||'').toLowerCase().includes('passport'))), text: 'Required upload' },
    { title: 'Death Certificate / Casualty Signal', ready: Boolean(application?.attachments?.deathCertificate || application?.documents?.some?.((d:any)=>String(d.documentType||'').toLowerCase().includes('death'))), text: 'Required upload' },
    { title: 'NOK Means of ID', ready: Boolean(application?.attachments?.nokMeansOfId || application?.documents?.some?.((d:any)=>String(d.documentType||'').toLowerCase().includes('means'))), text: 'Required upload' },
    { title: 'PAG Benefits Review', ready: String(application?.pagStatus || '').toLowerCase().includes('clear'), text: application?.pagStatus || 'Pending' },
  ] : [
    { title: 'Application Package', ready: submitted, text: submitted ? 'Submitted' : 'Not submitted' },
    { title: 'Passport Photograph', ready: Boolean(application?.passportDataUrl), text: application?.passportDataUrl ? 'Uploaded' : 'Missing' },
    { title: 'NHIS / AFSHIP', ready: submitted, text: application?.nhisStatus || (submitted ? 'Submitted' : 'Pending') },
    { title: 'Mortgage / NHF', ready: mortgageCleared, text: application?.mortgageStatus || 'Pending PAG' },
    { title: 'Form 9B', ready: form9bReady, text: form9bReady ? 'Released' : 'Pending PMG' },
  ];
  return <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-2xl shadow-black/10 md:p-7">
    <p className="text-xs font-black uppercase tracking-[0.22em] text-sky-700">Documents</p>
    <h2 className="mt-1 text-2xl font-black text-slate-950">{isNokCase ? 'Claim Document Status' : 'Document Status'}</h2>
    <div className="mt-5 space-y-3">
      {docs.map(doc => <div key={doc.title} className="flex items-center justify-between gap-4 rounded-2xl bg-slate-50 p-4">
        <div className="min-w-0"><p className="font-black text-slate-950">{doc.title}</p><p className="text-sm font-semibold text-slate-500">{doc.text}</p></div>
        <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${doc.ready ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{doc.ready ? 'Ready' : 'Pending'}</span>
      </div>)}
    </div>
  </section>;
}

function ActionLink({ href, icon, title, text, external }: { href: string; icon: any; title: string; text: string; external?: boolean }) {
  return <a href={href} target={external ? '_blank' : undefined} rel={external ? 'noreferrer' : undefined} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-amber-300 hover:bg-amber-50">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-50 text-sky-700 group-hover:bg-[#d4a017] group-hover:text-slate-950">{icon}</span>
    <span className="min-w-0"><span className="block font-black text-slate-950">{title}</span><span className="block text-sm font-semibold text-slate-500">{text}</span></span>
  </a>;
}

function ActionButton({ icon, title, text, onClick }: { icon: any; title: string; text: string; onClick: () => void }) {
  return <button onClick={onClick} className="group flex w-full items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-amber-300 hover:bg-amber-50">
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-600 group-hover:bg-[#d4a017] group-hover:text-slate-950">{icon}</span>
    <span className="min-w-0"><span className="block font-black text-slate-950">{title}</span><span className="block text-sm font-semibold text-slate-500">{text}</span></span>
  </button>;
}

function QueryResponsePanel({ queries, queryResponse, setQueryResponse, setQueryAttachment, submitQueryResponse }: any) {
  const open = (queries || []).filter((q: any) => q.status !== 'Resolved');
  if (!open.length) return null;
  return <section className="rounded-[2rem] border border-amber-200 bg-white p-5 shadow-2xl shadow-black/10 md:p-7">
    <p className="text-xs font-black uppercase tracking-[0.22em] text-amber-700">PMG Query / Correction</p>
    <h2 className="mt-1 text-2xl font-black text-slate-950">Action Required</h2>
    <p className="mt-2 font-semibold text-slate-600">Respond to PMG queries here. Add a correction note and attach any corrected document if required.</p>
    <div className="mt-5 space-y-4">
      {open.map((q: any) => <div key={q.id} className="rounded-3xl border border-amber-200 bg-amber-50 p-5">
        <div className="flex flex-col justify-between gap-2 md:flex-row">
          <div className="min-w-0">
            <p className="text-sm font-black uppercase tracking-widest text-amber-700">{q.status}</p>
            <h3 className="text-xl font-black">{q.subject || 'PMG Query'}</h3>
            <p className="mt-2 text-slate-700">{q.message}</p>
          </div>
          <p className="shrink-0 text-sm text-slate-500">Raised: {q.createdAt ? new Date(q.createdAt).toLocaleString() : ''}</p>
        </div>
        {q.responseMessage && <div className="mt-4 rounded-2xl bg-white p-4 text-sm"><b>Your previous response:</b><br />{q.responseMessage}</div>}
        <textarea className="form-input mt-4 min-h-24" placeholder="Type your response/correction explanation" value={queryResponse[q.id] || ''} onChange={(e)=>setQueryResponse((cur: any)=>({...cur, [q.id]: e.target.value}))} />
        <input type="file" className="mt-3 block w-full rounded-2xl border border-amber-200 bg-white p-3" onChange={(e)=>setQueryAttachment((cur: any)=>({...cur, [q.id]: e.target.files?.[0] || null}))} />
        <button onClick={()=>submitQueryResponse(q.id)} className="mt-4 rounded-2xl bg-amber-600 px-5 py-3 font-black text-white hover:bg-amber-700">Submit Response to PMG</button>
      </div>)}
    </div>
  </section>;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
