import React, { FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, BadgeCheck, ClipboardCheck, Shield, UserRoundCheck } from 'lucide-react';
import { api } from '../api';
import Toast from '../components/Toast';
import nafLogo from '../assets/naf-logo.png';

type PersonnelType = 'Airman/Airwoman' | 'Officer' | 'Next of Kin / Deceased Personnel' | '';

type FormState = {
  serviceNumber: string;
  email: string;
  authorityType: string;
  signalAuthority: string;
  personnelType: PersonnelType;
  password: string;
  confirmPassword: string;
};

export default function CreateUserPage() {
  const [form, setForm] = useState<FormState>({ serviceNumber: '', email: '', authorityType: '', signalAuthority: '', personnelType: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [portalClosed, setPortalClosed] = useState('');

  useEffect(() => {
    api.systemStatus().then((r:any) => {
      const c = r.controls || {};
      if (c.maintenanceMode || c.registrationOpen === false) setPortalClosed(c.maintenanceMessage || 'Applicant registration is closed by PMG.');
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const type = new URLSearchParams(window.location.search).get('type');
    if (type === 'nok') {
      setForm((current) => ({ ...current, personnelType: 'Next of Kin / Deceased Personnel', authorityType: 'Deceased Personnel Claim Authority' }));
    }
    if (type === 'retiring') {
      setForm((current) => ({ ...current, personnelType: current.personnelType || 'Airman/Airwoman' }));
    }
  }, []);

  const update = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value as PersonnelType }));
    setError('');
  };

  const proceed = async (event: FormEvent) => {
    event.preventDefault();
    if (portalClosed) { setError(portalClosed); return; }
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);
    if (!form.serviceNumber.trim() || !form.email.trim() || !form.authorityType.trim() || !form.signalAuthority.trim() || !form.personnelType.trim() || !form.password.trim() || !form.confirmPassword.trim()) {
      setError('Please complete service number, email address, password, authority, signal authority and personnel type before proceeding.');
      window.dispatchEvent(new CustomEvent('naf:processing-reset'));
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match. Please re-enter your password.');
      window.dispatchEvent(new CustomEvent('naf:processing-reset'));
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      window.dispatchEvent(new CustomEvent('naf:processing-reset'));
      return;
    }
    if (!emailOk) {
      setError('Please enter a valid email address.');
      window.dispatchEvent(new CustomEvent('naf:processing-reset'));
      return;
    }
    try {
      setLoading(true);
      const result = await api.register(form);
      localStorage.setItem('nafApplicantProfile', JSON.stringify(form));
      localStorage.removeItem('nafVerifyToken');
      localStorage.removeItem('nafVerifyLink');
      localStorage.setItem('nafRegisterEmail', form.email);
      localStorage.setItem('nafRegisterServiceNumber', form.serviceNumber);
      localStorage.setItem('nafRegisterNotice', result.message || 'Account created successfully. Continue to verification.');
      if (result.verificationToken) localStorage.setItem('nafVerifyToken', result.verificationToken);
      if (result.verificationLink) localStorage.setItem('nafVerifyLink', result.verificationLink);
      window.location.href = '/verify-email';
    } catch (err: any) {
      setError(err.message || 'Unable to create user. Confirm backend is running.');
    } finally {
      setLoading(false);
    }
  };

  if (portalClosed) {
    return (
      <main className="public-auth watermark relative min-h-screen overflow-hidden px-5 py-8 text-slate-900">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(255,255,255,0.85),transparent_25%),radial-gradient(circle_at_85%_25%,rgba(224,242,254,0.65),transparent_28%)]" />
        <div className="relative mx-auto flex min-h-[82vh] max-w-4xl items-center justify-center">
          <section className="w-full rounded-[2rem] bg-white p-8 text-center shadow-2xl shadow-sky-950/25 md:p-12">
            <img src={nafLogo} alt="Nigerian Air Force Logo" className="mx-auto h-24 w-24 object-contain" />
            <div className="mx-auto mt-8 flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-100 text-amber-700"><AlertTriangle className="h-10 w-10" /></div>
            <p className="mt-8 font-black uppercase tracking-[0.28em] text-amber-700">Applicant Portal Notice</p>
            <h1 className="mt-4 text-4xl font-black text-slate-950 md:text-5xl">Registration is currently unavailable.</h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg leading-8 text-slate-600">{portalClosed}</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a href="/" className="inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 px-6 py-4 font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-110">Return to Home</a>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <>
      <Toast message={error} type="error" onClose={() => setError('')} />
    <main className="public-auth watermark relative min-h-screen overflow-hidden px-5 py-8 text-slate-900">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_10%,rgba(255,255,255,0.85),transparent_25%),radial-gradient(circle_at_85%_25%,rgba(224,242,254,0.65),transparent_28%)]" />
      <div className="relative mx-auto max-w-6xl">
        <a href="/" className="mb-8 inline-flex items-center gap-2 rounded-full bg-white/70 px-5 py-3 font-bold text-sky-900 shadow-lg backdrop-blur hover:bg-white">
          <ArrowLeft className="h-5 w-5" /> Back to Home
        </a>

        <div className="grid overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-sky-950/25 lg:grid-cols-[0.95fr_1.05fr]">
          <section className="relative bg-gradient-to-br from-slate-950 via-[#08182b] to-[#0b1624] p-8 text-white md:p-12">
            <img src={nafLogo} alt="" className="absolute right-[-90px] top-8 w-80 opacity-10" />
            <div className="relative">
              <img src={nafLogo} alt="Nigerian Air Force Logo" className="h-24 w-24 object-contain" />
              <p className="mt-8 font-bold uppercase tracking-[0.28em] text-amber-100">Account Creation</p>
              <h1 className="mt-4 text-4xl font-black leading-tight md:text-5xl">Create your secure processing profile.</h1>
              <p className="mt-6 text-lg leading-8 text-slate-200/90">Create the correct account type: Retiring Personnel or Next of Kin for deceased personnel claims.</p>
              <div className="mt-10 space-y-4">
                <Info icon={<BadgeCheck />} title="Service Identity" text="For NOK claims, enter the deceased personnel service number." />
                <Info icon={<Shield />} title="Email Verification" text="In demo mode, the system shows a verification link. Real email can be connected at deployment." />
                <Info icon={<ClipboardCheck />} title="Correct Form Path" text="The selected account type controls the form and dashboard you will see." />
              </div>
            </div>
          </section>

          <section className="p-8 md:p-12">
            <div className="mb-8 flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><UserRoundCheck className="h-8 w-8" /></div>
              <div><h2 className="text-3xl font-black text-slate-950">Create User</h2><p className="text-slate-600">Select the correct account type before creating the profile.</p></div>
            </div>

            <div className="mb-6 grid gap-3 sm:grid-cols-2">
              <button type="button" onClick={() => update('personnelType', 'Airman/Airwoman')} className={`rounded-2xl border p-4 text-left font-bold transition ${form.personnelType !== 'Next of Kin / Deceased Personnel' && form.personnelType ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                <span className="block text-lg font-black">Retiring Personnel</span>
                <span className="mt-1 block text-sm text-slate-500">Normal retirement/separation application.</span>
              </button>
              <button type="button" onClick={() => { update('personnelType', 'Next of Kin / Deceased Personnel'); update('authorityType', 'Deceased Personnel Claim Authority'); }} className={`rounded-2xl border p-4 text-left font-bold transition ${form.personnelType === 'Next of Kin / Deceased Personnel' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                <span className="block text-lg font-black">Next of Kin Claim</span>
                <span className="mt-1 block text-sm text-slate-500">For deceased personnel benefit processing.</span>
              </button>
            </div>

            <form onSubmit={proceed} className="space-y-5">
              <Field label="Service Number" hint="Enter your official service number."><input value={form.serviceNumber} onChange={(e) => update('serviceNumber', e.target.value)} className="form-input" placeholder={form.personnelType === 'Next of Kin / Deceased Personnel' ? 'Deceased Svc No, e.g. NAF/12345' : 'Example: NAF/12345'} /></Field>
              <Field label="Email Address" hint="Use an email address you can access."><input value={form.email} onChange={(e) => update('email', e.target.value)} className="form-input" type="email" placeholder="name@example.com" /></Field>
              <Field label="Password" hint="Create a private password for applicant login."><input value={form.password} onChange={(e) => update('password', e.target.value)} className="form-input" type="password" placeholder="Create password" /></Field>
              <Field label="Confirm Password" hint="Re-enter the same password."><input value={form.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)} className="form-input" type="password" placeholder="Confirm password" /></Field>
              <Field label="Authority" hint="Select the authority backing the processing."><select value={form.authorityType} onChange={(e) => update('authorityType', e.target.value)} className="form-input"><option value="">Select authority</option><option>Retirement Authority</option><option>Discharge Authority</option><option>Resignation Approval</option><option>Medical Board Recommendation</option><option>Administrative Instruction</option><option>Other Approved Authority</option><option>Deceased Personnel Claim Authority</option></select></Field>
              <Field label="Signal Authority" hint="Enter signal authority."><input value={form.signalAuthority} onChange={(e) => update('signalAuthority', e.target.value)} className="form-input uppercase" placeholder="AIRSEC/0001 DTG 123456 A JAN 01" /></Field>
              <Field label="Personnel Category" hint="This determines the rank options and form guidance."><select value={form.personnelType} onChange={(e) => update('personnelType', e.target.value)} className="form-input"><option value="">Select personnel category</option><option value="Airman/Airwoman">Airman/Airwoman</option><option value="Officer">Officer</option><option value="Next of Kin / Deceased Personnel">Next of Kin / Deceased Personnel</option></select></Field>
              <button disabled={loading || !!portalClosed} type="submit" className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 px-6 py-4 text-lg font-black text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-110 disabled:opacity-60">
                {loading ? 'Creating User...' : 'Create User & Continue'} <ArrowRight className="h-5 w-5" />
              </button>
              <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4 text-center">
                <p className="font-semibold text-slate-700">Already created an account?</p>
                <a href="/login" className="mt-2 inline-flex items-center justify-center rounded-xl bg-white px-5 py-3 font-black text-amber-800 shadow-sm transition hover:bg-amber-100">Login to continue processing</a>
              </div>
            </form>
          </section>
        </div>
      </div>
    </main>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return <label className="block"><span className="text-sm font-black uppercase tracking-wide text-slate-800">{label}</span><span className="mt-1 block text-sm text-slate-500">{hint}</span><div className="mt-2">{children}</div></label>;
}
function Info({ icon, title, text }: { icon: React.ReactElement; title: string; text: string }) {
  return <div className="flex gap-4 rounded-2xl border border-amber-100/20 bg-white/10 p-4 backdrop-blur"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-100/15 text-amber-100">{icon}</div><div><h3 className="font-black">{title}</h3><p className="mt-1 leading-6 text-sky-50/85">{text}</p></div></div>;
}
