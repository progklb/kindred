/**
 * App-wide helpers for toasts and simple dialogs, so any component can call
 * `const ui = useUi(); if (await ui.confirm({...})) ...` without its own modal state.
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Modal } from './Modal'

type ToastKind = 'info' | 'success' | 'error'
interface Toast { id: number; message: string; kind: ToastKind }

interface ConfirmOpts { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean }
interface PromptOpts { title: string; label: string; initial?: string; confirmLabel?: string; placeholder?: string }

interface UiApi {
  toast: (message: string, kind?: ToastKind) => void
  confirm: (opts: ConfirmOpts) => Promise<boolean>
  prompt: (opts: PromptOpts) => Promise<string | null>
}

const Ctx = createContext<UiApi | null>(null)

export function useUi(): UiApi {
  const ui = useContext(Ctx)
  if (!ui) throw new Error('useUi must be used inside <UiProvider>')
  return ui
}

type Dialog =
  | { type: 'confirm'; opts: ConfirmOpts; resolve: (v: boolean) => void }
  | { type: 'prompt'; opts: PromptOpts; resolve: (v: string | null) => void }

export function UiProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [text, setText] = useState('')
  const seq = useRef(0)

  const toast = useCallback((message: string, kind: ToastKind = 'info') => {
    const id = ++seq.current
    setToasts((t) => [...t, { id, message, kind }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 6000 : 3500)
  }, [])

  const confirm = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ type: 'confirm', opts, resolve })), [])
  const prompt = useCallback((opts: PromptOpts) => new Promise<string | null>((resolve) => {
    setText(opts.initial ?? '')
    setDialog({ type: 'prompt', opts, resolve })
  }), [])

  const close = (value: boolean | string | null) => {
    if (!dialog) return
    if (dialog.type === 'confirm') dialog.resolve(value as boolean)
    else dialog.resolve(value as string | null)
    setDialog(null)
  }

  return (
    <Ctx.Provider value={{ toast, confirm, prompt }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast toast-${t.kind}`}>{t.message}</div>)}
      </div>
      {dialog?.type === 'confirm' && (
        <Modal title={dialog.opts.title} onClose={() => close(false)} width={440}
          footer={<>
            <button className="btn" onClick={() => close(false)}>Cancel</button>
            <button className={`btn ${dialog.opts.danger ? 'btn-danger' : 'btn-primary'}`} autoFocus onClick={() => close(true)}>
              {dialog.opts.confirmLabel ?? 'OK'}
            </button>
          </>}>
          <div className="dialog-message">{dialog.opts.message}</div>
        </Modal>
      )}
      {dialog?.type === 'prompt' && (
        <Modal title={dialog.opts.title} onClose={() => close(null)} width={440}
          footer={<>
            <button className="btn" onClick={() => close(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={!text.trim()} onClick={() => close(text.trim())}>{dialog.opts.confirmLabel ?? 'Save'}</button>
          </>}>
          <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) close(text.trim()) }}>
            <label className="field">
              <span>{dialog.opts.label}</span>
              <input autoFocus value={text} placeholder={dialog.opts.placeholder} onChange={(e) => setText(e.target.value)} />
            </label>
          </form>
        </Modal>
      )}
    </Ctx.Provider>
  )
}
