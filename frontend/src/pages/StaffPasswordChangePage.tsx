import { FormEvent, useState } from 'react';
import { ShieldCheck, LockKeyhole, LogOut } from 'lucide-react';
import { staffApi } from '../api';
import Toast from '../components/Toast';
import nafLogo from '../assets/naf-logo.png';

export default function StaffPasswordChangePage() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const logout = () => {
    localStorage.removeItem('nafStaffToken');
    localStorage.removeItem('nafStaffProfile');
    window.location.href = '/admin';
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (newPassword !== confirmPassword) return setError('New password and confirmation do not match.');
    try {
      setLoading(true);
      await staffApi.changePassword({ currentPassword, newPassword, confirmPassword });
      localStorage.removeItem('nafStaffToken');
      localStorage.removeItem('nafStaffProfile');
      setNotice('Password changed successfully. Please login again with your new password.');
      setTimeout(() => { window.location.href = '/admin'; }, 1200);
    } catch (err: any) {
      setError(err.message || 'Unable to change password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Toast message={error} type="error" onClose={() => setError('')} />
      <Toast message={notice} type="success" onClose={() => setNotice('')} />
      <main className="watermark min-h-screen bg-gradient-to-br from-sky-100 via-sky-300 to-sky-900 px-5 py-8 text-slate-900">
        <div className="mx-auto max-w-3xl rounded-[2rem] bg-white p-8 shadow-2xl shadow-sky-950/25 md:p-12">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <img src={nafLogo} className="h-16 w-16 object-contain" alt="NAF logo" />
              <div>
                <p className="font-black uppercase tracking-[0.22em] text-sky-700">Security step required</p>
                <h1 className="mt-1 text-3xl font-black text-slate-950">Change default password</h1>
              </div>
            </div>
            <button onClick={logout} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 font-black text-slate-700 hover:bg-slate-200"><LogOut className="h-5 w-5" /> Logout</button>
          </div>

          <div className="mt-8 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-amber-900">
            <div className="flex gap-3"><ShieldCheck className="mt-1 h-6 w-6" /><p className="font-bold">For security, staff accounts using seeded or reset credentials must set a private password before entering the staff console.</p></div>
          </div>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <label className="block"><span className="font-black">Current password</span><input value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} type="password" className="form-input mt-2" placeholder="Enter current password" /></label>
            <label className="block"><span className="font-black">New password</span><input value={newPassword} onChange={(e) => setNewPassword(e.target.value)} type="password" className="form-input mt-2" placeholder="At least 8 characters, uppercase, lowercase and number" /></label>
            <label className="block"><span className="font-black">Confirm new password</span><input value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} type="password" className="form-input mt-2" placeholder="Repeat new password" /></label>
            <button disabled={loading} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-sky-700 px-6 py-4 text-lg font-black text-white shadow-xl shadow-sky-900/20 hover:bg-sky-800 disabled:opacity-60">
              {loading ? 'Updating password...' : 'Change Password'} <LockKeyhole className="h-5 w-5" />
            </button>
          </form>
        </div>
      </main>
    </>
  );
}
