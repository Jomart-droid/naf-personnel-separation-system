export default function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
      <div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-5 shadow-2xl">
        <div className="text-sm uppercase tracking-[0.3em] text-sky-300">Loading</div>
        <div className="mt-2 text-lg font-semibold">Preparing secure workspace...</div>
      </div>
    </div>
  );
}
