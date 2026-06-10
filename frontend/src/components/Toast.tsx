import { useEffect } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';

type ToastProps = {
  message?: string;
  type?: 'success' | 'error' | 'warning' | 'info' | 'loading';
  title?: string;
  onClose?: () => void;
};

const meta = {
  success: {
    title: 'Action Successful',
    ring: 'ring-emerald-200/80',
    border: 'border-emerald-200',
    iconWrap: 'bg-emerald-600 text-white shadow-emerald-600/30',
    text: 'text-emerald-950',
    bar: 'bg-emerald-500',
    Icon: CheckCircle2,
  },
  error: {
    title: 'Action Failed',
    ring: 'ring-red-200/80',
    border: 'border-red-200',
    iconWrap: 'bg-red-600 text-white shadow-red-600/30',
    text: 'text-red-950',
    bar: 'bg-red-500',
    Icon: XCircle,
  },
  warning: {
    title: 'Attention Required',
    ring: 'ring-amber-200/80',
    border: 'border-amber-200',
    iconWrap: 'bg-amber-500 text-white shadow-amber-500/30',
    text: 'text-amber-950',
    bar: 'bg-amber-500',
    Icon: AlertTriangle,
  },
  info: {
    title: 'System Notice',
    ring: 'ring-sky-200/80',
    border: 'border-sky-200',
    iconWrap: 'bg-sky-700 text-white shadow-sky-700/30',
    text: 'text-sky-950',
    bar: 'bg-sky-500',
    Icon: Info,
  },
  loading: {
    title: 'Processing',
    ring: 'ring-sky-200/80',
    border: 'border-sky-200',
    iconWrap: 'bg-sky-700 text-white shadow-sky-700/30',
    text: 'text-sky-950',
    bar: 'bg-sky-500',
    Icon: Loader2,
  },
} as const;

export default function Toast({ message, type = 'info', title, onClose }: ToastProps) {
  useEffect(() => {
    if (!message || !onClose || type === 'loading') return;
    const timer = setTimeout(onClose, type === 'error' ? 6500 : 4200);
    return () => clearTimeout(timer);
  }, [message, onClose, type]);

  if (!message) return null;
  const m = meta[type];
  const Icon = m.Icon;

  return (
    <div className="fixed right-5 top-5 z-[9999] w-[min(92vw,430px)] animate-[toastSlide_.22s_ease-out]">
      <div className={`relative overflow-hidden rounded-3xl border ${m.border} bg-white/95 p-4 shadow-2xl shadow-slate-900/18 ring-4 ${m.ring} backdrop-blur-xl`}>
        <div className={`absolute left-0 top-0 h-full w-1.5 ${m.bar}`} />
        <div className="flex items-start gap-4 pl-2">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg ${m.iconWrap}`}>
            <Icon className={`h-6 w-6 ${type === 'loading' ? 'animate-spin' : ''}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-black uppercase tracking-wide ${m.text}`}>{title || m.title}</p>
            <p className="mt-1 text-sm font-semibold leading-6 text-slate-700">{message}</p>
          </div>
          {onClose && (
            <button onClick={onClose} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-800" aria-label="Close notification">
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
