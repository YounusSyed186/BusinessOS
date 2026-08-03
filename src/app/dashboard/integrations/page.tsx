'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { Activity, CheckCircle2, ExternalLink, MessageCircle, PlugZap, RefreshCw, ShieldCheck, Sparkles, X, Zap } from 'lucide-react'
import { apiRequest } from '@/lib/api-client'

type Integration = { id: string; provider: 'meta' | 'twilio'; is_enabled: boolean; is_connected: boolean; configured: boolean; updated_at: string }
const catalog = [
  { provider: 'meta' as const, name: 'Meta WhatsApp', description: 'Connect the official WhatsApp Cloud API for business messaging.', icon: MessageCircle, color: 'bg-emerald-50 text-emerald-700' },
  { provider: 'twilio' as const, name: 'Twilio', description: 'Send and receive WhatsApp messages through your Twilio account.', icon: Zap, color: 'bg-red-50 text-red-600' },
  { provider: 'gemini', name: 'Gemini Embeddings', description: 'Power semantic retrieval across your knowledge sources.', icon: Sparkles, color: 'bg-blue-50 text-blue-600', managed: true },
  { provider: 'groq', name: 'Groq AI', description: 'Generate fast, grounded responses for customer conversations.', icon: Activity, color: 'bg-orange-50 text-orange-600', managed: true },
]

export default function IntegrationsPage() {
  const [items, setItems] = useState<Integration[]>([])
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState<'meta' | 'twilio' | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const load = useCallback(async () => { setLoading(true); try { const result = await apiRequest<{ data: Integration[] }>('/api/integrations'); setItems(result.data || []) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load integrations.') } finally { setLoading(false) } }, [])
  useEffect(() => { void load() }, [load])

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!active) return; setSaving(true); setError('')
    const config = Object.fromEntries(new FormData(event.currentTarget))
    try { await apiRequest('/api/integrations', { method: 'POST', body: JSON.stringify({ provider: active, config, is_enabled: true }) }); setActive(null); await load() }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Connection could not be saved.') }
    finally { setSaving(false) }
  }

  return <section className="space-y-7 pb-20 lg:pb-0">
    <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end"><div><p className="eyebrow">Connected ecosystem</p><h1 className="page-title mt-2">Integrations</h1><p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)]">Connect the channels and AI services that power your customer operations.</p></div><button className="button-secondary" onClick={() => void load()}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh status</button></header>
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{catalog.map(entry => { const integration = items.find(item => item.provider === entry.provider); const connected = entry.managed || integration?.is_connected; return <article key={entry.provider} className="surface-card flex flex-col p-5"><div className="flex items-start justify-between"><span className={`grid h-12 w-12 place-items-center rounded-2xl ${entry.color}`}><entry.icon className="h-6 w-6" /></span><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}><span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500' : 'bg-slate-400'}`} />{connected ? 'Connected' : 'Not connected'}</span></div><h2 className="mt-5 font-bold">{entry.name}</h2><p className="mt-2 flex-1 text-sm leading-6 text-[var(--text-muted)]">{entry.description}</p><div className="mt-5 flex items-center justify-between border-t pt-4"><span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">{connected ? <><ShieldCheck className="h-4 w-4 text-emerald-600" /> Configuration available</> : 'Setup required'}</span>{entry.managed ? <span className="text-xs font-semibold text-[var(--primary)]">Environment managed</span> : <button className={connected ? 'button-secondary !min-h-9 !px-3' : 'button-primary !min-h-9 !px-3'} onClick={() => setActive(entry.provider as 'meta' | 'twilio')}>{connected ? 'Update' : 'Connect'} <ExternalLink className="h-3.5 w-3.5" /></button>}</div></article> })}</div>
    <aside className="surface-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]"><PlugZap /></span><div className="flex-1"><h2 className="font-bold">Integration health</h2><p className="mt-1 text-sm text-[var(--text-muted)]">Credentials are redacted from API responses. Rotate provider secrets regularly and verify webhook delivery after every configuration change.</p></div><span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-5 w-5" /> Secrets protected in responses</span></aside>
    {active && <div role="dialog" aria-modal="true" aria-labelledby="integration-title" className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={() => setActive(null)}><form onSubmit={connect} className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-[var(--surface)] shadow-2xl sm:rounded-2xl" onMouseDown={event => event.stopPropagation()}><header className="flex items-center justify-between border-b p-5"><div><p className="eyebrow">Secure connection</p><h2 id="integration-title" className="mt-1 text-lg font-bold">Connect {active === 'meta' ? 'Meta WhatsApp' : 'Twilio'}</h2></div><button type="button" aria-label="Close" className="icon-button" onClick={() => setActive(null)}><X /></button></header><div className="grid gap-4 p-5 sm:grid-cols-2">{(active === 'meta' ? [['app_id','App ID'],['app_secret','App secret'],['verify_token','Verify token'],['access_token','Access token'],['phone_number_id','Phone number ID'],['waba_id','Business account ID']] : [['account_sid','Account SID'],['auth_token','Auth token'],['whatsapp_number','WhatsApp number']]).map(([name,label]) => <label key={name} className="text-sm font-semibold">{label}<input name={name} required type={name.includes('secret') || name.includes('token') ? 'password' : 'text'} autoComplete="off" className="field" /></label>)}</div><div className="mx-5 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">Saving configuration marks the integration enabled. Verify it with a sandbox message before using it with customers.</div><footer className="mt-5 flex justify-end gap-2 border-t p-5"><button type="button" className="button-secondary" onClick={() => setActive(null)}>Cancel</button><button disabled={saving} className="button-primary">{saving ? 'Connecting…' : 'Save connection'}</button></footer></form></div>}
  </section>
}
