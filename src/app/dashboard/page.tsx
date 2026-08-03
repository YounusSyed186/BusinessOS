import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, BookOpen, Bot, CalendarDays, CheckCircle2, Clock3, MessageSquare, Sparkles, Target, TrendingUp, Users, Zap } from 'lucide-react'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) redirect('/auth/login')

  const [{ data: profile }, { data: settings }, ...stats] = await Promise.all([
    supabase.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('business_settings').select('ai_enabled, ai_name').eq('user_id', user.id).maybeSingle(),
    ...['conversations', 'customers', 'leads', 'appointments', 'knowledge_documents'].map(table =>
      supabase.from(table).select('*', { count: 'exact', head: true }).eq('user_id', user.id)
    ),
  ])
  if (stats.some(result => result.error)) throw new Error('Dashboard statistics are unavailable')

  const cards = [
    { label: 'Conversations', value: stats[0].count || 0, note: 'Customer threads', icon: MessageSquare, tone: 'indigo' },
    { label: 'Customers', value: stats[1].count || 0, note: 'Known contacts', icon: Users, tone: 'cyan' },
    { label: 'Active leads', value: stats[2].count || 0, note: 'Across your pipeline', icon: Target, tone: 'amber' },
    { label: 'Appointments', value: stats[3].count || 0, note: 'Scheduled records', icon: CalendarDays, tone: 'emerald' },
  ]
  const knowledgeCount = stats[4].count || 0

  return <div className="space-y-7 pb-20 lg:pb-0">
    <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
      <div><p className="eyebrow">Command center</p><h1 className="page-title mt-2">Good day{profile?.business_name ? `, ${profile.business_name}` : ''}</h1><p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)] sm:text-base">Here is what your business and AI assistant need attention on today.</p></div>
      <div className="flex flex-wrap gap-2"><Link href="/dashboard/knowledge" className="button-secondary"><BookOpen className="h-4 w-4" /> Add knowledge</Link><Link href="/dashboard/conversations" className="button-primary"><MessageSquare className="h-4 w-4" /> Open inbox</Link></div>
    </section>

    <section aria-label="Business overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, note, icon: Icon, tone }) => <article key={label} className="surface-card p-5"><div className="flex items-start justify-between"><div><p className="text-sm font-medium text-[var(--text-muted)]">{label}</p><p className="mt-2 text-3xl font-bold tracking-tight">{value.toLocaleString()}</p></div><span className={`stat-icon stat-${tone}`}><Icon className="h-5 w-5" /></span></div><div className="mt-5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]"><TrendingUp className="h-3.5 w-3.5 text-emerald-600" />{note}</div></article>)}
    </section>

    <section className="grid gap-6 xl:grid-cols-[1.4fr_.8fr]">
      <article className="surface-card overflow-hidden">
        <div className="flex items-center justify-between border-b p-5 sm:p-6"><div><p className="eyebrow">AI operations</p><h2 className="mt-1 text-lg font-bold">Today&apos;s intelligence</h2></div><span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${settings?.ai_enabled === false ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}><span className={`h-2 w-2 rounded-full ${settings?.ai_enabled === false ? 'bg-amber-500' : 'bg-emerald-500'}`} />{settings?.ai_enabled === false ? 'Paused' : 'Operational'}</span></div>
        <div className="grid gap-px bg-[var(--border)] sm:grid-cols-2">
          <Insight icon={Bot} title={`${settings?.ai_name || 'AI assistant'} is ready`} body={knowledgeCount ? `Grounded with ${knowledgeCount} knowledge source${knowledgeCount === 1 ? '' : 's'}.` : 'Add knowledge before enabling autonomous answers.'} href="/dashboard/settings" />
          <Insight icon={BookOpen} title="Knowledge health" body={knowledgeCount ? 'Sources are available for retrieval and customer responses.' : 'Your knowledge base is empty. AI will hand off unknown requests.'} href="/dashboard/knowledge" />
          <Insight icon={Target} title="Pipeline focus" body={`${stats[2].count || 0} leads are available to review and prioritize.`} href="/dashboard/leads" />
          <Insight icon={Clock3} title="Schedule awareness" body={`${stats[3].count || 0} appointment records are currently tracked.`} href="/dashboard/appointments" />
        </div>
      </article>

      <article className="overflow-hidden rounded-2xl bg-[linear-gradient(145deg,#111827,#312e81)] p-6 text-white shadow-xl">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-indigo-200"><Sparkles className="h-4 w-4" /> AI daily brief</div>
        <h2 className="mt-5 text-2xl font-bold tracking-tight">Turn conversations into action.</h2>
        <p className="mt-3 text-sm leading-6 text-indigo-100">Review the inbox, qualify active leads, and keep your assistant grounded with current business knowledge.</p>
        <div className="mt-6 space-y-3"><BriefItem text="Review customer conversations" done={Boolean(stats[0].count)} /><BriefItem text="Keep knowledge sources current" done={Boolean(knowledgeCount)} /><BriefItem text="Confirm business profile" done={Boolean(profile)} /></div>
        <Link href="/dashboard/conversations" className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-white hover:text-indigo-200">Start with the inbox <ArrowRight className="h-4 w-4" /></Link>
      </article>
    </section>

    {!profile && <aside className="surface-card flex flex-col gap-4 border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700"><Zap /></span><div className="flex-1"><h2 className="font-bold text-amber-950">Finish setting up your workspace</h2><p className="mt-1 text-sm text-amber-800">Add your business profile so the assistant can represent your brand accurately.</p></div><Link href="/dashboard/settings" className="button-secondary border-amber-300 bg-white text-amber-900">Complete setup</Link></aside>}
  </div>
}

function Insight({ icon: Icon, title, body, href }: { icon: typeof Bot; title: string; body: string; href: string }) { return <Link href={href} className="group bg-[var(--surface)] p-5 transition hover:bg-[var(--surface-raised)] sm:p-6"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]"><Icon className="h-5 w-5" /></span><h3 className="mt-4 font-semibold group-hover:text-[var(--primary)]">{title}</h3><p className="mt-1.5 text-sm leading-6 text-[var(--text-muted)]">{body}</p><span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)]">View details <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></span></Link> }
function BriefItem({ text, done }: { text: string; done: boolean }) { return <div className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-3 text-sm"><CheckCircle2 className={`h-4 w-4 ${done ? 'text-emerald-300' : 'text-indigo-300'}`} /><span>{text}</span></div> }
