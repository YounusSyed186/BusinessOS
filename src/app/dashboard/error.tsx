'use client'

export default function DashboardError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="surface-card mx-auto max-w-xl border-red-200 p-8 text-center">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-xl font-bold text-red-700">!</span>
      <h1 className="mt-5 text-xl font-bold">We could not load this page</h1>
      <p className="mt-2 text-sm text-[var(--text-muted)]">Your work is safe. Check your connection and try the request again.</p>
      <button onClick={reset} className="button-primary mt-6">Try again</button>
    </div>
  )
}
