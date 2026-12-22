import type { DocumentItem, FamilyTree, Id, LifeEvent, MediaItem, Note, Partnership, PartnershipKind, Person } from '@shared/model'
import { NoteRow } from './TodoPanel'
import { formatEventDate } from '@shared/dates'
import { childrenOf, collectionsForPerson, documentsForPerson, notesForPerson, displayName, findPartnership, lifespan, mediaForPerson, mediaInCollection, portraitsFor, parentsOf, partnersOf, siblingsOf, type RelativeRole } from '@shared/ops'
import { useEffect, useRef, useState } from 'react'
import { Avatar } from './Avatar'
import { PhotoGrid } from './PhotoGrid'
import { Icon } from './Icon'
import { RichText } from './RichText'
import { DocumentList } from './DocumentViewer'
import { StoryReader } from './StoryReader'
import { readingMinutes } from '@shared/richtext'

const PARTNER_KINDS: { value: PartnershipKind; label: string }[] = [
  { value: 'marriage', label: 'Married' },
  { value: 'civil-partnership', label: 'Civil partners' },
  { value: 'partnership', label: 'Partners' },
  { value: 'unknown', label: 'Relationship' }
]

export interface PanelActions {
  onNavigate: (id: Id) => void
  onEdit: () => void
  onDelete: () => void
  onMakeHome: () => void
  onAddRelative: (role: RelativeRole) => void
  onLinkExisting: () => void
  onUnlink: (relationshipId: Id, description: string) => void
  onPartnershipKind: (relationshipId: Id, kind: PartnershipKind) => void
  onAddPhotos: (collectionId?: Id) => void
  onDropPhotos: (files: File[], collectionId?: Id) => void
  onOpenPhoto: (mediaId: Id, list: MediaItem[]) => void
  onNewCollection: () => void
  onAddNote: () => void
  onEditNote: (note: Note) => void
  onToggleNote: (note: Note) => void
  onAddDocuments: () => void
  onOpenDocument: (doc: DocumentItem) => void
}

function Fact({ label, value }: { label: string; value?: string }) {
  if (!value) return null
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function eventText(e?: LifeEvent) {
  return [formatEventDate(e), e?.place].filter(Boolean).join(', ')
}

function PersonChip({ person, onClick, onUnlink, extra }: { person: Person; onClick: () => void; onUnlink?: () => void; extra?: React.ReactNode }) {
  return (
    <li className={`chip sex-${person.sex}`}>
      <button className="chip-main" onClick={onClick} title="Go to this person">
        <span className="chip-name">{displayName(person)}</span>
        <span className="chip-dates">{lifespan(person)}</span>
      </button>
      {extra}
      {onUnlink && (
        <button className="icon-btn subtle" onClick={onUnlink} title="Remove this relationship (keeps both people)">
          <Icon name="unlink" size={15} />
        </button>
      )}
    </li>
  )
}

const WIDTH_KEY = 'kindred.panelWidth'
const DEFAULT_WIDTH = 320
const clampWidth = (w: number) => Math.round(Math.max(300, Math.min(w, 900, window.innerWidth - 560)))

/** The panel's width, dragged from its left edge and remembered between sessions. */
function usePanelWidth() {
  const [width, setWidth] = useState(() => clampWidth(Number(localStorage.getItem(WIDTH_KEY)) || DEFAULT_WIDTH))
  useEffect(() => localStorage.setItem(WIDTH_KEY, String(width)), [width])
  useEffect(() => {
    const onResize = () => setWidth((w) => clampWidth(w))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const handle = (
    <div className="panel-resize" role="separator" aria-orientation="vertical" aria-label="Resize the panel" tabIndex={0}
      aria-valuenow={width} title="Drag to resize · double-click to reset"
      onPointerDown={(e) => {
        e.preventDefault()
        const startX = e.clientX
        const startW = width
        const el = e.currentTarget
        el.setPointerCapture(e.pointerId)
        document.body.classList.add('resizing')
        const move = (ev: PointerEvent) => setWidth(clampWidth(startW + startX - ev.clientX))
        const up = () => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerup', up)
          document.body.classList.remove('resizing')
        }
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
      }}
      onDoubleClick={() => setWidth(clampWidth(DEFAULT_WIDTH))}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setWidth((w) => clampWidth(w + 40))
        if (e.key === 'ArrowRight') setWidth((w) => clampWidth(w - 40))
      }} />
  )
  return { width, handle }
}

/** Long stories show as a preview; the full text opens in a reading view. */
function Story({ tree, person, onEdit }: { tree: FamilyTree; person: Person; onEdit: () => void }) {
  const [reading, setReading] = useState(false)
  const text = person.notes!
  const long = text.length > 700 || text.split('\n').length > 12
  return (
    <section className={`notes ${long ? 'clamped' : ''}`}>
      <RichText text={text} />
      {long && (
        <button className="btn btn-small read-more" onClick={() => setReading(true)}>
          <Icon name="book" size={15} /> Read full story <span className="muted">· {readingMinutes(text)} min</span>
        </button>
      )}
      {reading && <StoryReader tree={tree} person={person} onClose={() => setReading(false)} onEdit={() => { setReading(false); onEdit() }} />}
    </section>
  )
}

export function PersonPanel({ tree, person, actions }: { tree: FamilyTree; person: Person; actions: PanelActions }) {
  const parents = parentsOf(tree, person.id)
  const partners = partnersOf(tree, person.id)
  const siblings = siblingsOf(tree, person.id)
  const children = childrenOf(tree, person.id)
  const relId = (parentId: Id, childId: Id) =>
    tree.relationships.find((r) => r.type === 'parent-child' && r.parentId === parentId && r.childId === childId)!.id
  const name = displayName(person)
  const photos = mediaForPerson(tree, person.id)
  const documents = documentsForPerson(tree, person.id)
  const portraits = portraitsFor(tree, person)
  const collections = collectionsForPerson(tree, person.id)
  const [filter, setFilter] = useState<'all' | 'portraits' | Id>('all')
  const filterCollection = collections.some((c) => c.id === filter) ? filter : undefined
  const shown = filter === 'portraits' ? portraits : filterCollection ? mediaInCollection(tree, filterCollection) : photos
  const [dropping, setDropping] = useState(false)

  // When a collection about this person is created, show it so new photos go straight in.
  const seen = useRef<{ personId: Id; ids: Set<Id> } | null>(null)
  useEffect(() => {
    const ids = new Set(collections.map((c) => c.id))
    const prev = seen.current
    if (prev && prev.personId === person.id) {
      const added = collections.find((c) => !prev.ids.has(c.id) && c.personIds.includes(person.id))
      if (added) setFilter(added.id)
    } else setFilter('all')
    seen.current = { personId: person.id, ids }
  }, [collections, person.id])
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')
  const { width, handle } = usePanelWidth()

  return (
    <>
    {handle}
    <aside className={`panel ${dropping ? 'dropping' : ''}`} style={{ width }}
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false) }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setDropping(false)
        actions.onDropPhotos([...e.dataTransfer.files], filterCollection)
      }}>
      {dropping && <div className="drop-hint">Drop photos or documents to add them to {name}</div>}
      <div className="panel-head">
        <button className={`panel-avatar-btn sex-${person.sex}`} title={portraits.length ? 'Open portraits' : 'Add a photo'}
          onClick={() => (portraits.length ? actions.onOpenPhoto(portraits[0].id, portraits) : actions.onAddPhotos())}>
          <Avatar tree={tree} person={person} className="panel-avatar" />
        </button>
        <div>
          <h2 className="panel-name">{name}</h2>
          <div className="panel-sub">
            {person.nickname && <span>“{person.nickname}” · </span>}
            {lifespan(person) || (person.isLiving ? 'Living' : 'Deceased')}
          </div>
        </div>
      </div>

      <div className="panel-actions">
        <button className="btn btn-primary" onClick={actions.onEdit}><Icon name="edit" size={16} /> Edit</button>
        {tree.homePersonId !== person.id && (
          <button className="btn" onClick={actions.onMakeHome} title="Open the tree on this person"><Icon name="home" size={16} /> Make home</button>
        )}
        <button className="icon-btn danger" onClick={actions.onDelete} title="Delete this person"><Icon name="trash" /></button>
      </div>

      <dl className="facts">
        <Fact label="Born" value={eventText(person.birth)} />
        <Fact label="Died" value={person.isLiving ? undefined : eventText(person.death) || 'Date unknown'} />
        <Fact label="Birth surname" value={person.birthSurname} />
      </dl>
      {person.notes && <Story tree={tree} person={person} onEdit={actions.onEdit} />}

      <section className="todos">
        <div className="section-head">
          <h3>To-do</h3>
          <button className="add-link" onClick={actions.onAddNote}><Icon name="plus" size={14} /> Add note</button>
        </div>
        {notesForPerson(tree, person.id).length > 0 && (
          <ul className="note-list">
            {notesForPerson(tree, person.id).map((n) => (
              <NoteRow key={n.id} tree={tree} note={n} onToggle={() => actions.onToggleNote(n)} onEdit={() => actions.onEditNote(n)} />
            ))}
          </ul>
        )}
      </section>

      <section className="documents">
        <div className="section-head">
          <h3>Documents</h3>
          <button className="add-link" onClick={actions.onAddDocuments} title="Attach PDFs or other documents about this person"><Icon name="plus" size={14} /> Add</button>
        </div>
        {documents.length > 0
          ? <DocumentList tree={tree} docs={documents} onOpen={actions.onOpenDocument} />
          : <p className="hint empty-hint">Attach PDFs such as saved web pages, certificates or reports. Tip: to save a web page, print it and choose Save as PDF.</p>}
      </section>

      <section className="photos">
        <div className="section-head">
          <h3>Photos</h3>
          <div className="row tight">
            <button className="add-link" onClick={() => actions.onAddPhotos(filterCollection)}><Icon name="plus" size={14} /> Add</button>
            <button className="add-link" onClick={actions.onNewCollection} title={`New collection about ${name}`}><Icon name="album" size={14} /> New collection</button>
          </div>
        </div>
        {(photos.length > 0 || collections.length > 0) && (
          <div className="filter-chips">
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All {photos.length}</button>
            {portraits.length > 0 && <button className={filter === 'portraits' ? 'on' : ''} onClick={() => setFilter('portraits')}><Icon name="star" size={12} /> Portraits {portraits.length}</button>}
            {collections.map((c) => (
              <button key={c.id} className={filter === c.id ? 'on' : ''} onClick={() => setFilter(c.id)} title={c.description}>
                {c.name} {mediaInCollection(tree, c.id).length}
              </button>
            ))}
          </div>
        )}
        {shown.length ? (
          <PhotoGrid tree={tree} photos={shown} portraitIds={person.portraitMediaIds} onOpen={(id) => actions.onOpenPhoto(id, shown)} />
        ) : (
          <p className="muted small">
            {filterCollection ? 'No photos in this collection yet. Add some, or drag them here.' : 'No photos yet. Add some, or drag them onto this panel. The first one becomes the portrait.'}
          </p>
        )}
      </section>

      <section className="family">
        <h3>Family</h3>

        <div className="family-group">
          <h4>Parents</h4>
          <ul>
            {parents.map((p) => (
              <PersonChip key={p.id} person={p} onClick={() => actions.onNavigate(p.id)}
                onUnlink={() => actions.onUnlink(relId(p.id, person.id), `${displayName(p)} as a parent of ${name}`)} />
            ))}
          </ul>
          {parents.length < 2 && <button className="add-link" onClick={() => actions.onAddRelative('parent')}><Icon name="plus" size={14} /> Add parent</button>}
        </div>

        <div className="family-group">
          <h4>Partners</h4>
          <ul>
            {partners.map((p) => {
              const rel = findPartnership(tree, person.id, p.id) as Partnership
              return (
                <PersonChip key={p.id} person={p} onClick={() => actions.onNavigate(p.id)}
                  onUnlink={() => actions.onUnlink(rel.id, `the partnership between ${name} and ${displayName(p)}`)}
                  extra={
                    <select className="kind-select" value={rel.kind} title="Type of relationship"
                      onChange={(e) => actions.onPartnershipKind(rel.id, e.target.value as PartnershipKind)}>
                      {PARTNER_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                    </select>
                  } />
              )
            })}
          </ul>
          <button className="add-link" onClick={() => actions.onAddRelative('partner')}><Icon name="plus" size={14} /> Add partner</button>
        </div>

        <div className="family-group">
          <h4>Children</h4>
          <ul>
            {children.map((c) => (
              <PersonChip key={c.id} person={c} onClick={() => actions.onNavigate(c.id)}
                onUnlink={() => actions.onUnlink(relId(person.id, c.id), `${name} as a parent of ${displayName(c)}`)} />
            ))}
          </ul>
          <button className="add-link" onClick={() => actions.onAddRelative('child')}><Icon name="plus" size={14} /> Add child</button>
        </div>

        <div className="family-group">
          <h4>Siblings</h4>
          <ul>
            {siblings.map((s) => <PersonChip key={s.id} person={s} onClick={() => actions.onNavigate(s.id)} />)}
          </ul>
          <button className="add-link" disabled={!parents.length} title={parents.length ? '' : 'Add a parent first, so siblings share them'}
            onClick={() => actions.onAddRelative('sibling')}>
            <Icon name="plus" size={14} /> Add sibling
          </button>
        </div>

        <button className="btn btn-small link-existing" onClick={actions.onLinkExisting}>Link someone already in this tree…</button>
      </section>
    </aside>
    </>
  )
}
