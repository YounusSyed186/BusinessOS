'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { RefreshCw, UserPlus } from 'lucide-react'
import { apiRequest } from '@/lib/api-client'

type Employee = {
  id: string
  email: string
  display_name?: string | null
  role: 'admin' | 'staff'
  status: 'invited' | 'active' | 'disabled'
  invited_at: string
}

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await apiRequest<{ data: Employee[] }>('/api/employees')
      setEmployees(result.data || [])
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load employees.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true); setError(''); setNotice('')
    const form = event.currentTarget
    const input = Object.fromEntries(new FormData(form))
    try {
      await apiRequest('/api/employees', { method: 'POST', body: JSON.stringify(input) })
      form.reset()
      setNotice('Invitation sent successfully.')
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Invitation failed.')
    } finally {
      setSaving(false)
    }
  }

  async function update(id: string, changes: Partial<Pick<Employee, 'role' | 'status'>>) {
    setError(''); setNotice('')
    try {
      await apiRequest('/api/employees', { method: 'PATCH', body: JSON.stringify({ id, ...changes }) })
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Employee update failed.')
    }
  }

  return <section className="space-y-7 pb-20 lg:pb-0">
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="eyebrow">Access control</p><h1 className="page-title mt-2">Employees</h1><p className="mt-2 text-sm text-[var(--text-muted)]">Invite staff and manage access to the shared workspace.</p></div><button className="button-secondary" onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh</button></header>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">{notice}</div>}
    <form onSubmit={invite} className="surface-card grid gap-4 p-5 md:grid-cols-[1fr_1fr_10rem_auto] md:items-end">
      <label className="text-sm font-semibold">Email<input required name="email" type="email" className="field" /></label>
      <label className="text-sm font-semibold">Display name<input name="display_name" className="field" /></label>
      <label className="text-sm font-semibold">Role<select name="role" className="field"><option value="staff">Staff</option><option value="admin">Admin</option></select></label>
      <button disabled={saving} className="button-primary"><UserPlus className="h-4 w-4" /> {saving ? 'Inviting…' : 'Invite'}</button>
    </form>
    <div className="surface-card overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b bg-[var(--surface-raised)] text-[var(--text-muted)]"><tr><th className="p-4">Employee</th><th className="p-4">Role</th><th className="p-4">Status</th></tr></thead><tbody>{employees.map(employee => <tr key={employee.id} className="border-b last:border-0"><td className="p-4"><p className="font-semibold">{employee.display_name || employee.email}</p>{employee.display_name && <p className="text-xs text-[var(--text-muted)]">{employee.email}</p>}</td><td className="p-4"><select value={employee.role} onChange={event => void update(employee.id, { role: event.target.value as Employee['role'] })} className="field !mt-0 !min-h-9 w-28"><option value="staff">Staff</option><option value="admin">Admin</option></select></td><td className="p-4"><select value={employee.status} disabled={employee.status === 'invited'} onChange={event => void update(employee.id, { status: event.target.value as 'active' | 'disabled' })} className="field !mt-0 !min-h-9 w-32"><option value="invited">Invited</option><option value="active">Active</option><option value="disabled">Disabled</option></select></td></tr>)}</tbody></table>{!loading && employees.length === 0 && <p className="p-8 text-center text-sm text-[var(--text-muted)]">No employees found.</p>}</div>
  </section>
}
