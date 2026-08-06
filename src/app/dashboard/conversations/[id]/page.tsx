'use client'

import Link from 'next/link'
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, Bot, CheckCheck, Copy, MoreHorizontal, RefreshCw, Send, Sparkles, UserRound } from 'lucide-react'
import { apiRequest } from '@/lib/api-client'

type Item = Record<string, unknown>

export default function ConversationPage({ params }: { params: { id: string } }) {
  const [messages, setMessages] = useState<Item[]>([])
  const [activity, setActivity] = useState<Item[]>([])
  const [conversation, setConversation] = useState<Item | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const load = useCallback(async () => { setLoading(true); setError(''); try { const [messageResult, activityResult, conversationResult] = await Promise.all([apiRequest<{ data: Item[] }>(`/api/conversations/${params.id}/messages`), apiRequest<{ data: Item[] }>(`/api/conversations/${params.id}/activity`), apiRequest<{ data: Item }>(`/api/conversations/${params.id}`)]); setMessages(messageResult.data || []); setActivity(activityResult.data || []); setConversation(conversationResult.data || null) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load conversation.') } finally { setLoading(false) } }, [params.id])
  useEffect(() => { void load() }, [load])
  const scrollToBottom = useCallback(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight
    }
  }, [])
  useEffect(() => {
    const timer = setTimeout(scrollToBottom, 50)
    return () => clearTimeout(timer)
  }, [messages.length, scrollToBottom])

  async function send(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setSending(true); setError(''); const form = new FormData(event.currentTarget); try { await apiRequest(`/api/conversations/${params.id}/messages`, { method: 'POST', body: JSON.stringify({ content: form.get('content'), message_type: 'text' }) }); event.currentTarget.reset(); await load() } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to send message.') } finally { setSending(false) } }
  async function changeMode(action: 'takeover' | 'assign-ai') { try { await apiRequest(`/api/conversations/${params.id}/${action}`, { method: 'POST' }); await load() } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to change handling mode.') } }

  const customerName = String((conversation?.customer as Item | undefined)?.name || 'Customer')

  return <section className="-mx-4 -my-6 flex h-[calc(100vh-4rem)] flex-col overflow-hidden bg-[var(--surface)] sm:-mx-6 lg:-mx-8 lg:-my-8">
    <header className="flex min-h-20 items-center gap-3 border-b px-4 sm:px-6"><Link aria-label="Back to inbox" href="/dashboard/conversations" className="icon-button"><ArrowLeft /></Link><span className="grid h-10 w-10 place-items-center rounded-full bg-indigo-100 text-indigo-700"><UserRound className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h1 className="truncate font-bold">{customerName}</h1><p className="flex items-center gap-1.5 text-xs text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live WhatsApp thread</p></div><div className="hidden gap-2 sm:flex"><button onClick={() => void changeMode('takeover')} className="button-secondary"><UserRound className="h-4 w-4" /> Take over</button><button onClick={() => void changeMode('assign-ai')} className="button-primary"><Bot className="h-4 w-4" /> Assign AI</button></div><button aria-label="Reload conversation" onClick={() => void load()} disabled={loading} className="icon-button"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button><button aria-label="More actions" className="icon-button"><MoreHorizontal /></button></header>
    {error && <div role="alert" className="mx-4 mt-4 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><span>{error}</span><button onClick={() => void load()}><RefreshCw className="h-4 w-4" /></button></div>}
    <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_19rem]">
      <div className="flex min-h-0 flex-col">
        <div ref={containerRef} className="flex-1 space-y-5 overflow-y-auto bg-[radial-gradient(circle_at_top,#eef2ff_0,transparent_38%)] px-4 py-6 sm:px-8">{loading ? <MessageSkeleton /> : messages.length === 0 ? <div className="grid min-h-72 place-items-center text-center"><div><span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--primary-soft)] text-[var(--primary)]"><MessageIcon /></span><h2 className="mt-4 font-bold">Start the conversation</h2><p className="mt-2 text-sm text-[var(--text-muted)]">Send a message or let the AI assistant respond to the next customer message.</p></div></div> : messages.map(message => { const outbound = message.direction === 'outbound'; return <article key={String(message.id)} className={`group flex gap-2 ${outbound ? 'justify-end' : 'justify-start'}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-xl ${outbound ? 'rounded-br-md bg-[var(--primary)] text-white' : 'rounded-bl-md border bg-white'}`}><p className="whitespace-pre-wrap text-sm leading-6">{String(message.content || '')}</p><footer className={`mt-2 flex items-center justify-end gap-2 text-[10px] ${outbound ? 'text-indigo-100' : 'text-[var(--text-muted)]'}`}><span className="capitalize">{String(message.sender_type || '')}</span>{outbound && <CheckCheck className="h-3.5 w-3.5" />}<button aria-label="Copy message" onClick={() => void navigator.clipboard.writeText(String(message.content || ''))} className="opacity-0 transition group-hover:opacity-100"><Copy className="h-3 w-3" /></button></footer></div></article> })}</div>
        <div className="border-t bg-[var(--surface)] p-3 sm:p-4"><div className="mb-3 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-xs text-violet-700"><Sparkles className="h-4 w-4" /><span className="font-semibold">AI grounded mode</span><span className="truncate text-violet-600">Responses require knowledge context.</span></div><form onSubmit={send} className="flex items-end gap-2"><label className="sr-only" htmlFor="message">Message</label><textarea id="message" name="content" required rows={1} className="field !mt-0 min-h-12 flex-1 resize-none py-3" placeholder="Write a message…" /><button aria-label="Send message" disabled={sending} className="grid h-12 w-12 place-items-center rounded-xl bg-[var(--primary)] text-white disabled:opacity-50">{sending ? <RefreshCw className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}</button></form></div>
      </div>
      <aside className="hidden overflow-y-auto border-l bg-[var(--surface-raised)] p-5 lg:block"><p className="eyebrow">Conversation context</p><div className="mt-5 rounded-xl border bg-white p-4"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-4 w-4" /></span><div><p className="text-sm font-bold">AI assistant</p><p className="text-xs text-emerald-700">Available</p></div></div></div><details open className="mt-5"><summary className="flex items-center justify-between cursor-pointer text-sm font-bold"><span>Activity timeline <span className="text-[var(--text-muted)]">({activity.length})</span></span><button aria-label="Reload activity log" onClick={(e) => { e.stopPropagation(); e.preventDefault(); void load() }} className="text-[var(--text-muted)] hover:text-[var(--primary)] transition-colors p-1 rounded hover:bg-slate-100" disabled={loading}><RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /></button></summary><div className="mt-4 max-h-[350px] overflow-y-auto pr-2"><ol className="space-y-4 border-l pl-4">{activity.length ? activity.map(item => <li key={String(item.id)} className="relative text-xs leading-5 text-[var(--text-muted)] before:absolute before:-left-[1.28rem] before:top-1 before:h-2 before:w-2 before:rounded-full before:bg-[var(--primary)]">{String(item.description || item.activity_type || '')}</li>) : <li className="text-xs text-[var(--text-muted)]">No activity yet.</li>}</ol></div></details></aside>
    </div>
  </section>
}

function MessageSkeleton() { return <div role="status" className="space-y-5"><div className="h-20 w-2/3 animate-pulse rounded-2xl bg-slate-200" /><div className="ml-auto h-16 w-1/2 animate-pulse rounded-2xl bg-indigo-200" /><div className="h-24 w-3/5 animate-pulse rounded-2xl bg-slate-200" /></div> }
function MessageIcon() { return <Sparkles className="h-6 w-6" /> }
