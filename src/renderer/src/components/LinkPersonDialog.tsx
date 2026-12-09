import { useState } from 'react'
import type { FamilyTree, Id, Person } from '@shared/model'
import { displayName, lifespan, searchPeople } from '@shared/ops'
import { Modal } from './Modal'

export type LinkRole = 'parent' | 'child' | 'partner'

/** Connects two people who are both already in the tree, e.g. after importing a branch. */
export function LinkPersonDialog({ tree, anchor, onLink, onCancel }: {
  tree: FamilyTree
  anchor: Person
  onLink: (role: LinkRole, otherId: Id) => void
  onCancel: () => void
}) {
  const [role, setRole] = useState<LinkRole>('parent')
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<Id | null>(null)
  const options = searchPeople(tree, query).filter((p) => p.id !== anchor.id)
  const name = displayName(anchor)

  return (
    <Modal title={`Link someone to ${name}`} onClose={onCancel}
      footer={<>
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!chosen} onClick={() => chosen && onLink(role, chosen)}>Link</button>
      </>}>
      <div className="field">
        <span>The person you pick is {name}'s…</span>
        <div className="segmented">
          {(['parent', 'partner', 'child'] as const).map((r) => (
            <button key={r} type="button" className={role === r ? 'on' : ''} onClick={() => setRole(r)}>{r[0].toUpperCase() + r.slice(1)}</button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Find person</span>
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type a name or place" />
      </label>
      <ul className="pick-list">
        {options.length === 0 && <li className="empty">No one matches.</li>}
        {options.map((p) => (
          <li key={p.id}>
            <button className={chosen === p.id ? 'on' : ''} onClick={() => setChosen(p.id)} onDoubleClick={() => onLink(role, p.id)}>
              <span>{displayName(p)}</span>
              <small>{lifespan(p)}</small>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
