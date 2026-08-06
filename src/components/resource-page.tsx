'use client'

import Link from 'next/link'
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Edit3, Plus, RefreshCw, Search, Sparkles, Trash2, X } from 'lucide-react'
import { apiRequest } from '@/lib/api-client'

type Relation = { endpoint: string; collectionKey: string; labelKey: string; secondaryKey?: string }
type Field = { name: string; label: string; type?: string; required?: boolean; options?: string[]; relation?: Relation; multiline?: boolean; hint?: string; visibleFor?: { field: string; values: string[] } }
type Row = Record<string, unknown> & { id: string }

export function ResourcePage({ title, description, endpoint, collectionKey, fields, columns, canDelete = true, canEdit = true, detailBase, emptyMessage }: {
  title: string; description?: string; endpoint: string; collectionKey: string; fields: Field[]; columns: string[]; canDelete?: boolean; canEdit?: boolean; detailBase?: string; emptyMessage?: string
}) {
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<Row | null>(null)
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [formValues, setFormValues] = useState<Record<string, string>>({})
  const [relations, setRelations] = useState<Record<string, Row[]>>({})
  const pageSize = 12

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const result = await apiRequest<Record<string, unknown>>(`${endpoint}?page=1&limit=100`)
      const data = result.data
      const list = Array.isArray(data) ? data : (data as Record<string, unknown> | undefined)?.[collectionKey]
      setRows(Array.isArray(list) ? list as Row[] : [])
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load data.') }
    finally { setLoading(false) }
  }, [endpoint, collectionKey])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const relationFields = fields.filter(field => field.relation)
    void Promise.all(relationFields.map(async field => {
      const relation = field.relation!
      const result = await apiRequest<Record<string, unknown>>(`${relation.endpoint}?page=1&limit=100`)
      const data = result.data
      const list = Array.isArray(data) ? data : (data as Record<string, unknown> | undefined)?.[relation.collectionKey]
      return [field.name, Array.isArray(list) ? list as Row[] : []] as const
    })).then(entries => setRelations(Object.fromEntries(entries))).catch(() => undefined)
  }, [fields])

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    const formElement = event.currentTarget
    const formData = new FormData(formElement)
    const hasFile = fields.some(field => field.type === 'file')
    const body = Object.fromEntries(fields.filter(field => isVisible(field, formValues)).map(field => [field.name, formData.get(field.name)]))
    try {
      await apiRequest(endpoint, { method: 'POST', body: hasFile ? formData : JSON.stringify(body) })
      formElement.reset(); setFormValues({}); setCreating(false); setNotice(`${singular(title)} created successfully.`); await load()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save.') }
    finally { setSaving(false) }
  }

  async function remove(id: string) {
    if (!window.confirm(`Delete this ${singular(title).toLowerCase()}? Related records may also be removed.`)) return
    try { await apiRequest(`${endpoint}/${id}`, { method: 'DELETE' }); setRows(current => current.filter(row => row.id !== id)); setNotice(`${singular(title)} deleted.`) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to delete.') }
  }

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return; setSaving(true); setError('')
    const form = new FormData(event.currentTarget)
    const body = Object.fromEntries(fields.filter(field => field.type !== 'file').map(field => [field.name, form.get(field.name)]))
    try { await apiRequest(`${endpoint}/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) }); setEditing(null); setNotice('Changes saved.'); await load() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update.') }
    finally { setSaving(false) }
  }

  const visible = useMemo(() => rows.filter(row => !query || columns.some(column => String(row[column] ?? '').toLowerCase().includes(query.toLowerCase()))), [rows, query, columns])
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize))
  const paged = visible.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => { setPage(1) }, [query])

  return <section className="space-y-6 pb-20 lg:pb-0">
    <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
      <div><p className="eyebrow">Workspace data</p><h1 className="page-title mt-2">{title}</h1><p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">{description || `Manage and organize your ${title.toLowerCase()} from one place.`}</p></div>
      <div className="flex gap-2">{fields.length > 0 && <button className="button-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New {singular(title)}</button>}<button aria-label={`Refresh ${title}`} className="icon-button border bg-[var(--surface)]" onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button></div>
    </header>

    <div className="surface-card overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 items-center gap-2 max-w-sm">
          <label className="relative block w-full">
            <span className="sr-only">Search {title}</span>
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
            <input value={query} onChange={event => setQuery(event.target.value)} placeholder={`Search ${title.toLowerCase()}…`} className="field !mt-0 pl-9" />
          </label>
          <button aria-label={`Refresh ${title}`} className="icon-button border bg-[var(--surface)] shrink-0" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p className="text-xs font-medium text-[var(--text-muted)]">{visible.length} {visible.length === 1 ? 'record' : 'records'}</p>
      </div>
      {error && <div role="alert" className="m-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><span>{error}</span><button className="font-semibold underline" onClick={() => void load()}>Retry</button></div>}
      {notice && <div role="status" className="m-4 flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"><span>{notice}</span><button aria-label="Dismiss" onClick={() => setNotice('')}><X className="h-4 w-4" /></button></div>}
      {loading ? <Skeleton /> : paged.length === 0 ? <Empty title={title} message={emptyMessage} onCreate={fields.length ? () => setCreating(true) : undefined} /> : <>
        <div className="max-h-[500px] overflow-y-auto">
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full">
              <thead className="sticky top-0 bg-[var(--surface-raised)] z-10">
                <tr>
                  {columns.map(column => <th scope="col" key={column} className="px-5 py-3 text-left text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">{humanize(column)}</th>)}
                  {(canDelete || canEdit) && <th scope="col" className="px-5 py-3 text-right text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {paged.map(row => <tr key={row.id} className="group transition hover:bg-[var(--surface-raised)]">{columns.map((column, index) => <td key={column} className="max-w-xs px-5 py-4 text-sm"><span className={index === 0 ? 'font-semibold text-[var(--foreground)]' : 'text-[var(--text-muted)]'}>{index === 0 && detailBase ? <Link className="hover:text-[var(--primary)]" href={`${detailBase}/${row.id}`}>{format(row[column])}</Link> : formatCell(column, row[column])}</span></td>)}{(canDelete || canEdit) && <td className="whitespace-nowrap px-5 py-3 text-right">{canEdit && <button aria-label="Edit" onClick={() => setEditing(row)} className="icon-button inline-grid"><Edit3 className="h-4 w-4" /></button>}{canDelete && <button aria-label="Delete" onClick={() => void remove(row.id)} className="icon-button inline-grid hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}</td>}</tr>)}
              </tbody>
            </table>
          </div>
          <div className="divide-y md:hidden">
            {paged.map(row => <article key={row.id} className="p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold">{detailBase ? <Link href={`${detailBase}/${row.id}`}>{format(row[columns[0]])}</Link> : format(row[columns[0]])}</p><div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">{columns.slice(1, 5).map(column => <div key={column}><p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">{humanize(column)}</p><div className="mt-1 truncate text-xs">{formatCell(column, row[column])}</div></div>)}</div></div><div className="flex">{canEdit && <button aria-label="Edit" className="icon-button" onClick={() => setEditing(row)}><Edit3 className="h-4 w-4" /></button>}{canDelete && <button aria-label="Delete" className="icon-button text-red-600" onClick={() => void remove(row.id)}><Trash2 className="h-4 w-4" /></button>}</div></div></article>)}
          </div>
        </div>
        {totalPages > 1 && <footer className="flex items-center justify-between border-t px-4 py-3"><p className="text-xs text-[var(--text-muted)]">Page {page} of {totalPages}</p><div className="flex gap-1"><button aria-label="Previous page" className="icon-button" disabled={page === 1} onClick={() => setPage(current => current - 1)}><ChevronLeft /></button><button aria-label="Next page" className="icon-button" disabled={page === totalPages} onClick={() => setPage(current => current + 1)}><ChevronRight /></button></div></footer>}
      </>}
    </div>

    {(creating || editing) && <div role="dialog" aria-modal="true" aria-labelledby="resource-form-title" className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={() => { setCreating(false); setEditing(null) }}><form onSubmit={editing ? update : create} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-2xl bg-[var(--surface)] shadow-2xl sm:rounded-2xl" onMouseDown={event => event.stopPropagation()}><header className="sticky top-0 z-10 flex items-center justify-between border-b bg-[var(--surface)] px-5 py-4"><div><p className="eyebrow">{editing ? 'Update record' : 'Create new'}</p><h2 id="resource-form-title" className="mt-1 text-lg font-bold">{editing ? `Edit ${singular(title)}` : `New ${singular(title)}`}</h2></div><button type="button" aria-label="Close" className="icon-button" onClick={() => { setCreating(false); setEditing(null) }}><X /></button></header><div className="grid gap-5 p-5 sm:grid-cols-2">{fields.filter(field => field.type !== 'file' || !editing).filter(field => isVisible(field, formValues)).map(field => <FieldControl key={field.name} field={field} defaultValue={editing?.[field.name]} relations={relations[field.name] || []} onValue={value => setFormValues(current => ({ ...current, [field.name]: value }))} />)}</div><footer className="sticky bottom-0 flex justify-end gap-2 border-t bg-[var(--surface)] px-5 py-4"><button type="button" className="button-secondary" onClick={() => { setCreating(false); setEditing(null) }}>Cancel</button><button disabled={saving} className="button-primary">{saving ? 'Saving…' : editing ? 'Save changes' : `Create ${singular(title)}`}</button></footer></form></div>}
  </section>
}

function FieldControl({ field, defaultValue, relations, onValue }: { field: Field; defaultValue: unknown; relations: Row[]; onValue: (value: string) => void }) {
  const common = { name: field.name, required: field.required, defaultValue: String(defaultValue ?? ''), onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => onValue(event.target.value), className: 'field' }
  return <label className={`${field.multiline ? 'sm:col-span-2' : ''} text-sm font-semibold`}>{field.label}{field.required && <span className="ml-1 text-red-500">*</span>}{field.relation ? <select {...common}><option value="">Select {field.label.toLowerCase()}</option>{relations.map(row => <option key={row.id} value={row.id}>{String(row[field.relation!.labelKey] || 'Unnamed')}{field.relation!.secondaryKey && row[field.relation!.secondaryKey] ? ` · ${row[field.relation!.secondaryKey]}` : ''}</option>)}</select> : field.options ? <select {...common}>{field.options.map(option => <option key={option} value={option}>{humanize(option)}</option>)}</select> : field.multiline ? <textarea {...common} rows={4} /> : <input {...common} type={field.type || 'text'} accept={field.type === 'file' ? '.pdf,.docx,.txt' : undefined} />}{field.hint && <span className="mt-1.5 block text-xs font-normal text-[var(--text-muted)]">{field.hint}</span>}</label>
}

function Skeleton() { return <div role="status" aria-label="Loading" className="space-y-1 p-4">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-14 animate-pulse rounded-xl bg-[var(--muted)]" />)}</div> }
function Empty({ title, message, onCreate }: { title: string; message?: string; onCreate?: () => void }) { return <div className="grid place-items-center px-5 py-20 text-center"><span className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]"><Sparkles /></span><h2 className="mt-5 text-lg font-bold">No {title.toLowerCase()} yet</h2><p className="mt-2 max-w-md text-sm leading-6 text-[var(--text-muted)]">{message || `Create your first ${singular(title).toLowerCase()} to get started.`}</p>{onCreate && <button className="button-primary mt-5" onClick={onCreate}><Plus className="h-4 w-4" /> Create {singular(title)}</button>}</div> }
function isVisible(field: Field, values: Record<string, string>) { const control = field.visibleFor ? values[field.visibleFor.field] : undefined; return !field.visibleFor || (!control ? field.visibleFor.values.includes('text') : field.visibleFor.values.includes(control)) }
function singular(title: string) { return title.endsWith('ies') ? `${title.slice(0, -3)}y` : title.replace(/s$/, '') }
function humanize(value: string) { return value.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase()) }
function format(value: unknown) { if (value == null || value === '') return '—'; if (typeof value === 'object') return JSON.stringify(value); return String(value) }
function formatCell(column: string, value: unknown) { const text = format(value); if (['status', 'lead_status', 'handling_mode', 'is_enabled', 'is_connected'].includes(column)) return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold capitalize text-slate-700">{humanize(text)}</span>; if (column.endsWith('_at') && value) { const date = new Date(String(value)); if (!Number.isNaN(date.valueOf())) return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) } return text }
