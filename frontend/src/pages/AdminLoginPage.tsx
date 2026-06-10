import { FormEvent, useState } from 'react';
import { ArrowLeft, LockKeyhole, ShieldCheck } from 'lucide-react';
import { staffApi } from '../api';
import Toast from '../components/Toast';
import nafLogo from '../assets/naf-logo.png';

export default function AdminLoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    try {
      setLoading(true);
      const res = await staffApi.login({ username, password });
      localStorage.setItem('nafStaffToken', res.access_token);
      localStorage.setItem('nafStaffProfile', JSON.stringify(res.staff));
      window.location.href = res.staff?.forcePasswordChange ? '/admin/change-password' : '/admin/dashboard';
    } catch (err: any) {
      setError(err.message || 'Unable to login. Confirm backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Toast message={error} type="error" onClose={() => setError('')} />
    <main className="watermark min-h-screen bg-gradient-to-br from-sky-100 via-sky-300 to-sky-900 px-5 py-8 text-slate-900">
      <div className="mx-auto grid max-w-6xl overflow-hidden rounded-[2rem] bg-white shadow-2xl shadow-sky-950/25 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="relative overflow-hidden bg-gradient-to-br from-sky-900 via-sky-800 to-blue-950 p-8 text-white md:p-12">
          <img src={nafLogo} className="absolute right-[-110px] top-10 w-96 opacity-10" alt="" />
          <a href="/" className="relative inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 font-bold hover:bg-white/20"><ArrowLeft className="h-5 w-5" /> Public Home</a>
          <img src={nafLogo} className="relative mt-10 h-24 w-24 object-contain" alt="NAF logo" />
          <p className="relative mt-8 font-bold uppercase tracking-[0.28em] text-sky-100">Internal Staff Portal</p>
          <h1 className="relative mt-4 text-4xl font-black leading-tight md:text-5xl">PMG, PAG and PIG secure access.</h1>
          <p className="relative mt-6 text-lg leading-8 text-sky-50/90">This area is separated from the applicant portal. Staff users can review files, route cases and update clearance decisions according to their assigned role.</p>
          <div className="relative mt-8 rounded-3xl border border-white/15 bg-white/10 p-5 backdrop-blur">
            <p className="font-black">Secure access notice</p>
            <p className="mt-2 text-sm text-sky-50/90">Default demo credentials are allowed only in development mode and must be changed before staff can enter the console.</p>
          </div>
        </section>

        <section className="p-8 md:p-12">
          <div className="mb-8 flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-sky-700"><ShieldCheck className="h-8 w-8" /></div>
            <div><h2 className="text-3xl font-black text-slate-950">Staff Login</h2><p className="text-slate-600">Login with your assigned staff account.</p></div>
          </div>

          <form onSubmit={submit} className="space-y-5">
            <label className="block"><span className="font-black">Username</span><input value={username} onChange={(e) => setUsername(e.target.value)} className="form-input mt-2" placeholder="pmg, pag or pig" /></label>
            <label className="block"><span className="font-black">Password</span><input value={password} onChange={(e) => setPassword(e.target.value)} type="password" className="form-input mt-2" placeholder="Enter password" /></label>
            <button disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-sky-700 px-6 py-4 text-lg font-black text-white shadow-xl shadow-sky-900/20 hover:bg-sky-800 disabled:opacity-60">
              {loading ? 'Signing in...' : 'Enter Staff Portal'} <LockKeyhole className="h-5 w-5" />
            </button>
          </form>
        </section>
      </div>
    </main>
    </>
  );
}
