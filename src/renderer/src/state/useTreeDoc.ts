import { useCallback, useEffect, useRef, useState } from 'react'
import type { FamilyTree } from '@shared/model'
import { api } from '../api'

export type SaveStatus = 'saved' | 'saving' | 'error'

const HISTORY_LIMIT = 100
const SAVE_DELAY_MS = 400

/**
 * Holds the open tree with undo/redo history and saves it automatically.
 * Components change the tree only through `apply`, passing a function from
 * src/shared/ops.ts. If that function throws (e.g. an impossible relationship)
 * the error reaches the caller and nothing changes.
 */
export function useTreeDoc(initial: FamilyTree) {
  const [hist, setHist] = useState({ past: [] as FamilyTree[], present: initial, future: [] as FamilyTree[] })
  const [status, setStatus] = useState<SaveStatus>('saved')
  const presentRef = useRef(initial)
  presentRef.current = hist.present

  const apply = useCallback((fn: (t: FamilyTree) => FamilyTree) => {
    const next = fn(presentRef.current)
    if (next === presentRef.current) return
    presentRef.current = next
    setHist((h) => ({ past: [...h.past.slice(-HISTORY_LIMIT + 1), h.present], present: next, future: [] }))
  }, [])

  const undo = useCallback(() => {
    setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h))
  }, [])
  const redo = useCallback(() => {
    setHist((h) => (h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h))
  }, [])

  // Autosave shortly after each change; flush any pending save when closing.
  const first = useRef(true)
  const pending = useRef<FamilyTree | null>(null)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    pending.current = hist.present
    setStatus('saving')
    const t = setTimeout(() => {
      const tree = pending.current
      pending.current = null
      if (!tree) return
      api.saveTree(tree).then(() => setStatus('saved'), (err) => {
        console.error(err)
        setStatus('error')
      })
    }, SAVE_DELAY_MS)
    return () => clearTimeout(t)
  }, [hist.present])

  useEffect(() => {
    const flush = () => {
      if (pending.current) api.saveTree(pending.current)
    }
    window.addEventListener('beforeunload', flush)
    return () => {
      window.removeEventListener('beforeunload', flush)
      flush()
    }
  }, [])

  return {
    tree: hist.present,
    apply,
    undo,
    redo,
    canUndo: hist.past.length > 0,
    canRedo: hist.future.length > 0,
    status
  }
}
