import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, MailCheck, RefreshCcw, ShieldCheck } from 'lucide-react';
import { api } from '../api';
import Toast from '../components/Toast';
import nafLogo from '../assets/naf-logo.png';

export default function VerifyEmailPage() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const token = params.get('token') || '';
  const status = params.get('status') || '';
  const savedEmail = localStorage.getItem('nafRegisterEmail') || '';
  const savedServiceNumber = localStorage.getItem('nafRegisterServiceNumber') || '';
  const [email, setEmail] = useState(savedEmail);
  const [serviceNumber, setServiceNumber] = useState(savedServiceNumber);
  const [message, setMessage] = useState(localStorage.getItem('nafRegisterNotice') || 'Demo verification mode is active. Use the verification link below to verify your account.');
  const [demoToken, setDemoToken] = useState(localStorage.getItem('nafVerifyToken') || '');
  const [demoLink, setDemoLink] = useState(localStorage.getItem('nafVerifyLink') || '');
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (status === 'success') {
      setVerified(true);
      setMessage('Email verified successfully. You can now login.');
      return;
    }
    if (status === 'expired') {
      setError('Verification link has expired. Please request a new verification email.');
      return;
    }
    if (status === 'invalid') {
      setError('Invalid verification link. Please request a new verification email.');
      return;
    }
    if (token) verifyWithToken(token);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, status]);

  const verifyWithToken = async (verificationToken: string) => {
    try {
      setLoading(true);
      const res = await api.verifyEmail(verificationToken);
      setVerified(true);
      setMessage(res.message || 'Email verified successfully. You can now login.');
      setError('');
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please request a new verification email.');
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    if (!email.trim()) {
      setError('Enter the email address used during registration.');
      return;
    }
    try {
      setResending(true);
      const res = await api.resendVerification({ email, serviceNumber });
      localStorage.setItem('nafRegisterEmail', email);
      if (serviceNumber) localStorage.setItem('nafRegisterServiceNumber', serviceNumber);
      setMessage(res.message || 'If the account exists and is not verified, a verification link has been generated.');
      if (res.verificationToken) { localStorage.setItem('nafVerifyToken', res.verificationToken); setDemoToken(res.verificationToken); }
      if (res.verificationLink) { localStorage.setItem('nafVerifyLink', res.verificationLink); setDemoLink(res.verificationLink); }
      setError('');
    } catch (err: any) {
      setError(err.message || 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <>
      <Toast message={error} type="error" onClose={() => setError('')} />
      <main className="watermark public-auth verification-shell min-h-screen px-5 py-10 text-slate-100">
        <div className="mx-auto max-w-3xl rounded-[2rem] bg-white p-8 shadow-2xl shadow-sky-950/25 md:p-12">
          <div className="flex items-center gap-4">
            <img src={nafLogo} className="h-20 w-20 object-contain" alt="NAF logo" />
            <div>
              <p className="font-bold uppercase tracking-[0.22em] text-sky-700">Email Verification</p>
              <h1 className="text-3xl font-black text-slate-950">Verify your account</h1>
            </div>
          </div>

          <div className="mt-8 rounded-3xl border border-sky-100 bg-sky-50 p-6">
            {verified ? <CheckCircle2 className="h-14 w-14 text-emerald-600" /> : error ? <AlertTriangle className="h-14 w-14 text-amber-600" /> : <MailCheck className="h-14 w-14 text-sky-700" />}
            <p className="mt-4 text-xl font-black">{loading ? 'Verifying your email...' : message}</p>
            <p className="mt-2 text-slate-600">
              Demo mode is active. No real email is sent for now. Click the demo verification link below to activate the account. Real email can be connected during deployment.
            </p>
          </div>


          {!verified && (demoLink || demoToken) && !token && (
            <div className="mt-8 rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
              <h2 className="text-lg font-black text-emerald-900">Demo Verification Link</h2>
              <p className="mt-1 text-sm text-emerald-800">This replaces real email verification during development. Click it to verify the applicant account.</p>
              <div className="mt-4 break-all rounded-2xl bg-white p-4 text-sm font-bold text-slate-700 shadow-sm">{demoLink || `/verify-email?token=${demoToken}`}</div>
              <button
                onClick={() => verifyWithToken(demoToken || new URL(demoLink, window.location.origin).searchParams.get('token') || '')}
                className="mt-5 inline-flex items-center justify-center gap-3 rounded-2xl bg-emerald-700 px-7 py-4 font-black text-white shadow-lg hover:bg-emerald-800"
              >
                <ShieldCheck className="h-5 w-5" /> Verify Account
              </button>
            </div>
          )}

          {!verified && !token && (
            <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-5">
              <h2 className="text-lg font-black text-slate-900">Generate demo verification link</h2>
              <p className="mt-1 text-sm text-slate-500">Use this if the demo verification link expired or was not shown.</p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Email address</span>
                  <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className="form-input mt-2" placeholder="name@example.com" />
                </label>
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Service number optional</span>
                  <input value={serviceNumber} onChange={(e) => setServiceNumber(e.target.value)} className="form-input mt-2" placeholder="NAF/12345" />
                </label>
              </div>
              <button onClick={resend} disabled={resending} className="mt-5 inline-flex items-center justify-center gap-3 rounded-2xl bg-sky-700 px-7 py-4 font-black text-white shadow-lg hover:bg-sky-800 disabled:opacity-60">
                <RefreshCcw className="h-5 w-5" /> {resending ? 'Generating...' : 'Generate Demo Verification Link'}
              </button>
            </div>
          )}

          <div className="mt-8 flex flex-col gap-4 sm:flex-row">
            {token && !verified && <button disabled={loading} onClick={() => verifyWithToken(token)} className="inline-flex items-center justify-center gap-3 rounded-2xl bg-sky-700 px-7 py-4 font-black text-white shadow-lg hover:bg-sky-800 disabled:opacity-60"><ShieldCheck className="h-5 w-5" /> Verify Email</button>}
            <a href="/login" className="inline-flex items-center justify-center rounded-2xl border border-sky-200 px-7 py-4 font-black text-sky-800 hover:bg-sky-50">Proceed to Login</a>
            <a href="/#access" className="inline-flex items-center justify-center rounded-2xl border border-slate-200 px-7 py-4 font-black text-slate-700 hover:bg-slate-50">Choose Account Type</a>
          </div>
        </div>
      </main>
    </>
  );
}
