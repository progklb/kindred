import { useEffect, type ReactNode } from 'react'
import { Icon } from './Icon'

/** Open modals, newest last, so Escape only closes the one on top. */
const stack: symbol[] = []

export function Modal({ title, onClose, children, footer, width = 520, tall = false }: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: number
  /** Fill the window's height, e.g. for reading. */
  tall?: boolean
}) {
  useEffect(() => {
    const me = Symbol('modal')
    stack.push(me)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && stack[stack.length - 1] === me && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(me), 1)
    }
  }, [onClose])

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal aria-label={title} style={{ width, height: tall ? 'calc(100vh - 60px)' : undefined }}>
        <header className="modal-header">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </div>
  )
}
