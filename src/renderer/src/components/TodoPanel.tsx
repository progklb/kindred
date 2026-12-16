import { useState } from 'react'
import type { FamilyTree, Id, Note } from '@shared/model'
import { displayName, personById, sortedNotes } from '@shared/ops'
import { Icon } from './Icon'

/** One note as a row with a tick box. Shared by the to-do list and the person panel. */
export function NoteRow({ tree, note, showPerson, onToggle, onEdit, onGoTo }: {
  tree: FamilyTree
  note: Note
  showPerson?: boolean
  onToggle: () => void
  onEdit: () => void
  onGoTo?: (personId: Id) => void
}) {
  const person = personById(tree, note.personId)
  return (
    <li className={`note-row note-${note.color} ${note.done ? 'done' : ''}`}>
      <button className="tick" role="checkbox" aria-checked={note.done} title={note.done ? 'Mark as not done' : 'Mark as done'} onClick={onToggle}>
        {note.done && <Icon name="check" size={13} />}
      </button>
      <div className="note-body">
        <button className="note-main" onClick={onEdit} title="Edit note">{note.text}</button>
        {showPerson && (person
          ? <button className="link note-person" onClick={() => onGoTo?.(person.id)}>{displayName(person)}</button>
          : <span className="note-person muted">General</span>)}
      </div>
    </li>
  )
}

/** The to-do list floating over the tree: every note, open ones first. */
export function TodoPanel({ tree, onToggle, onEdit, onAdd, onGoTo, onClose }: {
  tree: FamilyTree
  onToggle: (note: Note) => void
  onEdit: (note: Note) => void
  onAdd: () => void
  onGoTo: (personId: Id) => void
  onClose: () => void
}) {
  const [showDone, setShowDone] = useState(false)
  const all = sortedNotes(tree)
  const open = all.filter((n) => !n.done)
  const done = all.filter((n) => n.done)

  return (
    <section className="todo-panel" data-own-scroll onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      <header>
        <h3><Icon name="list" size={16} /> To-do</h3>
        <div className="row tight">
          <button className="add-link" onClick={onAdd}><Icon name="plus" size={14} /> Add</button>
          <button className="icon-btn subtle" onClick={onClose} title="Hide the to-do list"><Icon name="close" size={14} /></button>
        </div>
      </header>
      <ul className="note-list">
        {open.map((n) => <NoteRow key={n.id} tree={tree} note={n} showPerson onToggle={() => onToggle(n)} onEdit={() => onEdit(n)} onGoTo={onGoTo} />)}
        {!open.length && <li className="empty">Nothing to do. Right-click anyone in the tree to leave yourself a note.</li>}
        {showDone && done.map((n) => <NoteRow key={n.id} tree={tree} note={n} showPerson onToggle={() => onToggle(n)} onEdit={() => onEdit(n)} onGoTo={onGoTo} />)}
      </ul>
      {done.length > 0 && (
        <button className="btn btn-ghost btn-small" onClick={() => setShowDone(!showDone)}>
          {showDone ? 'Hide' : 'Show'} {done.length} done
        </button>
      )}
    </section>
  )
}
