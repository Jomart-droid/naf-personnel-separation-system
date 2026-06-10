import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, ClipboardEdit, FileText, Mail, MessageSquare, Paperclip, Printer, Save, Send, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { staffApi, API_URL } from '../api';
import nafLogo from '../assets/naf-logo.png';
import Toast from '../components/Toast';



type AppRecord = Record<string, any>;
type Tab = 'overview' | 'application' | 'registry' | 'comparison' | 'form9b' | 'certificate' | 'nhis' | 'mortgage' | 'communication' | 'history';

const OFFICER_RANKS = ['Pilot Officer','Flying Officer','Flight Lieutenant','Squadron Leader','Wing Commander','Group Captain','Air Commodore','Air Vice Marshal','Air Marshal','Air Chief Marshal'];
const AIRMEN_RANKS = ['Aircraftman / Aircraftwoman','Lance Corporal','Corporal','Sergeant','Flight Sergeant','Warrant Officer','Master Warrant Officer','Air Warrant Officer'];
const NAF_UNITS = ['051 PMG - IKEJA','081 PAG - IKEJA','057 PIG - IKEJA','015 SIG - IKEJA','AFIT - KADUNA','101 ADG - MAKURDI','103 STG - YOLA','105 CG - MAIDUGURI','107 AMG - BENIN','109 CRG - GOMBE','301 HAG - IKEJA','401 FTS - KADUNA','541 COMMS GP - ENUGU','651 BSG - IKEJA','661 NAFH - IKEJA'];
const NIGERIAN_STATES = ['Abia','Adamawa','Akwa Ibom','Anambra','Bauchi','Bayelsa','Benue','Borno','Cross River','Delta','Ebonyi','Edo','Ekiti','Enugu','FCT','Gombe','Imo','Jigawa','Kaduna','Kano','Katsina','Kebbi','Kogi','Kwara','Lagos','Nasarawa','Niger','Ogun','Ondo','Osun','Oyo','Plateau','Rivers','Sokoto','Taraba','Yobe','Zamfara'];

export default function PmgApplicationReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const applicationId = Number(id);
  const [app, setApp] = useState<AppRecord | null>(null);
  const [edit, setEdit] = useState<AppRecord>({});
  const [form9b, setForm9b] = useState<AppRecord>({});
  const [note, setNote] = useState('');
  const [certificateMessage, setCertificateMessage] = useState('');
  const [certificateData, setCertificateData] = useState<AppRecord>({});
  const [active, setActive] = useState<Tab>('overview');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load() {
    try {
      setError('');
      const r = await staffApi.applicationDetail(applicationId);
      setApp(r.application);
      setEdit(pickEditableApplication(r.application));
      setForm9b(r.application?.form9bPayload || {});
      setCertificateData(defaultCertificateData(r.application));
    } catch (e: any) {
      setError(e.message || 'Unable to load PMG review file');
    }
  }

  useEffect(() => { load(); }, [applicationId]);

  async function run(action: () => Promise<any>) {
    try {
      setNotice(''); setError('');
      const r = await action();
      setNotice(r.message || 'Action completed');
      await load();
    } catch (e: any) {
      setError(e.message || 'Action failed');
    }
  }

  const comparison = useMemo(() => (app ? comparisonRows(app, edit) : []), [app, edit]);
  const category = appCategory(app || edit);
  const ranks = category === 'Officer' ? OFFICER_RANKS : AIRMEN_RANKS;

  if (!app) {
    return <main className="min-h-screen bg-sky-50 p-8 text-slate-900">{error || 'Loading PMG application review...'}</main>;
  }

  return (
    <main className="min-h-screen bg-sky-50 text-slate-900"><Toast message={notice} type="success" onClose={() => setNotice('')} /><Toast message={error} type="error" onClose={() => setError('')} />
      <header className="sticky top-0 z-20 border-b border-sky-100 bg-white/95 px-5 py-4 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <img src={nafLogo} className="h-14 w-14 object-contain" />
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-sky-700">PMG Application Review</p>
              <h1 className="text-2xl font-black">{app.fullName || 'Unnamed applicant'}</h1>
              <p className="text-sm text-slate-600">{app.serviceNo || 'Service No'} • {category} • {app.rank || 'Rank'} • {app.lastUnit || 'Unit'}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/dashboard" className="rounded-xl bg-slate-100 px-4 py-2 font-black text-slate-700"><ArrowLeft className="mr-1 inline h-4 w-4"/>Back</Link>
            <a target="_blank" rel="noreferrer" href={`${API_URL}${app.form9bUrl || `/api/admin/applications/${app.id}/form9b-preview`}`} className="rounded-xl bg-sky-900 px-4 py-2 font-black text-white"><Printer className="mr-1 inline h-4 w-4"/>Print Form 9B</a>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl p-5 lg:p-8">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-6">
            <ProfileBlock app={app} comparison={comparison} />

            <div className="overflow-x-auto rounded-[2rem] bg-white p-3 shadow-xl">
              <div className="flex min-w-max gap-2">
                {(['overview','application','registry','comparison','form9b','certificate','nhis','mortgage','communication','history'] as Tab[]).map((t) => (
                  <button key={t} onClick={() => setActive(t)} className={`rounded-2xl px-4 py-3 text-sm font-black capitalize ${active===t?'bg-sky-900 text-white':'bg-sky-50 text-sky-900 hover:bg-sky-100'}`}>{t}</button>
                ))}
              </div>
            </div>

            {active === 'overview' && <OverviewTab app={app} comparison={comparison} />}
            {active === 'application' && <ApplicationEditTab edit={edit} setEdit={setEdit} ranks={ranks} save={() => run(() => staffApi.updateApplication(app.id, edit))} />}
            {active === 'registry' && <RegistryTab app={app} />}
            {active === 'comparison' && <ComparisonTab rows={comparison} />}
            {active === 'form9b' && <Form9BTab app={app} data={form9b} setData={setForm9b} save={() => run(() => staffApi.generateForm9B(app.id, form9b))} approve={() => run(() => staffApi.approveForm9B(app.id, note))} />}
            {active === 'certificate' && <CertificateWorkspaceTab app={app} data={certificateData} setData={setCertificateData} note={note} run={run} />}
            {active === 'nhis' && <NHISTab app={app} />}
            {active === 'mortgage' && <MortgageTab app={app} />}
            {active === 'communication' && <CommunicationTab app={app} reload={load} />}
            {active === 'history' && <HistoryTab app={app} />}
          </div>

          <aside className="space-y-5">
            <ActionPanel
              app={app}
              note={note}
              setNote={setNote}
              generate={() => run(() => staffApi.generateForm9B(app.id, form9b))}
              approve={() => run(() => staffApi.approveForm9B(app.id, note))}
              finalize={() => run(() => staffApi.finalizeForm9B(app.id, note))}
              query={() => run(() => staffApi.returnQuery(app.id, note))}
              certMessage={certificateMessage}
              setCertMessage={setCertificateMessage}
              generateCertificate={() => run(() => staffApi.generateDigitalCertificate(app.id, { note, certificateCollectionLocation: app.certificateCollectionLocation, certificateData: prepareCertificatePayload(certificateData) }))}
              notifyCertificate={() => run(() => staffApi.sendCertificateNotification(app.id, { message: certificateMessage, pickupLocation: app.certificateCollectionLocation }))}
            />
            <StatusPanel app={app} />
          </aside>
        </div>
      </section>
    </main>
  );
}

function ProfileBlock({ app, comparison }: any) {
  const open = comparison.filter((r: any) => r.status === 'Mismatch').length;
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl">
    <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-5">
        {app.passportDataUrl ? <img src={app.passportDataUrl} className="h-28 w-24 rounded-2xl border object-cover"/> : <div className="flex h-28 w-24 items-center justify-center rounded-2xl bg-sky-50 text-xs font-bold text-sky-700">Passport</div>}
        <div>
          <p className="text-sm font-black uppercase tracking-widest text-sky-700">{appCategory(app)}</p>
          <h2 className="text-3xl font-black">{app.fullName || 'Unnamed applicant'}</h2>
          <p className="mt-1 text-slate-600">{app.serviceNo || 'No service number'} • {app.rank || 'No rank'} • {app.lastUnit || 'No unit'}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-sm font-bold md:grid-cols-4">
        <Badge label="051 PMG" value={app.pmgStatus}/><Badge label="Form 9B" value={`${app.form9bStatus || 'Pending'}${app.form9bVersion ? ` • v${app.form9bVersion}` : ''}${app.form9bLocked ? ' • FINAL LOCKED' : ''}`}/><Badge label="081 PAG" value={app.pagStatus}/><Badge label="057 PIG" value={app.pigStatus}/>
      </div>
    </div>
    {open > 0 && <div className="mt-5 rounded-2xl bg-amber-50 p-4 font-bold text-amber-800"><AlertTriangle className="mr-2 inline h-5 w-5"/>{open} discrepancy alert(s) require PMG attention.</div>}
  </div>;
}

function OverviewTab({ app, comparison }: any) {
  const mismatches = comparison.filter((r: any) => r.status === 'Mismatch');
  return <Card title="Review Overview">
    <div className="grid gap-4 md:grid-cols-3">
      <Info label="Application Status" value={app.status}/><Info label="Category" value={appCategory(app)}/><Info label="Submitted" value={formatDate(app.submittedAt)}/>
      <Info label="Discrepancies" value={mismatches.length}/><Info label="NHIS" value={app.nhisStatus}/><Info label="Mortgage/NHF" value={app.mortgageStatus}/>
    </div>
    <div className="mt-6 rounded-2xl bg-sky-50 p-5">
      <h4 className="font-black">PMG workflow reminder</h4>
      <p className="mt-2 text-sm text-slate-700">Review applicant details, compare with Form 9B registry, edit/correct applicant record where necessary, raise query if required, then generate and approve Form 9B. Applicant will only view Form 9B after PMG approval.</p>
    </div>
  </Card>;
}

function ApplicationEditTab({ edit, setEdit, ranks, save }: any) {
  return <Card title="Applicant Record — PMG Edit Mode">
    <p className="mb-5 text-sm text-slate-600">PMG can edit applicant data from the search/review process. After saving, the system re-runs the registry comparison.</p>
    <div className="grid gap-4 md:grid-cols-2">
      <Field label="Full Name"><input className="form-input" value={edit.fullName || ''} onChange={e=>setEdit({...edit, fullName:e.target.value})}/></Field>
      <Field label="Service No"><input className="form-input" value={edit.serviceNo || ''} onChange={e=>setEdit({...edit, serviceNo:e.target.value})}/></Field>
      <Field label="Rank"><select className="form-input" value={edit.rank || ''} onChange={e=>setEdit({...edit, rank:e.target.value})}><option value="">Select rank</option>{ranks.map((r: string)=><option key={r}>{r}</option>)}</select></Field>
      <Field label="AFS / Trade"><input className="form-input" value={edit.afs || ''} onChange={e=>setEdit({...edit, afs:e.target.value})}/></Field>
      <Field label="Last Unit"><select className="form-input" value={edit.lastUnit || ''} onChange={e=>setEdit({...edit, lastUnit:e.target.value})}><option value="">Select unit</option>{NAF_UNITS.map(u=><option key={u}>{u}</option>)}</select></Field>
      <Field label="State of Origin"><select className="form-input" value={edit.stateOfOrigin || ''} onChange={e=>setEdit({...edit, stateOfOrigin:e.target.value})}><option value="">Select state</option>{NIGERIAN_STATES.map(s=><option key={s}>{s}</option>)}</select></Field>
      <Field label="Date of Birth"><input type="date" className="form-input" value={edit.dateOfBirth || ''} onChange={e=>setEdit({...edit, dateOfBirth:e.target.value})}/></Field>
      <Field label="Phone"><input className="form-input" value={edit.phone || ''} onChange={e=>setEdit({...edit, phone:e.target.value})}/></Field>
      <Field label="Email"><input type="email" className="form-input" value={edit.email || ''} onChange={e=>setEdit({...edit, email:e.target.value})}/></Field>
      <Field label="Permanent Address"><textarea className="form-input min-h-24" value={edit.permanentHomeAddress || ''} onChange={e=>setEdit({...edit, permanentHomeAddress:e.target.value})}/></Field>
      <Field label="NOK Name"><input className="form-input" value={edit.nokName || ''} onChange={e=>setEdit({...edit, nokName:e.target.value})}/></Field>
      <Field label="NOK Phone"><input className="form-input" value={edit.nokPhone || ''} onChange={e=>setEdit({...edit, nokPhone:e.target.value})}/></Field>
      <Field label="Bank Name"><input className="form-input" value={edit.bankName || ''} onChange={e=>setEdit({...edit, bankName:e.target.value})}/></Field>
      <Field label="Account Number"><input className="form-input" value={edit.accountNumber || ''} onChange={e=>setEdit({...edit, accountNumber:e.target.value})}/></Field>
    </div>
    <button onClick={save} className="staff-btn mt-6 max-w-sm"><Save className="h-5 w-5"/> Save Applicant Record</button>
  </Card>;
}

function RegistryTab({ app }: any) {
  const m = app.masterRecord || {};
  return <Card title="PMG Form 9B Registry Record">
    {m.serviceNumber ? <div className="grid gap-4 md:grid-cols-2">
      {Object.entries({ 'Full Name': m.fullName, 'Service Number': m.serviceNumber, 'Category': m.personnelCategory, 'Rank': m.rankOnRetirement || m.rank, 'Unit': m.lastUnit || m.unit, 'AFS': m.afs, 'Set/Intake': m.setIntake, 'DOB': m.dateOfBirth, 'State': m.stateOfOrigin, 'Authority': m.authorityForRetirement }).map(([k,v])=><Info key={k} label={k} value={String(v || '—')}/>) }
    </div> : <p className="rounded-2xl bg-amber-50 p-5 font-bold text-amber-800">No PMG master registry record exists for this service number. Create the Form 9B registry record from the PMG dashboard registry tab.</p>}
  </Card>;
}

function ComparisonTab({ rows }: any) {
  return <Card title="Registry vs Applicant Comparison">
    <div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr><th className="tbl">Field</th><th className="tbl">PMG Registry</th><th className="tbl">Applicant</th><th className="tbl">Status</th></tr></thead><tbody>{rows.map((r: any)=><tr key={r.field}><td className="tbl font-bold">{r.field}</td><td className="tbl">{r.registry || '—'}</td><td className="tbl">{r.applicant || '—'}</td><td className={`tbl font-black ${r.status==='Mismatch'?'text-red-700':r.status==='Missing'?'text-amber-700':'text-emerald-700'}`}>{r.status}</td></tr>)}</tbody></table></div>
  </Card>;
}

function Form9BTab({ app, data, setData, save, approve }: any) {
  const generated = isForm9BGenerated(app);
  const released = isForm9BReleased(app);
  const applicantApproved = isApplicantForm9BApproved(app);
  return <Card title="Form 9B Builder / Approval">
    <p className="text-sm text-slate-600">PMG completes official pension/debt/certification fields here before releasing Form 9B for applicant review.</p>
    <div className="mt-4 grid gap-3 md:grid-cols-3"><StatusPill label="Generated" done={generated} /><StatusPill label="Released to Applicant" done={released} /><StatusPill label="Applicant Approved" done={applicantApproved} /></div>
    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <Field label="Last Rate of Pay Per Annum"><input className="form-input" value={data.lastRateOfPayPerAnnum || data.lastRateOfPay || ''} onChange={e=>setData({...data,lastRateOfPayPerAnnum:e.target.value})}/></Field>
      <Field label="Total Qualifying Service"><input className="form-input" value={data.totalQualifyingServiceForGratuity || ''} onChange={e=>setData({...data,totalQualifyingServiceForGratuity:e.target.value})}/></Field>
      <Field label="Percentage of Last Pay"><input className="form-input" value={data.percentageOfLastPay || ''} onChange={e=>setData({...data,percentageOfLastPay:e.target.value})}/></Field>
      <Field label="Free Service Elements"><input className="form-input" value={data.freeServiceElements || ''} onChange={e=>setData({...data,freeServiceElements:e.target.value})}/></Field>
      <Field label="Housing Loan"><input className="form-input" value={data.housingLoan || ''} onChange={e=>setData({...data,housingLoan:e.target.value})}/></Field>
      <Field label="Salary Overpayment"><input className="form-input" value={data.salaryOverpayment || ''} onChange={e=>setData({...data,salaryOverpayment:e.target.value})}/></Field>
      <div className="md:col-span-2 rounded-3xl border border-sky-100 bg-sky-50 p-5"><h4 className="font-black text-sky-950">Certifying Officer is applied automatically</h4><p className="mt-2 text-sm font-semibold text-slate-600">Form 9B will use the saved Certifying Officer profile from the admin Certifying Officer tab. The date will be the current generation date.</p></div>
    </div>
    <div className="mt-6 grid gap-3 md:grid-cols-3">
      <StateButton done={generated} activeText="Save/Generate" doneText="Form 9B Generated" onClick={save} icon={<FileText className="h-5 w-5"/>} />
      <StateButton done={released} activeText="Release to Applicant" doneText="Released to Applicant" onClick={approve} icon={<ShieldCheck className="h-5 w-5"/>} activeClass="status-action" />
      <a className="staff-btn bg-slate-800" target="_blank" rel="noreferrer" href={`${API_URL}${app.form9bUrl || `/api/admin/applications/${app.id}/form9b-preview`}`}><Printer className="h-5 w-5"/> Preview/Print</a>
    </div>
  </Card>;
}

function CommunicationTab({ app, reload }: any) {
  const [message, setMessage] = useState('');
  const [actionTag, setActionTag] = useState('INFO');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentData, setAttachmentData] = useState('');
  const [busy, setBusy] = useState(false);
  async function attach(file?: File) { if (!file) return; setAttachmentName(file.name); setAttachmentData(await fileToDataUrl(file)); }
  async function send() {
    if (!message.trim() && !attachmentName) return;
    setBusy(true);
    try { await staffApi.sendCaseMessage(app.id, { message, actionTag, attachmentName, attachmentData }); setMessage(''); setActionTag('INFO'); setAttachmentName(''); setAttachmentData(''); await reload(); } finally { setBusy(false); }
  }
  async function setStatus(id: number, status: 'Open' | 'Resolved') { await staffApi.updateCaseMessageStatus(app.id, id, status); await reload(); }
  const badgeClass = (tag: string) => tag === 'URGENT' ? 'bg-red-100 text-red-800' : tag === 'ACTION REQUIRED' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800';
  return <Card title="Case Communication — Action Tracker">
    <div className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-800">Applicants cannot see this thread. Use INFO, ACTION REQUIRED, or URGENT so PMG/PAG/PIG messages are decision-driven.</div>
    <div className="mt-5 max-h-[440px] space-y-3 overflow-y-auto rounded-2xl bg-slate-50 p-4">
      {(app.caseMessages || []).length ? app.caseMessages.map((m: any) => <div key={m.id} className={`rounded-2xl border p-4 shadow-sm ${m.status === 'Resolved' ? 'border-emerald-100 bg-emerald-50' : 'border-slate-100 bg-white'}`}>
        <div className="flex flex-wrap items-center justify-between gap-2"><b className="text-sky-900">{m.senderRole} • {m.senderName}</b><span className="text-xs text-slate-500">{formatDate(m.createdAt)}</span></div>
        <div className="mt-3 flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1 text-xs font-black ${badgeClass(m.actionTag || 'INFO')}`}>{m.actionTag || 'INFO'}</span><span className={`rounded-full px-3 py-1 text-xs font-black ${m.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-800'}`}>{m.status || 'Open'}</span></div>
        <p className="mt-3 whitespace-pre-wrap text-slate-700">{m.message || '—'}</p>
        {m.attachmentData && <a href={m.attachmentData} download={m.attachmentName || 'attachment'} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-sm font-black text-sky-900"><Paperclip className="h-4 w-4"/> {m.attachmentName || 'Download attachment'}</a>}
        <div className="mt-3 flex flex-wrap items-center gap-2">{m.status !== 'Resolved' ? <button className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-black text-white" onClick={()=>setStatus(m.id, 'Resolved')}>Mark Resolved</button> : <button className="rounded-xl bg-slate-700 px-3 py-2 text-xs font-black text-white" onClick={()=>setStatus(m.id, 'Open')}>Reopen</button>}{m.resolvedAt && <span className="text-xs font-bold text-emerald-700">Resolved by {m.resolvedByRole} • {formatDate(m.resolvedAt)}</span>}</div>
      </div>) : <p className="text-center font-bold text-slate-500">No internal message yet.</p>}
    </div>
    <div className="mt-5 grid gap-3">
      <select className="form-input" value={actionTag} onChange={e=>setActionTag(e.target.value)}><option>INFO</option><option>ACTION REQUIRED</option><option>URGENT</option></select>
      <textarea className="form-input min-h-28" value={message} onChange={e=>setMessage(e.target.value)} placeholder="Type internal note for 051 PMG/081 PAG/057 PIG..." />
      <div className="flex flex-wrap gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 font-black text-slate-700"><Paperclip className="h-5 w-5"/> {attachmentName || 'Attach file'}<input type="file" className="hidden" onChange={e=>attach(e.target.files?.[0])}/></label>
        <button disabled={busy} onClick={send} className="staff-btn max-w-xs bg-sky-900"><MessageSquare className="h-5 w-5"/> Send Internal Message</button>
      </div>
    </div>
  </Card>;
}


function CertificateWorkspaceTab({ app, data, setData, note, run }: any) {
  const eligibility = app.certificateEligibility || app.operationalWorkflow?.certificateEligibility || {};
  const missing = Array.isArray(eligibility.missing) ? eligibility.missing : [];
  const update = (key: string, value: any) => setData((d: any) => ({ ...d, [key]: value }));
  const canWork = missing.length === 0;
  const completion = certificateCompletion(data);
  async function previewDraft() {
    const token = localStorage.getItem('nafStaffToken') || '';
    const res = await fetch(`${API_URL}/api/admin/applications/${app.id}/digital-certificate-draft-preview`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ note, certificateCollectionLocation: app.certificateCollectionLocation, certificateData: prepareCertificatePayload(data) }) });
    const html = await res.text();
    if (!res.ok) throw new Error(html || 'Unable to preview certificate');
    const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    window.open(url, '_blank'); setTimeout(() => URL.revokeObjectURL(url), 120000);
  }
  return <div className="space-y-6">
    <Card title="Digital Service Certificate — 051 PMG Workspace"><div className="grid gap-4 md:grid-cols-3"><Info label="Workflow Gate" value={canWork ? 'Eligible for PMG certificate processing' : 'Locked until PMG prerequisites complete'} /><Info label="Form 9B" value={app.form9bLocked ? 'Final locked' : 'Not final locked'} /><Info label="Departmental Model" value="PMG certificate is independent of PAG/PIG" /></div>{!canWork && <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-800"><AlertTriangle className="mr-2 inline h-5 w-5"/> Certificate workspace is locked. Complete: {missing.join(', ') || 'pending PMG workflow items'}.</div>}<div className="mt-5 rounded-2xl bg-sky-50 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-widest text-sky-700">Section completion</p><h4 className="text-xl font-black text-slate-950">{completion.done} of {completion.total} key sections completed</h4></div><div className="h-3 w-52 overflow-hidden rounded-full bg-white"><div className="h-full bg-sky-800" style={{ width: `${completion.percent}%` }} /></div></div></div></Card>
    <CertificateSection title="Page 1 — Biodata" note="Mostly auto-filled from the applicant record. PMG may fill control fields where necessary."><div className="grid gap-4 md:grid-cols-3"><TextInput label="Control Number" value={data.controlNumber} onChange={(v:any)=>update('controlNumber',v)} placeholder="Auto-generated if left blank"/><TextInput label="Date of Entry" value={data.dateOfEntry} onChange={(v:any)=>update('dateOfEntry',v)} type="date"/><TextInput label="Date of Commission" value={data.dateOfCommission} onChange={(v:any)=>update('dateOfCommission',v)} type="date"/></div></CertificateSection>
    <CertificateSection title="Page 2 — Postings and Appointments" note="Enter each appointment/posting on a new line. The booklet renders them as a., b., c. automatically."><LongText label="Appointments / Postings" value={data.postingsAppointments} onChange={(v:any)=>update('postingsAppointments',v)} placeholder="Operations Officer at 651 BSG, Ikeja\nAdministrative Officer at HQ NAF" /></CertificateSection>
    <CertificateSection title="Page 3 — Service With The Colours" note="Use one transfer per line: Unit | From | To | Years | Days"><LongText label="Transfers / Units Served" value={data.transfersText} onChange={(v:any)=>update('transfersText',v)} placeholder="NAF Base Kaduna | 2010-01-01 | 2014-12-31 | 4 | 1460" /></CertificateSection>
    <CertificateSection title="Page 4 — Military Qualifications and Campaigns/Medals" note="Courses and medals are itemized automatically."><div className="grid gap-4 md:grid-cols-2"><TextInput label="Specialty on Entry / AFS / Trade" value={data.specialtyOnEntry} onChange={(v:any)=>update('specialtyOnEntry',v)} /><LongText label="Courses Attended" value={data.coursesAttended} onChange={(v:any)=>update('coursesAttended',v)} /><LongText label="Campaigns / Medals" value={data.campaignsMedals} onChange={(v:any)=>update('campaignsMedals',v)} /></div></CertificateSection>
    <CertificateSection title="Page 5 — Academic Qualifications and Professional Memberships" note="The certifying officer signature/date block is applied automatically from the central Certifying Officer profile."><div className="grid gap-4 md:grid-cols-2"><LongText label="Academic Qualifications" value={data.academicQualifications} onChange={(v:any)=>update('academicQualifications',v)} /><LongText label="Professional Memberships" value={data.professionalMemberships} onChange={(v:any)=>update('professionalMemberships',v)} /><div className="md:col-span-2 rounded-2xl bg-emerald-50 p-4 text-sm font-bold text-emerald-900">Certifying officer name, rank, signature, appointment and document date will be applied from the saved Certifying Officer tab at generation time.</div></div></CertificateSection>
    <CertificateSection title="Page 6 — Description of Exit" note="Exit details should match Form 9B and authority documents."><div className="grid gap-4 md:grid-cols-3"><TextInput label="Date of Exit" value={data.dateOfExit} onChange={(v:any)=>update('dateOfExit',v)} type="date"/><TextInput label="Type of Exit" value={data.typeOfExit} onChange={(v:any)=>update('typeOfExit',v)} /><TextInput label="Authority of Exit" value={data.authorityOfExit} onChange={(v:any)=>update('authorityOfExit',v)} /><TextInput label="Last Unit" value={data.lastUnit} onChange={(v:any)=>update('lastUnit',v)} /><TextInput label="Years With Colours" value={data.yearsWithColours} onChange={(v:any)=>update('yearsWithColours',v)} /><TextInput label="Age on Exit" value={data.ageOnExit} onChange={(v:any)=>update('ageOnExit',v)} /></div></CertificateSection>
    <CertificateSection title="Page 7 — Officer Authenticating Certificate" note="Final authentication is applied automatically from the central Certifying Officer profile."><div className="rounded-2xl bg-emerald-50 p-4 text-sm font-bold text-emerald-900">No repeated officer details are required here. Update the Certifying Officer tab only when the officer changes or is posted out.</div></CertificateSection>
    <Card title="PMG Preview and Release Controls"><div className="grid gap-3 md:grid-cols-3"><button disabled={!canWork} onClick={() => run(previewDraft)} className="staff-btn bg-slate-800 disabled:opacity-50"><Printer className="h-5 w-5"/> Preview Booklet Before Release</button><button disabled={!canWork} onClick={() => run(() => staffApi.generateDigitalCertificate(app.id, { note, certificateCollectionLocation: app.certificateCollectionLocation, certificateData: prepareCertificatePayload(data) }))} className="staff-btn bg-sky-800 disabled:opacity-50"><FileText className="h-5 w-5"/> Generate for Applicant Review</button><a className="staff-btn bg-emerald-700" target="_blank" rel="noreferrer" href={staffApi.digitalCertificatePreviewUrl(app.id)}><ShieldCheck className="h-5 w-5"/> Open Generated Certificate</a></div><p className="mt-4 text-sm font-bold text-slate-600">Correct PMG order: Form 9B final lock → 051 PMG certificate preparation → PMG preview → applicant review → final collection instruction. PAG and PIG run independent departmental workflows and do not block PMG certificate generation.</p></Card>
  </div>;
}
function CertificateSection({ title, note, children }: any) { return <section className="rounded-[2rem] bg-white p-6 shadow-xl"><div className="mb-4 border-b border-sky-100 pb-3"><h3 className="text-xl font-black text-slate-950">{title}</h3>{note && <p className="mt-1 text-sm font-bold text-slate-500">{note}</p>}</div>{children}</section>; }
function TextInput({ label, value, onChange, type='text', placeholder='' }: any) { return <label className="block"><span className="mb-2 block text-sm font-black text-slate-700">{label}</span><input type={type} value={value || ''} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="form-input" /></label>; }
function LongText({ label, value, onChange, placeholder='' }: any) { return <label className="block"><span className="mb-2 block text-sm font-black text-slate-700">{label}</span><textarea value={value || ''} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="form-input min-h-36" /></label>; }

function NHISTab({ app }: any) { return <Card title="NHIS / AFSHIP Form"><p className="text-slate-600">View printable NHIS form with applicant, spouse and children passports.</p><a className="staff-btn mt-5 max-w-sm" target="_blank" rel="noreferrer" href={`${API_URL}/api/admin/applications/${app.id}/nhis-preview`}><Printer className="h-5 w-5"/> Print NHIS Form</a><div className="mt-5 grid gap-4 md:grid-cols-2"><Info label="NHIS Status" value={app.nhisStatus}/><Info label="DHML Officer" value={app.dhmlOfficerName}/><Info label="DHML Date" value={app.dhmlCompletionDate}/></div></Card>; }
function MortgageTab({ app }: any) { return <Card title="Mortgage / NHF Package"><p className="text-slate-600">Mortgage/NHF is now handled as a hand-filled package. Applicant downloads the form, completes it manually, and uploads the scanned package for independent 081 PAG review.</p><div className="mt-5 grid gap-4 md:grid-cols-2"><Info label="Mortgage Status" value={app.mortgageStatus}/><Info label="PAG Query" value={app.mortgageQuery}/></div></Card>; }
function Form9BHistory({ app }: any) {
  return <Card title="Form 9B Control History">
    <div className="grid gap-3 md:grid-cols-3">
      <Info label="Current Version" value={app.form9bVersion ? `v${app.form9bVersion}` : 'No version yet'} />
      <Info label="Lock Status" value={app.form9bLocked ? 'FINAL LOCKED' : 'Editable'} />
      <Info label="Recall Reason" value={app.form9bRecallReason || '—'} />
    </div>
    <div className="mt-5 space-y-3">
      {(app.form9bVersions || []).length ? app.form9bVersions.map((v: any) => <div key={v.id} className="rounded-2xl bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><b>Version {v.versionNumber} • {v.status}</b><span className="text-xs text-slate-500">{formatDate(v.createdAt)}</span></div>
        <p className="mt-1 text-sm text-slate-600">{v.changeNote || 'No note'} — {v.createdByRole} / {v.createdByName}</p>
      </div>) : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No Form 9B version history yet. Generate Form 9B to create v1.</p>}
    </div>
  </Card>;
}

function HistoryTab({ app }: any) { return <div className="space-y-6"><Form9BHistory app={app}/><Card title="Decision History"><div className="space-y-3 text-sm"><History text="Application submitted" value={formatDate(app.submittedAt)}/><History text={`PMG status: ${app.pmgStatus || 'Pending'}`} value={formatDate(app.updatedAt)}/><History text={`Form 9B status: ${app.form9bStatus || 'Pending'}`} value="Current"/><History text={`PAG status: ${app.pagStatus || 'Not Sent'}`} value="Current"/><History text={`PIG status: ${app.pigStatus || 'Not Sent'}`} value="Current"/></div></Card></div>; }

function ActionPanel({ app, note, setNote, generate, approve, finalize, query, certMessage, setCertMessage, generateCertificate, notifyCertificate }: any) {
  const generated = isForm9BGenerated(app);
  const released = isForm9BReleased(app);
  return <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-xl font-black">051 PMG Actions</h3><textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Review note or query message" className="form-input mt-4 min-h-28"/><div className="mt-4 space-y-3">
    <StateButton done={generated} activeText="Generate Form 9B" doneText="Form 9B Generated" onClick={generate} icon={<FileText className="h-5 w-5"/>} />
    <StateButton done={released} activeText="Release Form 9B" doneText="Form 9B Released" onClick={approve} icon={<CheckCircle2 className="h-5 w-5"/>} activeClass="status-action" />
    <button disabled={app.form9bLocked} className="staff-btn bg-emerald-700 disabled:opacity-50" onClick={finalize}><ShieldCheck className="h-5 w-5"/> {app.form9bLocked ? 'Form 9B Final Locked' : 'Final Lock Form 9B'}</button>
    <button className="staff-btn bg-amber-600" onClick={query}><AlertTriangle className="h-5 w-5"/> Return Query</button>
    <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm font-bold text-emerald-900"><p className="text-xs font-black uppercase tracking-wide text-emerald-700">Independent department routing</p><p className="mt-1">081 PAG and 057 PIG automatically receive this case after applicant submission. PMG does not manually send to them.</p><div className="mt-3 grid gap-2 text-xs"><span>081 PAG: <b>{app.pagStatus || 'Pending'}</b></span><span>057 PIG: <b>{app.pigStatus || 'Pending'}</b></span></div></div>
    <div className="rounded-2xl border border-sky-100 bg-sky-50 p-4"><p className="text-xs font-black uppercase tracking-wide text-sky-700">Digital certificate workflow</p><p className="mt-1 text-xs text-slate-600">Pickup location: <b>{app.certificateCollectionLocation || 'Not selected'}</b></p><div className="mt-3 rounded-xl bg-white p-3 text-xs font-bold text-slate-700">Certificate: {app.digitalCertificate?.certificateNumber || 'Not generated'}<br/>Status: {app.digitalCertificate?.status || 'Pending generation'}<br/><span className="text-emerald-800">PMG certificate depends on PMG/Form 9B only.</span></div><button className="staff-btn mt-3 bg-sky-800" onClick={generateCertificate}><FileText className="h-5 w-5"/> Generate Digital Certificate</button><textarea className="form-input mt-3 min-h-24" value={certMessage} onChange={(e)=>setCertMessage(e.target.value)} placeholder={`Dear ${app.fullName || 'Applicant'}, your retirement certificate is now available for collection at ${app.certificateCollectionLocation || 'your selected collection point'}.`} /><button className="staff-btn mt-3 bg-indigo-700" onClick={notifyCertificate}><Mail className="h-5 w-5"/> Send Collection Instruction</button></div>
  </div></div>;
}
function StatusPanel({ app }: any) { return <div className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-xl font-black">Case Status</h3><div className="mt-4 space-y-3"><Badge label="Application" value={app.status}/><Badge label="051 PMG" value={app.pmgStatus}/><Badge label="Form 9B" value={`${app.form9bStatus || 'Pending'}${app.form9bVersion ? ` • v${app.form9bVersion}` : ''}${app.form9bLocked ? ' • FINAL LOCKED' : ''}`}/><Badge label="081 PAG" value={app.pagStatus}/><Badge label="057 PIG" value={app.pigStatus}/><Badge label="NHIS" value={app.nhisStatus}/><Badge label="Mortgage" value={app.mortgageStatus}/></div></div>; }

function isSent(status: any) { return !!status && !['Not Sent', 'Pending', ''].includes(String(status)); }
function isForm9BGenerated(app: any) { return !!(app?.form9bUrl || ['Draft','Generated','Released to Applicant','Applicant Approved','Applicant Query','Final Approved'].includes(String(app?.form9bStatus || ''))); }
function isForm9BReleased(app: any) { return ['Released to Applicant','Applicant Approved','Applicant Query','Final Approved'].includes(String(app?.form9bStatus || '')); }
function isApplicantForm9BApproved(app: any) { return ['Applicant Approved','Final Approved'].includes(String(app?.form9bStatus || '')) || String(app?.applicantForm9bStatus || '').includes('Approved'); }
function statusLabel(area: string, status: any) { const st = String(status || 'Pending'); if (st === 'Pending') return area + ' Pending'; if (st === 'Cleared') return area + ' Cleared'; if (st === 'Query') return area + ' Queried'; return st; }
function StateButton({ done, activeText, doneText, onClick, icon, activeClass = 'status-action' }: any) {
  return <button disabled={done} onClick={onClick} className={`status-btn ${done ? 'status-done' : activeClass}`}>
    {done ? <CheckCircle2 className="h-5 w-5"/> : icon} <span>{done ? `${doneText} ✔` : activeText}</span>
  </button>;
}
function StatusPill({ label, done }: any) { return <div className={`rounded-2xl px-4 py-3 text-sm font-black ${done ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{done ? '✔ ' : '○ '}{label}</div>; }

function Card({ title, children }: any) { return <section className="rounded-[2rem] bg-white p-6 shadow-xl"><h3 className="text-2xl font-black">{title}</h3><div className="mt-4">{children}</div></section>; }
function Field({ label, children }: any) { return <label className="block"><span className="mb-2 block font-black">{label}</span>{children}</label>; }
function Info({ label, value }: any) { return <div className="dashboard-panel rounded-2xl bg-sky-50 p-4"><p className="text-xs font-black uppercase tracking-wide text-sky-700">{label}</p><p className="dashboard-value mt-1 font-bold leading-snug text-slate-800">{String(value || '—')}</p></div>; }
function Badge({ label, value }: any) { return <div className="dashboard-panel rounded-2xl bg-sky-50 px-3 py-2"><p className="text-[10px] font-black uppercase tracking-wide text-sky-700">{label}</p><p className="dashboard-value mt-1 font-bold leading-snug text-slate-800">{String(value || '—')}</p></div>; }
function History({ text, value }: any) { return <div className="flex items-center justify-between rounded-2xl bg-sky-50 p-4"><span className="font-bold">{text}</span><span className="text-slate-500">{value}</span></div>; }
function formatDate(v: any) { if(!v) return '—'; try { return new Date(v).toLocaleString(); } catch { return String(v); } }
function appCategory(a: AppRecord): 'Officer'|'Airman/Airwoman'|'Unspecified' { const v = String(a?.category || a?.applicant?.personnelType || a?.personnelType || '').toLowerCase(); if(v.includes('officer') && !v.includes('air')) return 'Officer'; if(v.includes('airman') || v.includes('airwoman') || v.includes('airmen')) return 'Airman/Airwoman'; return 'Unspecified'; }
function pickEditableApplication(a: any) { const keys = ['fullName','serviceNo','rank','afs','lastUnit','dateOfBirth','stateOfOrigin','height','bloodGroup','distinguishingMarks','phone','email','permanentHomeAddress','nokName','nokRelationship','nokPhone','nokAddress','nokEmail','altNokName','altNokRelationship','altNokPhone','altNokAddress','altNokEmail','bankName','accountNumber']; const out: any = {}; keys.forEach(k => out[k] = a?.[k] || ''); return out; }
function comparisonRows(app: AppRecord, edit?: AppRecord) { const m = app.masterRecord || {}; const source = edit && Object.keys(edit).length ? { ...app, ...edit } : app; const rows = [['Full Name', m.fullName, source.fullName], ['Service Number', m.serviceNumber, source.serviceNo], ['Category', m.personnelCategory || app.category, appCategory(source)], ['Rank', m.rankOnRetirement || m.rank, source.rank], ['Unit', m.lastUnit || m.unit, source.lastUnit], ['AFS/Trade', m.afs, source.afs], ['Set/Intake', m.setIntake, source.setIntake], ['Date of Birth', m.dateOfBirth, source.dateOfBirth], ['State', m.stateOfOrigin, source.stateOfOrigin], ['Blood Group', m.bloodGroup, source.bloodGroup], ['Phone', m.telNo || m.phone, source.phone], ['Email', m.email, source.email], ['NOK', m.nextOfKin || m.nokName, source.nokName], ['Bank Account', m.accountNumber || m.bankAddressAccountNo, source.accountNumber]]; return rows.map(([field, registry, applicant]) => ({ field, registry, applicant, status: !registry || !applicant ? 'Missing' : String(registry).trim().toLowerCase() === String(applicant).trim().toLowerCase() ? 'Match' : 'Mismatch' })); }


function defaultCertificateData(app: any = {}) { const payload = app?.digitalCertificate?.payload?.certificateData || app?.certificateData || {}; return { controlNumber: payload.controlNumber || app?.digitalCertificate?.certificateNumber || '', dateOfEntry: payload.dateOfEntry || app?.dateOfEntry || app?.dateOfEnlistmentReenlistment || '', dateOfCommission: payload.dateOfCommission || app?.dateOfCommission || '', dateOfExit: payload.dateOfExit || app?.dateOfExit || app?.dateOfRetirement || '', specialtyOnEntry: payload.specialtyOnEntry || payload.afs || app?.afs || '', postingsAppointments: payload.postingsAppointments || payload.appointments || '', transfersText: transfersToText(payload.transfers || payload.serviceWithColours || []), coursesAttended: payload.coursesAttended || payload.courses || '', campaignsMedals: payload.campaignsMedals || payload.medals || '', academicQualifications: payload.academicQualifications || '', professionalMemberships: payload.professionalMemberships || '', pmgCommanderRank: payload.pmgCommanderRank || '', pmgCommanderSignature: payload.pmgCommanderSignature || '', pmgCommanderDate: payload.pmgCommanderDate || '', typeOfExit: payload.typeOfExit || app?.reasonAndTypeOfRetirement || '', authorityOfExit: payload.authorityOfExit || app?.authorityForRetirement || '', lastUnit: payload.lastUnit || app?.lastUnit || app?.unit || '', yearsWithColours: payload.yearsWithColours || app?.totalLengthOfService || '', ageOnExit: payload.ageOnExit || '', authOfficerRank: payload.authOfficerRank || '', authOfficerName: payload.authOfficerName || '', authOfficerUnit: payload.authOfficerUnit || '051 PMG', authOfficerAppointment: payload.authOfficerAppointment || '', authOfficerSignature: payload.authOfficerSignature || '', authOfficerDate: payload.authOfficerDate || '' }; }
function prepareCertificatePayload(data: any = {}) { return { ...data, transfers: parseTransfers(data.transfersText || '') }; }
function parseTransfers(text: string) { return String(text || '').split('\n').map(line => line.trim()).filter(Boolean).map(line => { const [unit='', from='', to='', years='', days=''] = line.split('|').map(x => x.trim()); return { unit, from, to, years, days }; }); }
function transfersToText(items: any) { if (typeof items === 'string') return items; if (!Array.isArray(items)) return ''; return items.map((t:any) => typeof t === 'string' ? t : [t.unit, t.from, t.to, t.years, t.days].filter((x:any)=>x !== undefined && x !== null).join(' | ')).join('\n'); }
function certificateCompletion(data: any = {}) { const keys = ['dateOfEntry','dateOfExit','specialtyOnEntry','postingsAppointments','transfersText','coursesAttended','academicQualifications','typeOfExit','authorityOfExit','authOfficerName','authOfficerRank']; const done = keys.filter(k => String(data?.[k] || '').trim()).length; return { done, total: keys.length, percent: Math.round((done / keys.length) * 100) }; }

function fileToDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); }); }
