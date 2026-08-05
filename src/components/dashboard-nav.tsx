'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const links = [
  ['Overview', '/dashboard'],
  ['Conversations', '/dashboard/conversations'],
  ['Customers', '/dashboard/customers'],
  ['Leads', '/dashboard/leads'],
  ['Appointments', '/dashboard/appointments'],
  ['Business', '/dashboard/business'],
  ['Services', '/dashboard/services'],
  ['AI Rules', '/dashboard/ai-rules'],
  ['AI Logs', '/dashboard/ai-logs'],
  ['AI Operations', '/dashboard/ai-operations'],
  ['Knowledge', '/dashboard/knowledge'],
  ['Settings', '/dashboard/settings'],
  ['Integrations', '/dashboard/integrations'],
]

export function DashboardNav() {
  const pathname = usePathname()
  return (
    <nav aria-label="Dashboard navigation" className="border-t border-gray-100 bg-white">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8">
        {links.map(([label, href]) => {
          const active = href === '/dashboard' ? pathname === href : pathname.startsWith(href)
          return (
            <Link key={href} href={href} className={`whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium ${active ? 'bg-primary-50 text-primary-700' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}>
              {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
