import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FamilyTree, Id, Person } from '@shared/model'
import { displayName, lifespan, notesForPerson } from '@shared/ops'
import { Avatar } from '../components/Avatar'
import { Icon } from '../components/Icon'
import { CARD_H, CARD_W, layoutFamily } from './layout'

interface View { x: number; y: number; k: number }
const MIN_K = 0.3
const MAX_K = 2

/** Cards show first name + surname; the full name is in the tooltip and side panel. */
function shortName(p: Person): string {
  const first = p.givenNames.trim().split(/\s+/)[0] ?? ''
  return [first, p.surname.trim()].filter(Boolean).join(' ') || displayName(p)
}


export function TreeCanvas({ tree, focusId, selectedId, onSelect, onAddParent, onContextMenu, onOpenNote, children }: {
  tree: FamilyTree
  focusId: Id
  selectedId?: Id
  onSelect: (id: Id) => void
  onAddParent: () => void
  /** Right-click on a person (personId) or on empty canvas (no personId), in window coordinates. */
  onContextMenu: (x: number, y: number, personId?: Id) => void
  onOpenNote: (noteId: Id) => void
  /** Overlays drawn above the canvas, such as the to-do list. */
  children?: React.ReactNode
}) {
  const layout = useMemo(() => layoutFamily(tree, focusId), [tree, focusId])
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 800, h: 600 })
  const [view, setView] = useState<View>({ x: 400, y: 300, k: 1 })
  const [animate, setAnimate] = useState(false)

  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  const glide = useCallback((next: View) => {
    setAnimate(true)
    setView(next)
    window.setTimeout(() => setAnimate(false), 360)
  }, [])

  /** Focus person centred horizontally; vertically the whole family if it fits, else the focus. */
  const centerOnFocus = useCallback((k = view.k) => {
    const b = layout.bounds
    const fitsTall = (b.maxY - b.minY) * k < size.h - 120
    const cy = fitsTall ? (b.minY + b.maxY) / 2 : layout.focusCenter.y
    glide({ k, x: size.w / 2 - layout.focusCenter.x * k, y: size.h / 2 - cy * k })
  }, [glide, layout.bounds, layout.focusCenter.x, layout.focusCenter.y, size.w, size.h, view.k])

  const fit = useCallback(() => {
    const b = layout.bounds
    const pad = 60
    const k = Math.max(MIN_K, Math.min(1.2, (size.w - pad * 2) / (b.maxX - b.minX), (size.h - pad * 2) / (b.maxY - b.minY)))
    glide({ k, x: size.w / 2 - ((b.minX + b.maxX) / 2) * k, y: size.h / 2 - ((b.minY + b.maxY) / 2) * k })
  }, [glide, layout.bounds, size.w, size.h])

  // Re-centre whenever the focus person changes or the window first gets a size.
  useEffect(() => {
    centerOnFocus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId, size.w > 0 && size.h > 0])

  const zoomAt = (factor: number, cx = size.w / 2, cy = size.h / 2) => {
    setView((v) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, v.k * factor))
      const f = k / v.k
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f }
    })
  }

  // Trackpad: two-finger scroll pans, pinch (or Ctrl/Cmd + wheel) zooms.
  useEffect(() => {
    const el = box.current!
    const onWheel = (e: WheelEvent) => {
      // Overlays such as the to-do list scroll themselves; only stop a pinch from zooming the page.
      if (e.target instanceof Element && e.target.closest('[data-own-scroll]')) {
        if (e.ctrlKey || e.metaKey) e.preventDefault()
        return
      }
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top)
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  })

  // Drag anywhere to pan. A short press without movement still counts as a click.
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    if (!d.moved) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    d.moved = true
    setView((v) => ({ ...v, x: d.vx + dx, y: d.vy + dy }))
  }
  const onPointerUp = () => {
    setTimeout(() => (drag.current = null))
  }
  const clicked = (fn: () => void) => () => {
    if (!drag.current?.moved) fn()
  }

  return (
    <div className={`tree-canvas ${drag.current?.moved ? 'dragging' : ''}`} ref={box}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu(e.clientX, e.clientY) }}>
      <div className={`tree-world ${animate ? 'animate' : ''}`} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        <svg className="tree-lines" width="1" height="1">
          {layout.lines.map((l, i) => (
            <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} className={l.kind === 'partner' ? 'line-partner' : 'line-family'} />
          ))}
        </svg>
        {layout.nodes.map((n) =>
          n.person ? (
            <button
              key={n.key}
              className={`person-card sex-${n.person.sex} role-${n.role} ${n.person.id === selectedId ? 'selected' : ''} ${n.person.isLiving ? '' : 'deceased'} ${n.person.id === tree.homePersonId ? 'is-home' : ''}`}
              style={{ transform: `translate(${n.x}px, ${n.y}px)`, width: CARD_W, height: CARD_H }}
              onClick={clicked(() => onSelect(n.person!.id))}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY, n.person!.id) }}
              title={`${displayName(n.person)} — click to centre the tree here`}
            >
              <Avatar tree={tree} person={n.person} className="avatar" />
              <span className="card-text">
                <span className="card-name">{shortName(n.person)}</span>
                <span className="card-dates">{lifespan(n.person) || ' '}</span>
              </span>
              {n.person.id === tree.homePersonId && <span className="home-badge" title="Home person"><Icon name="home" size={12} /></span>}
            </button>
          ) : (
            <button key={n.key} className="person-card placeholder"
              style={{ transform: `translate(${n.x}px, ${n.y}px)`, width: CARD_W, height: CARD_H }}
              onClick={clicked(onAddParent)}>
              <Icon name="plus" /> Add parent
            </button>
          )
        )}
        {layout.nodes.map((n) => {
          const notes = n.person ? notesForPerson(tree, n.person.id, false) : []
          if (!notes.length) return null
          return (
            <button key={`note-${n.key}`} className={`sticky note-${notes[0].color} ${notes.length > 1 ? 'stacked' : ''}`}
              style={{ transform: `translate(${n.x + CARD_W - 132}px, ${n.y - 30}px) rotate(-2deg)` }}
              title={notes.map((x) => `• ${x.text}`).join('\n')}
              onClick={clicked(() => onOpenNote(notes[0].id))}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onContextMenu(e.clientX, e.clientY, n.person!.id) }}>
              <span className="sticky-text">{notes[0].text}</span>
              {notes.length > 1 && <span className="sticky-count">+{notes.length - 1}</span>}
            </button>
          )
        })}
      </div>
      {children}

      <div className="canvas-controls" onPointerDown={(e) => e.stopPropagation()}>
        <button className="icon-btn" onClick={() => zoomAt(1 / 1.2)} title="Zoom out"><Icon name="zoomOut" /></button>
        <span className="zoom-label">{Math.round(view.k * 100)}%</span>
        <button className="icon-btn" onClick={() => zoomAt(1.2)} title="Zoom in"><Icon name="zoomIn" /></button>
        <span className="divider" />
        <button className="icon-btn" onClick={() => centerOnFocus(1)} title="Centre on selected person"><Icon name="target" /></button>
        <button className="btn btn-small" onClick={fit} title="Show the whole family view">Fit</button>
      </div>
      <div className="canvas-hint">Click someone to centre on them · drag to move · pinch or ⌘/Ctrl + scroll to zoom</div>
    </div>
  )
}
