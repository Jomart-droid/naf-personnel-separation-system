import { useEffect, useState } from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2, FileText, Landmark, MessageSquare, Paperclip, Printer, UploadCloud, PauseCircle, Calculator } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { staffApi, API_URL } from '../api';
import Toast from '../components/Toast';



type AppRecord = Record<string, any>;

export default function PagCaseReviewPage() {
  const { id } = useParams();
  const caseId = Number(id);
  const [app, setApp] = useState<AppRecord | null>(null);
  const [tab, setTab] = useState<'overview'|'financial'|'mortgage'|'documents'|'communication'|'history'>('overview');
  const [note, setNote] = useState('');
  const [financial, setFinancial] = useState<any>({ salaryStatus: 'Not Reviewed', loanStatus: 'Not Reviewed', allowanceStatus: 'Not Reviewed', deductionStatus: 'Not Reviewed', netPosition: '', liabilityAmount: '', reasonCategory: '', holdReason: '' });
  const [memoName, setMemoName] = useState('');
  const [memoData, setMemoData] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function load() {
    try {
      setError('');
      const r = await staffApi.applicationDetail(caseId);
      setApp(r.application);
      setNote(r.application?.pagFinancialRemarks || r.application?.pagQuery || '');
      setMemoName(r.application?.pagClearanceMemoName || '');
      setMemoData(r.application?.pagClearanceMemoData || '');
      setFinancial({
        salaryStatus: r.application?.pagSalaryStatus || 'Not Reviewed',
        loanStatus: r.application?.pagLoanStatus || 'Not Reviewed',
        allowanceStatus: r.application?.pagAllowanceStatus || 'Not Reviewed',
        deductionStatus: r.application?.pagDeductionStatus || 'Not Reviewed',
        netPosition: r.application?.pagNetPosition || '',
        liabilityAmount: r.application?.pagLiabilityAmount || '',
        reasonCategory: r.application?.pagDecisionReason || '',
        holdReason: r.application?.pagHoldReason || '',
      });
    } catch (e: any) {
      setError(e.message || 'Unable to load PAG case');
    }
  }

  useEffect(() => { load(); }, [caseId]);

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

  async function attachMemo(file?: File) {
    if (!file) return;
    setMemoName(file.name);
    setMemoData(await fileToDataUrl(file));
  }

  if (!app) return <main className="min-h-screen bg-sky-50 p-8"><Toast message={error} type="error" onClose={()=>setError('')} />Loading PAG case...</main>;

  const pagCleared = app.pagStatus === 'Cleared';
  const pagQueried = app.pagStatus === 'Query';
  const pagOnHold = app.pagStatus === 'On Hold';
  const mortgageCleared = app.mortgageStatus === 'Cleared';
  const mortgageQueried = app.mortgageStatus === 'Query';
  const mortgageDoc = (app.documents || []).find((d: any) => String(d.documentType || '').toLowerCase().includes('completed mortgage') || String(d.documentType || '').toLowerCase().includes('mortgage/nhf form'));

  return <main className="min-h-screen bg-sky-50 text-slate-900">
    <Toast message={notice} type="success" onClose={() => setNotice('')} />
    <Toast message={error} type="error" onClose={() => setError('')} />
    <section className="mx-auto max-w-7xl p-5 lg:p-8">
      <Link to="/admin/pag/financial" className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-3 font-black text-sky-900 shadow"><ArrowLeft className="h-4 w-4"/> Back to PAG Dashboard</Link>

      <header className="mt-5 rounded-[2rem] bg-gradient-to-r from-sky-950 via-sky-900 to-blue-950 p-6 text-white shadow-xl">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5">
            {app.passportDataUrl ? <img src={app.passportDataUrl} className="h-28 w-24 rounded-2xl border border-white/30 object-cover"/> : <div className="flex h-28 w-24 items-center justify-center rounded-2xl bg-white/10 text-xs font-bold">No Passport</div>}
            <div>
              <p className="text-xs font-black uppercase tracking-widest text-sky-200">PAG Financial Review File</p>
              <h1 className="mt-1 text-3xl font-black">{app.fullName || 'Unnamed Applicant'}</h1>
              <p className="mt-2 text-sky-100">{app.serviceNo || 'No service number'} • {app.category || 'Category'} • {app.rank || 'Rank'} • {app.lastUnit || 'Unit'}</p>
            </div>
          </div>
          <div className="grid gap-2 text-sm font-black sm:grid-cols-2 lg:min-w-[460px]">
            <Status label="PAG Status" value={app.pagStatus || 'Pending'} />
            <Status label="Mortgage/NHF" value={app.mortgageStatus || 'Pending'} />
            <Status label="Form 9B" value={app.form9bStatus || 'Pending'} />
            <Status label="Memo" value={app.pagClearanceMemoName ? 'Uploaded' : 'Not Uploaded'} />
            <Status label="PAG Authority" value={app.pagAuthorityStatus || 'Not Prepared'} />
          </div>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap gap-2">
        {(['overview','financial','mortgage','documents','communication','history'] as const).map((x) => <button key={x} onClick={()=>setTab(x)} className={`rounded-2xl px-5 py-3 font-black capitalize ${tab===x?'bg-sky-900 text-white':'bg-white text-sky-900 shadow'}`}>{x}</button>)}
      </div>

      {tab === 'overview' && <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Panel title="Applicant Summary" icon={<FileText/>}>
          <Info label="Name" value={app.fullName}/><Info label="Service Number" value={app.serviceNo}/><Info label="Category" value={app.category}/><Info label="Rank" value={app.rank}/><Info label="Unit" value={app.lastUnit}/><Info label="AFS/Trade" value={app.afs}/>
        </Panel>
        <Panel title="Bank Details" icon={<Landmark/>}>
          <Info label="Bank Name" value={app.bankName || app.nameOfBank}/><Info label="Account Number" value={app.accountNumber || app.accountNo}/><Info label="BVN" value={app.bvn}/><Info label="Sort Code" value={app.bankSortCode}/>
        </Panel>
        <Panel title="PAG Authority Control" icon={<Calculator/>}>
          <Info label="Authority Status" value={app.pagAuthorityStatus || 'Not Prepared'}/><Info label="Prepared By" value={app.pagPreparedBy}/><Info label="Prepared At" value={app.pagPreparedAt}/><Info label="Final Approved By" value={app.pagFinalApprovedBy}/>
        </Panel>
        <Panel title="PAG Actions" icon={<CheckCircle2/>}>
          <ActionArea app={app} note={note} financial={financial} memoName={memoName} memoData={memoData} attachMemo={attachMemo} run={run} pagCleared={pagCleared} pagQueried={pagQueried} pagOnHold={pagOnHold} />
        </Panel>
      </div>}

      {tab === 'financial' && <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl">
        <h2 className="text-2xl font-black">Financial Records & Clearance</h2>
        <p className="mt-2 text-slate-600">Enter remarks on outstanding loans, overpayment, deductions, liabilities, or clearance position.</p>
        <textarea value={note} onChange={(e)=>setNote(e.target.value)} className="form-input mt-5 min-h-40" placeholder="Example: No outstanding salary overpayment. No welfare loan. Cleared for final processing." />
        <div className="mt-5 grid gap-4 md:grid-cols-2"><Info label="PAG Reviewer" value={app.pagReviewerName}/><Info label="Reviewer Rank" value={app.pagReviewerRank}/></div>
        {app.pagFinancialDocumentData && <a href={app.pagFinancialDocumentData} download={app.pagFinancialDocumentName || 'pag-financial-evidence'} className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-emerald-700 px-4 py-3 font-black text-white"><FileText className="h-5 w-5"/> Download Financial Evidence</a>}
        <div className="mt-5 grid gap-3 md:grid-cols-3"><ActionArea app={app} note={note} financial={financial} memoName={memoName} memoData={memoData} attachMemo={attachMemo} run={run} pagCleared={pagCleared} pagQueried={pagQueried} pagOnHold={pagOnHold} compact /></div>
      </div>}

      {tab === 'mortgage' && <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"><div><h2 className="text-2xl font-black">Federal Mortgage / NHF Package</h2><p className="mt-2 text-slate-600">PAG reviews the applicant's uploaded, hand-filled Mortgage/NHF package. Use the blank bundle only when the applicant needs a fresh copy.</p></div><a href={`${API_URL}/api/mortgage-form-template/preview`} target="_blank" className="staff-btn bg-sky-900"><Printer className="h-5 w-5"/> Blank Mortgage Form</a></div>
        <div className="mt-6 rounded-3xl border border-emerald-100 bg-emerald-50 p-5"><p className="text-xs font-black uppercase tracking-widest text-emerald-700">Applicant Uploaded Completed Form</p><h3 className="mt-1 text-xl font-black text-slate-900">{mortgageDoc?.fileName || 'No completed mortgage/NHF package uploaded yet'}</h3><p className="mt-2 text-sm font-semibold text-emerald-800">This preview opens the exact file attached by the applicant, not a regenerated blank form.</p><div className="mt-4 flex flex-wrap gap-3">{mortgageDoc ? <><button type="button" onClick={()=>staffApi.viewUpload(mortgageDoc.id)} className="staff-btn bg-emerald-700"><FileText className="h-5 w-5"/> Preview Uploaded Form</button><button type="button" onClick={()=>staffApi.downloadUpload(mortgageDoc.id, mortgageDoc.fileName || 'Completed_Mortgage_NHF_Form')} className="staff-btn bg-slate-800"><FileText className="h-5 w-5"/> Download Uploaded Form</button></> : <span className="rounded-2xl bg-white px-4 py-3 font-bold text-slate-500">Awaiting applicant upload</span>}</div></div>
        <div className="mt-6 grid gap-4 md:grid-cols-2"><Info label="Mortgage Applicable" value={app.mortgageApplicable}/><Info label="Mortgage Status" value={app.mortgageStatus}/><Info label="Uploaded File" value={mortgageDoc?.fileName}/><Info label="Upload Status" value={mortgageDoc?.status}/></div>
        <textarea value={note} onChange={(e)=>setNote(e.target.value)} className="form-input mt-5 min-h-28" placeholder="Mortgage/NHF remarks or query" />
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <StateButton done={mortgageCleared} activeText="Clear Mortgage/NHF" doneText="Mortgage/NHF Cleared ✔" onClick={()=>run(()=>staffApi.mortgageDecision(app.id,'Cleared',note))}/>
          <StateButton done={mortgageQueried} activeText="Raise Mortgage Query" doneText="Mortgage Query Raised ⚠" onClick={()=>run(()=>staffApi.mortgageDecision(app.id,'Query',note))} warning />
        </div>
      </div>}

      {tab === 'documents' && <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl"><h2 className="text-2xl font-black">PAG Documents</h2><div className="mt-5 grid gap-4 md:grid-cols-2"><a href={`${API_URL}/api/mortgage-form-template/preview`} target="_blank" className="staff-btn bg-sky-900"><Printer className="h-5 w-5"/> Blank Mortgage Form</a>{mortgageDoc ? <button type="button" onClick={()=>staffApi.viewUpload(mortgageDoc.id)} className="staff-btn bg-emerald-700"><FileText className="h-5 w-5"/> Preview Uploaded Mortgage Form</button> : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No completed mortgage/NHF form uploaded by applicant.</p>}{memoData ? <a href={memoData} download={memoName || 'pag-memo'} className="staff-btn bg-emerald-700"><FileText className="h-5 w-5"/> Download PAG Memo</a> : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No PAG memo uploaded yet.</p>}{app.pagFinancialDocumentData ? <a href={app.pagFinancialDocumentData} download={app.pagFinancialDocumentName || 'pag-financial-evidence'} className="staff-btn bg-teal-700"><FileText className="h-5 w-5"/> Download Financial Evidence</a> : <p className="rounded-2xl bg-slate-50 p-4 text-slate-500">No financial evidence uploaded yet.</p>}</div></div>}

      {tab === 'communication' && <CommunicationPanel app={app} reload={load} />}

      {tab === 'history' && <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl"><h2 className="text-2xl font-black">PAG History</h2><div className="mt-5 space-y-3"><History label="Available to PAG" value={app.pagStatus !== 'Not Sent' ? 'Yes' : 'No'} /><History label="PAG Decision" value={app.pagStatus} /><History label="PAG Reviewed At" value={app.pagReviewedAt} /><History label="Financial Remarks" value={app.pagFinancialRemarks} /><History label="Authority Status" value={app.pagAuthorityStatus} /><History label="Prepared By" value={app.pagPreparedBy} /><History label="Final Approved By" value={app.pagFinalApprovedBy} /><History label="Mortgage Status" value={app.mortgageStatus} /></div></div>}
    </section>
  </main>;
}


function CommunicationPanel({ app, reload }: any) {
  const [message, setMessage] = useState('');
  const [actionTag, setActionTag] = useState('INFO');
  const [attachmentName, setAttachmentName] = useState('');
  const [attachmentData, setAttachmentData] = useState('');
  const [busy, setBusy] = useState(false);
  async function attach(file?: File) { if (!file) return; setAttachmentName(file.name); setAttachmentData(await fileToDataUrl(file)); }
  async function send() { if (!message.trim() && !attachmentName) return; setBusy(true); try { await staffApi.sendCaseMessage(app.id, { message, actionTag, attachmentName, attachmentData }); setMessage(''); setActionTag('INFO'); setAttachmentName(''); setAttachmentData(''); await reload(); } finally { setBusy(false); } }
  async function setStatus(id: number, status: 'Open' | 'Resolved') { await staffApi.updateCaseMessageStatus(app.id, id, status); await reload(); }
  const badgeClass = (tag: string) => tag === 'URGENT' ? 'bg-red-100 text-red-800' : tag === 'ACTION REQUIRED' ? 'bg-amber-100 text-amber-800' : 'bg-sky-100 text-sky-800';
  return <div className="mt-6 rounded-[2rem] bg-white p-6 shadow-xl"><h2 className="text-2xl font-black">Case Communication — Action Tracker</h2><p className="mt-2 font-bold text-amber-700">Internal staff thread only. Applicants cannot see this.</p><div className="mt-5 max-h-[440px] space-y-3 overflow-y-auto rounded-2xl bg-slate-50 p-4">{(app.caseMessages || []).length ? app.caseMessages.map((m: any) => <div key={m.id} className={`rounded-2xl border p-4 shadow-sm ${m.status === 'Resolved' ? 'border-emerald-100 bg-emerald-50' : 'border-slate-100 bg-white'}`}><div className="flex flex-wrap justify-between gap-2"><b className="text-sky-900">{m.senderRole} • {m.senderName}</b><span className="text-xs text-slate-500">{m.createdAt ? new Date(m.createdAt).toLocaleString() : ''}</span></div><div className="mt-3 flex flex-wrap gap-2"><span className={`rounded-full px-3 py-1 text-xs font-black ${badgeClass(m.actionTag || 'INFO')}`}>{m.actionTag || 'INFO'}</span><span className={`rounded-full px-3 py-1 text-xs font-black ${m.status === 'Resolved' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-800'}`}>{m.status || 'Open'}</span></div><p className="mt-3 whitespace-pre-wrap">{m.message || '—'}</p>{m.attachmentData && <a href={m.attachmentData} download={m.attachmentName || 'attachment'} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-sky-50 px-3 py-2 text-sm font-black text-sky-900"><Paperclip className="h-4 w-4"/> {m.attachmentName || 'Attachment'}</a>}<div className="mt-3">{m.status !== 'Resolved' ? <button className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-black text-white" onClick={()=>setStatus(m.id, 'Resolved')}>Mark Resolved</button> : <button className="rounded-xl bg-slate-700 px-3 py-2 text-xs font-black text-white" onClick={()=>setStatus(m.id, 'Open')}>Reopen</button>}</div></div>) : <p className="text-center font-bold text-slate-500">No internal message yet.</p>}</div><select className="form-input mt-5" value={actionTag} onChange={e=>setActionTag(e.target.value)}><option>INFO</option><option>ACTION REQUIRED</option><option>URGENT</option></select><textarea value={message} onChange={e=>setMessage(e.target.value)} className="form-input mt-3 min-h-28" placeholder="Message relevant office about this PAG case..."/><div className="mt-3 flex flex-wrap gap-3"><label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 font-black text-slate-700"><Paperclip className="h-5 w-5"/> {attachmentName || 'Attach file'}<input type="file" className="hidden" onChange={e=>attach(e.target.files?.[0])}/></label><button disabled={busy} onClick={send} className="staff-btn max-w-xs bg-sky-900"><MessageSquare className="h-5 w-5"/> Send Internal Message</button></div></div>;
}

function ActionArea({ app, note, financial, memoName, memoData, attachMemo, run, pagCleared, pagQueried, pagOnHold, compact=false }: any) {
  const extras = financial || {};
  const [evidenceName, setEvidenceName] = useState('');
  const [evidenceData, setEvidenceData] = useState('');
  const [reviewerName, setReviewerName] = useState(app.pagReviewerName || '');
  const [reviewerRank, setReviewerRank] = useState(app.pagReviewerRank || '');
  async function attachEvidence(file?: File) { if (!file) return; setEvidenceName(file.name); setEvidenceData(await fileToDataUrl(file)); }
  const prepared = ['Prepared', 'Final Approved'].includes(app.pagAuthorityStatus || '');
  const finalApproved = app.pagAuthorityStatus === 'Final Approved';
  return <>
    {!compact && <textarea value={note} readOnly className="form-input min-h-24" placeholder="Add remarks in Financial tab" />}
    <div className="rounded-2xl bg-slate-50 p-4">
      <p className="mb-3 text-xs font-black uppercase tracking-widest text-slate-500">Two-step PAG authority</p>
      <div className="grid gap-3 md:grid-cols-2"><input className="form-input" placeholder="Reviewer / Senior officer name" value={reviewerName} onChange={e=>setReviewerName(e.target.value)}/><input className="form-input" placeholder="Reviewer rank" value={reviewerRank} onChange={e=>setReviewerRank(e.target.value)}/></div>
      <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-teal-300 bg-teal-50 p-4 font-black text-teal-900"><UploadCloud className="h-5 w-5"/> {evidenceName || app.pagFinancialDocumentName || 'Attach Financial Evidence'}<input type="file" className="hidden" onChange={(e)=>attachEvidence(e.target.files?.[0])}/></label>
      <div className="mt-3 grid gap-3 md:grid-cols-2"><StateButton done={prepared} activeText="Prepare for Senior Review" doneText="Prepared for Review ✔" onClick={()=>run(()=>staffApi.pagPrepare(app.id, { note, reviewerName, reviewerRank, documentName: evidenceName, documentData: evidenceData }))}/><StateButton done={finalApproved} activeText="Final PAG Approval" doneText="Final PAG Approved ✔" onClick={()=>run(()=>staffApi.pagFinalApproval(app.id, { note, reviewerName, reviewerRank }))}/></div>
    </div>
    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-dashed border-sky-300 bg-sky-50 p-4 font-black text-sky-900"><UploadCloud className="h-5 w-5"/> {memoName || 'Upload Clearance Memo'}<input type="file" className="hidden" onChange={(e)=>attachMemo(e.target.files?.[0])}/></label>
    <StateButton done={Boolean(app.pagClearanceMemoName)} activeText="Save Memo" doneText="Memo Uploaded ✔" onClick={()=>run(()=>staffApi.pagMemo(app.id, note, memoName || 'pag-clearance-memo', memoData))}/>
    <StateButton done={pagCleared} activeText="Mark Financially Cleared" doneText="Financially Cleared ✔" onClick={()=>run(()=>staffApi.pagDecision(app.id,'Cleared',note,memoName,memoData,extras))}/>
    <StateButton done={pagQueried} activeText="Raise Financial Query" doneText="Financial Query Raised ⚠" onClick={()=>run(()=>staffApi.pagDecision(app.id,'Query',note,memoName,memoData,extras))} warning/>
    <StateButton done={pagOnHold} activeText="Place On Hold" doneText="Case On Hold ⏸" onClick={()=>run(()=>staffApi.pagDecision(app.id,'On Hold',note,memoName,memoData,extras))} hold/>
  </>;
}

function Panel({ title, icon, children }: any) { return <div className="rounded-[2rem] bg-white p-6 shadow-xl"><div className="mb-4 flex items-center gap-3 text-sky-900">{icon}<h2 className="text-xl font-black">{title}</h2></div><div className="space-y-3">{children}</div></div>; }
function SelectBox({ label, value, onChange, options }: any) { return <label className="block"><span className="mb-2 block font-black">{label}</span><select value={value} onChange={(e)=>onChange(e.target.value)} className="form-input">{options.map((o:string)=><option key={o} value={o}>{o || "Select reason"}</option>)}</select></label>; }
function Info({ label, value }: any) { return <div className="rounded-2xl bg-sky-50 p-4"><p className="text-xs font-black uppercase tracking-widest text-sky-700">{label}</p><p className="mt-1 font-bold text-slate-800">{value || '—'}</p></div>; }
function Status({ label, value }: any) { return <div className="rounded-2xl bg-white/10 p-3"><p className="text-[10px] uppercase tracking-widest text-sky-200">{label}</p><p>{value || '—'}</p></div>; }
function History({ label, value }: any) { return <div className="rounded-2xl bg-slate-50 p-4"><b>{label}:</b> <span>{value || '—'}</span></div>; }
function StateButton({ done, activeText, doneText, onClick, warning=false, hold=false }: any) { const cls = done?'bg-emerald-700 cursor-not-allowed': hold?'bg-slate-700 hover:bg-slate-800': warning?'bg-amber-600 hover:bg-amber-700':'bg-sky-800 hover:bg-sky-900'; return <button disabled={done} onClick={onClick} className={`inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-4 font-black text-white shadow ${cls}`}>{done ? <CheckCircle2 className="h-5 w-5"/> : hold ? <PauseCircle className="h-5 w-5"/> : warning ? <AlertTriangle className="h-5 w-5"/> : <CheckCircle2 className="h-5 w-5"/>}{done ? doneText : activeText}</button>; }
function fileToDataUrl(file: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); }); }
