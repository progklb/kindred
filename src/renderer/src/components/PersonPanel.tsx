import type { FamilyTree, Id, LifeEvent, Partnership, PartnershipKind, Person } from '@shared/model'
import { formatEventDate } from '@shared/dates'
import { mediaUrl } from '@shared/media'
import { childrenOf, displayName, findPartnership, lifespan, mediaForPerson, parentsOf, partnersOf, siblingsOf, type RelativeRole } from '@shared/ops'
import { useState } from 'react'
import { Avatar } from './Avatar'
import { Icon } from './Icon'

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
  onAddPhotos: () => void
  onDropPhotos: (files: File[]) => void
  onOpenPhoto: (mediaId: Id) => void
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

export function PersonPanel({ tree, person, actions }: { tree: FamilyTree; person: Person; actions: PanelActions }) {
  const parents = parentsOf(tree, person.id)
  const partners = partnersOf(tree, person.id)
  const siblings = siblingsOf(tree, person.id)
  const children = childrenOf(tree, person.id)
  const relId = (parentId: Id, childId: Id) =>
    tree.relationships.find((r) => r.type === 'parent-child' && r.parentId === parentId && r.childId === childId)!.id
  const name = displayName(person)
  const photos = mediaForPerson(tree, person.id)
  const [dropping, setDropping] = useState(false)
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

  return (
    <aside className={`panel ${dropping ? 'dropping' : ''}`}
      onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false) }}
      onDrop={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        setDropping(false)
        actions.onDropPhotos([...e.dataTransfer.files])
      }}>
      {dropping && <div className="drop-hint">Drop photos to add them to {name}</div>}
      <div className="panel-head">
        <button className={`panel-avatar-btn sex-${person.sex}`} title={photos.length ? 'Open portrait' : 'Add a photo'}
          onClick={() => (person.portraitMediaId ? actions.onOpenPhoto(person.portraitMediaId) : actions.onAddPhotos())}>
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
      {person.notes && <p className="notes">{person.notes}</p>}

      <section className="photos">
        <div className="section-head">
          <h3>Photos</h3>
          <button className="add-link" onClick={actions.onAddPhotos}><Icon name="plus" size={14} /> Add photos</button>
        </div>
        {photos.length ? (
          <ul className="photo-grid">
            {photos.map((m) => (
              <li key={m.id}>
                <button onClick={() => actions.onOpenPhoto(m.id)} title={m.description || 'Open photo'} className={m.id === person.portraitMediaId ? 'is-portrait' : ''}>
                  <img src={mediaUrl(tree.id, m.file)} alt={m.description ?? ''} loading="lazy" draggable={false} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">No photos yet. Add some, or drag them onto this panel.</p>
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
  )
}
