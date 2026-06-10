import { FormEvent, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, HeartHandshake, LogIn, Shield, UserRoundCheck } from 'lucide-react';
import { api } from '../api';
import Toast from '../components/Toast';
import nafLogo from '../assets/naf-logo.png';

export default function LoginPage() {
  const [serviceNumber, setServiceNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [portalClosed, setPortalClosed] = useState('');

  useEffect(() => {
    api.systemStatus().then((r:any) => {
      const c = r.controls || {};
      if (c.maintenanceMode || c.loginOpen === false) setPortalClosed(c.maintenanceMessage || 'Applicant login is closed by PMG.');
    }).catch(() => {});
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (portalClosed) { setError(portalClosed); return; }
    try {
      setLoading(true);
      const res = await api.login({ serviceNumber, email, password });
      localStorage.setItem('nafToken', res.access_token);
      window.location.href = '/dashboard';
    } catch (err: any) {
      setError(err.message || 'Login failed. Ensure your email has been verified.');
    } finally { setLoading(false); }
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
      <Toast message={error || portalClosed} type="error" onClose={() => setError('')} />
    <main className="public-auth watermark min-h-screen px-5 py-8 text-slate-900">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-sky-950/25 lg:grid-cols-2">
        <section className="bg-gradient-to-br from-slate-950 via-[#08182b] to-[#0b1624] p-8 text-white md:p-12">
          <a href="/" className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-bold hover:bg-white/20"><ArrowLeft className="h-5 w-5" /> Home</a>
          <img src={nafLogo} className="mt-10 h-24 w-24 object-contain" alt="NAF logo" />
          <p className="mt-8 font-bold uppercase tracking-[0.28em] text-amber-100">Secure Login</p>
          <h1 className="mt-4 text-4xl font-black leading-tight">Continue your processing.</h1>
          <p className="mt-6 text-lg leading-8 text-slate-200/90">Retiring personnel and NOK users login here with their verified account details.</p>
        </section>
        <section className="p-8 md:p-12">
          <div className="mb-8 flex items-center gap-4"><div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><Shield /></div><div><h2 className="text-3xl font-black">Applicant Login</h2><p className="text-slate-600">Use the service number and verified email used during registration.</p></div></div>
          <div className="mb-6 grid gap-3 sm:grid-cols-2">
            <a href="/create-user?type=retiring" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 font-bold text-amber-900 transition hover:bg-amber-100">
              <UserRoundCheck className="mb-2 h-6 w-6" /> Create Retiring Personnel Account
            </a>
            <a href="/create-user?type=nok" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 font-bold text-emerald-900 transition hover:bg-emerald-100">
              <HeartHandshake className="mb-2 h-6 w-6" /> Create NOK Claim Account
            </a>
          </div>
          <form onSubmit={submit} className="space-y-5">
            <label className="block"><span className="font-black">Service Number</span><input className="form-input mt-2" value={serviceNumber} onChange={e => setServiceNumber(e.target.value)} placeholder="Applicant or deceased personnel service number" /></label>
            <label className="block"><span className="font-black">Email Address</span><input type="email" className="form-input mt-2" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label>
            <label className="block"><span className="font-black">Password</span><input type="password" className="form-input mt-2" value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></label>
            <button disabled={loading || !!portalClosed} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-600 px-6 py-4 text-lg font-black text-slate-950 shadow-xl shadow-amber-500/20 hover:brightness-110 disabled:opacity-60">{loading ? 'Signing in...' : 'Login'} <LogIn className="h-5 w-5" /></button>
          </form>
        </section>
      </div>
    </main>
    </>
  );
}
