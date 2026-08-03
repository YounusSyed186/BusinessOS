'use client'

import { FormEvent, useEffect, useState } from 'react'
import { apiRequest } from '@/lib/api-client'

type Values = Record<string, string | number | boolean>

export default function SettingsPage() {
  const [profile, setProfile] = useState<Values>({})
  const [settings, setSettings] = useState<Values>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      apiRequest<{ data?: Values }>('/api/business/profile'),
      apiRequest<{ data?: Values }>('/api/business/settings'),
    ]).then(([profileResult, settingsResult]) => {
      if (!active) return
      setProfile(profileResult.data || {})
      setSettings(settingsResult.data || {})
    }).catch(cause => active && setError(cause instanceof Error ? cause.message : 'Unable to load settings.'))
      .finally(() => active && setLoading(false))
    return () => { active = false }
  }, [])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await Promise.all([
        apiRequest('/api/business/profile', { method: 'POST', body: JSON.stringify(profile) }),
        apiRequest('/api/business/settings', { method: 'POST', body: JSON.stringify(settings) }),
      ])
      setNotice('Settings saved successfully.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save settings.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="mx-auto max-w-5xl px-4 text-gray-500">Loading settings…</p>

  return (
    <form onSubmit={save} className="mx-auto max-w-5xl space-y-6 px-4">
      <h2 className="text-2xl font-bold">Business settings</h2>
      {error && <div role="alert" className="rounded bg-red-50 p-3 text-red-700">{error}</div>}
      {notice && <div role="status" className="rounded bg-green-50 p-3 text-green-700">{notice}</div>}
      <fieldset className="grid gap-4 rounded-lg bg-white p-6 shadow sm:grid-cols-2">
        <legend className="px-2 font-semibold">Profile</legend>
        {[
          ['business_name', 'Business name', 'text'],
          ['business_email', 'Business email', 'email'],
          ['business_phone', 'Business phone', 'tel'],
          ['website', 'Website', 'url'],
          ['business_address', 'Address', 'text'],
          ['timezone', 'Timezone', 'text'],
          ['business_description', 'Description', 'text'],
        ].map(([name, label, type]) => <Field key={name} name={name} label={label} type={type} values={profile} setValues={setProfile} />)}
      </fieldset>
      <fieldset className="grid gap-4 rounded-lg bg-white p-6 shadow sm:grid-cols-2">
        <legend className="px-2 font-semibold">AI assistant</legend>
        <Field name="ai_name" label="Assistant name" type="text" values={settings} setValues={setSettings} />
        <Field name="ai_language" label="Language" type="text" values={settings} setValues={setSettings} />
        <Field name="ai_personality" label="Personality" type="text" values={settings} setValues={setSettings} />
        <Field name="ai_response_style" label="Response style" type="text" values={settings} setValues={setSettings} />
        <Field name="confidence_threshold" label="Confidence threshold" type="number" values={settings} setValues={setSettings} />
        {['ai_enabled', 'auto_handoff_enabled', 'business_hours_enabled'].map(name => (
          <label key={name} className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={Boolean(settings[name])} onChange={event => setSettings(current => ({ ...current, [name]: event.target.checked }))} />
            {name.replaceAll('_', ' ')}
          </label>
        ))}
      </fieldset>
      <button disabled={saving} className="rounded-md bg-primary-600 px-5 py-2 text-white disabled:opacity-50">{saving ? 'Saving…' : 'Save settings'}</button>
    </form>
  )
}

function Field({ name, label, type, values, setValues }: { name: string; label: string; type: string; values: Values; setValues: React.Dispatch<React.SetStateAction<Values>> }) {
  return <label className="text-sm font-medium text-gray-700">{label}<input required={name === 'business_name' || name === 'timezone'} name={name} type={type} step={type === 'number' ? '0.05' : undefined} min={type === 'number' ? 0 : undefined} max={type === 'number' ? 1 : undefined} value={String(values[name] ?? '')} onChange={event => setValues(current => ({ ...current, [name]: type === 'number' ? Number(event.target.value) : event.target.value }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label>
}
