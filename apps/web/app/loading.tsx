/** UX-007: loading skeleton — never a blank screen. */
export default function Loading() {
  return (
    <div className="animate-pulse space-y-3" role="status" aria-label="Loading">
      <div className="h-6 w-40 rounded bg-slate-800" />
      <div className="h-24 rounded-xl bg-slate-800" />
      <div className="h-16 rounded-xl bg-slate-800" />
      <div className="h-16 rounded-xl bg-slate-800" />
    </div>
  );
}
