"use client"
import { useEffect, useMemo, useState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { getSupabaseClient } from '../../lib/supabaseClient'
import { trackPageView } from '../../lib/analytics'
import { format } from 'date-fns'
import clsx from 'clsx'

type Item = {
  id: string
  order_index: number
  title: string
  type: 'song' | 'speech' | 'reading' | 'announcement'
  language: 'si' | 'en'
  content: string
  text_align?: 'left' | 'center' | 'justify'
  two_columns?: boolean
  content_left?: string | null
  content_right?: string | null
}

function LivePageContent() {
  const searchParams = useSearchParams()
  const preselectedItemId = searchParams.get('itemId')
  
  const [item, setItem] = useState<Item | null>(null)
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [fontSize, setFontSize] = useState<'s' | 'm' | 'l'>('m')
  const shouldReduceMotion = useReducedMotion()

  const classSize = useMemo(() => ({ s: 'text-base', m: 'text-lg', l: 'text-xl sm:text-2xl' })[fontSize], [fontSize])

  function renderContent(text: string) {
    // Simple Markdown: **bold**, *italic*
    let html = text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
    return html
  }

  useEffect(() => { if (typeof window !== 'undefined') localStorage.setItem('fontSize', fontSize) }, [fontSize])
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const f = localStorage.getItem('fontSize') as 's' | 'm' | 'l' | null
      if (f) setFontSize(f)
    }
    // Track page view
    trackPageView('/live')
  }, [])

  async function fetchCurrent() {
    const supabase = getSupabaseClient()
    
    // If itemId is specified in query params, fetch that specific item
    if (preselectedItemId) {
      const { data: it } = await supabase.from('items').select('*').eq('id', preselectedItemId).single()
      if (it) {
        setItem(it)
        try { if (typeof window !== 'undefined') localStorage.setItem('lastItem', JSON.stringify(it)) } catch {}
      }
      return
    }
    
    // Otherwise, fetch the current live item from show_state
    const { data: state, error: stateErr } = await supabase.from('show_state').select('*').eq('id', 1).single()
    if (stateErr) return
    if (state?.updated_at) setUpdatedAt(state.updated_at)
    if (state?.current_item_id) {
      const { data: it } = await getSupabaseClient().from('items').select('*').eq('id', state.current_item_id).single()
      if (it) {
        setItem(it)
        try { if (typeof window !== 'undefined') localStorage.setItem('lastItem', JSON.stringify(it)) } catch {}
      }
    }
  }

  useEffect(() => {
    // Restore cached item quickly
    try {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem('lastItem')
        if (cached) setItem(JSON.parse(cached))
      }
    } catch {}

    fetchCurrent()

    // Only subscribe to realtime updates if NOT viewing a preselected item
    if (preselectedItemId) {
      return
    }

    const channel = getSupabaseClient()
      .channel('public:show_state')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'show_state', filter: 'id=eq.1' },
        (payload) => {
          fetchCurrent()
        }
      )
      .subscribe()

    return () => { getSupabaseClient().removeChannel(channel) }
  }, [preselectedItemId])

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Live Now</h1>
          {updatedAt && (
            <p className="text-xs text-slate-400">Last updated: {format(new Date(updatedAt), 'PPpp')}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-300">Font</label>
          <select value={fontSize} onChange={(e) => setFontSize(e.target.value as any)} className="rounded bg-white/10 px-2 py-1">
            <option value="s">S</option>
            <option value="m">M</option>
            <option value="l">L</option>
          </select>
        </div>
      </header>
      <section className={clsx('rounded-xl p-5 bg-slate-900/70 shadow-glow', classSize)}>
        <AnimatePresence mode="popLayout">
          {item ? (
            <motion.div
              key={item.id}
              initial={shouldReduceMotion ? undefined : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
            >
              <h2
                className={clsx('text-brand-gold font-bold text-2xl mb-3', {
                  'text-left': item.text_align === 'left' || !item.text_align,
                  'text-center': item.text_align === 'center',
                  'text-justify': item.text_align === 'justify',
                })}
              >
                <motion.span
                  initial={shouldReduceMotion ? undefined : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                >
                  {item.title}
                </motion.span>
              </h2>
              <article
                className={clsx('whitespace-pre-wrap leading-relaxed tracking-wide text-slate-100', {
                  'text-left': item.text_align === 'left' || !item.text_align,
                  'text-center': item.text_align === 'center',
                  'text-justify': item.text_align === 'justify',
                })}
              >
                <motion.div
                  initial={shouldReduceMotion ? undefined : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.35, ease: 'easeOut', delay: shouldReduceMotion ? 0 : 0.05 }}
                >
                  {item.type === 'song' && item.two_columns && (item.content_left != null || item.content_right != null) ? (
                    <div className="song-manual-columns">
                      <div dangerouslySetInnerHTML={{ __html: renderContent(item.content_left || '') }} />
                      <div dangerouslySetInnerHTML={{ __html: renderContent(item.content_right || '') }} />
                    </div>
                  ) : (
                    <div
                      className={item.type === 'song' && item.two_columns ? 'song-two-columns' : undefined}
                      dangerouslySetInnerHTML={{ __html: renderContent(item.content) }}
                    />
                  )}
                </motion.div>
              </article>
            </motion.div>
          ) : (
            <p className="text-slate-400">
              <motion.span
                key="waiting"
                initial={shouldReduceMotion ? undefined : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={shouldReduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                Waiting for the show to start…
              </motion.span>
            </p>
          )}
        </AnimatePresence>
      </section>
    </div>
  )
}

export default function LivePage() {
  return (
    <Suspense fallback={<p className="text-center text-slate-400">Loading…</p>}>
      <LivePageContent />
    </Suspense>
  )
}
