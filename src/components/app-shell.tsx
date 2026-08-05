'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import {
  Activity, Bell, BookOpen, Bot, BriefcaseBusiness, CalendarDays, ChevronDown,
  Command, Inbox, LayoutDashboard, Layers3, ListChecks, Menu, PackageOpen,
  PlugZap, ScrollText, Search, Settings, Sparkles, Target, Users, X, Zap,
} from 'lucide-react'

const navigation = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { label: 'Inbox', href: '/dashboard/conversations', icon: Inbox },
  { label: 'Customers', href: '/dashboard/customers', icon: Users },
  { label: 'Leads', href: '/dashboard/leads', icon: Target },
  { label: 'Appointments', href: '/dashboard/appointments', icon: CalendarDays },
  { label: 'Knowledge', href: '/dashboard/knowledge', icon: BookOpen },
  { label: 'Business', href: '/dashboard/business', icon: BriefcaseBusiness },
  { label: 'Services', href: '/dashboard/services', icon: PackageOpen },
  { label: 'Plans', href: '/dashboard/services/plans', icon: Layers3 },
  { label: 'Plan Features', href: '/dashboard/services/features', icon: ListChecks },
  { label: 'AI Rules', href: '/dashboard/ai-rules', icon: ScrollText },
  { label: 'AI Logs', href: '/dashboard/ai-logs', icon: Activity },
  { label: 'AI Operations', href: '/dashboard/ai-operations', icon: Bot },
  { label: 'Employees', href: '/dashboard/employees', icon: Users, adminOnly: true },
  { label: 'Integrations', href: '/dashboard/integrations', icon: PlugZap, adminOnly: true },
  { label: 'Settings', href: '/dashboard/settings', icon: Settings, adminOnly: true },
]

export function AppShell({ userEmail, role, children }: { userEmail: string; role: 'admin' | 'staff'; children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [query, setQuery] = useState('')
  const availableNavigation = useMemo(
    () => navigation.filter(item => !item.adminOnly || role === 'admin'),
    [role]
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen(current => !current)
      }
      if (event.key === 'Escape') { setCommandOpen(false); setMobileOpen(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const results = useMemo(() => availableNavigation.filter(item => item.label.toLowerCase().includes(query.toLowerCase())), [availableNavigation, query])
  const initials = userEmail.slice(0, 2).toUpperCase()

  return <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
    <a href="#main-content" className="skip-link">Skip to content</a>
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
      <Brand />
      {/* <div className="mx-3 mt-2 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-2">
        <button className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-[var(--muted)]">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--primary)] text-sm font-bold text-white">B</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">Business workspace</span><span className="block text-xs text-[var(--text-muted)]">AI operations</span></span>
          <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />
        </button>
      </div> */}
      <Nav items={availableNavigation} pathname={pathname} onNavigate={() => undefined} />
      <div className="m-3 mt-auto rounded-2xl bg-[linear-gradient(145deg,#172554,#312e81)] p-4 text-white shadow-lg">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-200"><Sparkles className="h-4 w-4" /> AI workspace</div>
        <p className="text-sm font-semibold">Your assistant is ready</p>
        <p className="mt-1 text-xs leading-5 text-indigo-200">Knowledge and conversations stay within this workspace.</p>
      </div>
    </aside>

    {mobileOpen && <div className="fixed inset-0 z-50 lg:hidden"><button aria-label="Close menu" className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} /><aside className="relative flex h-full w-[min(86vw,20rem)] flex-col bg-[var(--surface)] shadow-2xl"><div className="flex items-center justify-between"><Brand /><button aria-label="Close menu" className="mr-4 rounded-lg p-2 hover:bg-[var(--muted)]" onClick={() => setMobileOpen(false)}><X /></button></div><Nav items={availableNavigation} pathname={pathname} onNavigate={() => setMobileOpen(false)} /></aside></div>}

    <div className="lg:pl-64">
      <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[var(--border)] bg-[color:var(--surface)/.92] px-4 backdrop-blur-xl sm:px-6">
        <button aria-label="Open navigation" className="icon-button lg:hidden" onClick={() => setMobileOpen(true)}><Menu /></button>
        <button onClick={() => setCommandOpen(true)} className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] px-3 text-left text-sm text-[var(--text-muted)] shadow-sm sm:max-w-md">
          <Search className="h-4 w-4" /><span className="truncate">Search or run a command</span><span className="ml-auto hidden rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-semibold sm:inline">Ctrl K</span>
        </button>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:flex"><span className="h-2 w-2 rounded-full bg-emerald-500" /> AI online</span>
          <button aria-label="Notifications" className="icon-button"><Bell /></button>
          <div className="group relative">
            <button aria-label="Open profile menu" className="grid h-9 w-9 place-items-center rounded-full bg-slate-900 text-xs font-bold text-white">{initials}</button>
            <div className="invisible absolute right-0 top-11 w-64 translate-y-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 opacity-0 shadow-xl transition group-focus-within:visible group-focus-within:translate-y-0 group-focus-within:opacity-100">
              <p className="truncate px-3 py-2 text-sm font-medium">{userEmail}</p>
              <form action="/api/auth/signout" method="post"><button className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">Sign out</button></form>
            </div>
          </div>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
    </div>

    <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border)] bg-[var(--surface)] px-2 pb-[env(safe-area-inset-bottom)] lg:hidden">
      {availableNavigation.slice(0, 5).map(({ label, href, icon: Icon }) => <Link key={href} href={href} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[10px] font-medium ${isActive(pathname, href) ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]'}`}><Icon className="h-5 w-5" /><span>{label}</span></Link>)}
    </nav>
    <button aria-label="Open AI assistant" className="fixed bottom-20 right-4 z-30 grid h-12 w-12 place-items-center rounded-2xl bg-[var(--ai)] text-white shadow-xl lg:bottom-6" onClick={() => setCommandOpen(true)}><Bot /></button>

    {commandOpen && <div role="dialog" aria-modal="true" aria-label="Command palette" className="fixed inset-0 z-[60] grid place-items-start bg-slate-950/50 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={() => setCommandOpen(false)}><div className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/20 bg-[var(--surface)] shadow-2xl" onMouseDown={event => event.stopPropagation()}><div className="flex items-center gap-3 border-b border-[var(--border)] px-4"><Command className="h-5 w-5 text-[var(--primary)]" /><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search pages and commands…" className="h-14 flex-1 bg-transparent outline-none" /><button aria-label="Close command palette" onClick={() => setCommandOpen(false)}><X className="h-4 w-4" /></button></div><div className="max-h-80 overflow-y-auto p-2">{results.map(({ label, href, icon: Icon }) => <button key={href} onClick={() => { router.push(href); setCommandOpen(false); setQuery('') }} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-[var(--muted)]"><Icon className="h-5 w-5 text-[var(--text-muted)]" /><span className="font-medium">{label}</span><span className="ml-auto text-xs text-[var(--text-muted)]">Open</span></button>)}{results.length === 0 && <p className="p-8 text-center text-sm text-[var(--text-muted)]">No matching commands.</p>}</div></div></div>}
  </div>
}

function Brand() { return <Link href="/dashboard" className="flex h-16 items-center gap-3 px-5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[linear-gradient(145deg,var(--primary),var(--ai))] text-white shadow-md"><Zap className="h-5 w-5" /></span><span><strong className="block text-[15px] tracking-tight">BusinessOS</strong><span className="block text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--text-muted)]">AI command center</span></span></Link> }

function Nav({ items, pathname, onNavigate }: { items: typeof navigation; pathname: string; onNavigate: () => void }) { const activeHref = getActiveHref(pathname, items); return <nav aria-label="Primary" className="mt-4 flex-1 space-y-1 overflow-y-auto px-3">{items.map(({ label, href, icon: Icon }) => <Link onClick={onNavigate} key={href} href={href} className={`group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${href === activeHref ? 'bg-[var(--primary-soft)] text-[var(--primary-strong)]' : 'text-[var(--text-muted)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]'}`}><Icon className="h-[18px] w-[18px]" /><span>{label}</span>{label === 'Inbox' && <span className="ml-auto rounded-full bg-[var(--primary)] px-2 py-0.5 text-[10px] text-white">Live</span>}</Link>)}</nav> }

function isActive(pathname: string, href: string) { return href === '/dashboard' ? pathname === href : pathname.startsWith(href) }
function getActiveHref(pathname: string, items: typeof navigation) { return items.filter(item => isActive(pathname, item.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href }
