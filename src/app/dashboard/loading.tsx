export default function DashboardLoading() {
  return <div role="status" aria-label="Loading dashboard" className="space-y-6"><div className="h-9 w-64 animate-pulse rounded-xl bg-slate-200" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-2xl bg-slate-200" />)}</div><div className="grid gap-6 xl:grid-cols-[1.4fr_.8fr]"><div className="h-96 animate-pulse rounded-2xl bg-slate-200" /><div className="h-96 animate-pulse rounded-2xl bg-slate-200" /></div></div>
}
