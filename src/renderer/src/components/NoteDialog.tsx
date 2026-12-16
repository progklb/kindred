import { useState } from 'react'
import type { FamilyTree, Id, Note, NoteColor } from '@shared/model'
import { displayName, searchPeople } from '@shared/ops'
import { Icon } from './Icon'
import { Modal } from './Modal'

export const NOTE_COLORS: { value: NoteColor; label: string }[] = [
  { value: 'yellow', label: 'Yellow' },
  { value: 'pink', label: 'Pink' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' }
]

export interface NoteDraft { text: string; personId?: Id; color: NoteColor; done: boolean }

/** Write or edit a sticky note, and choose who it's about (or nobody: a general note). */
export function NoteDialog({ tree, note, personId, onSave, onDelete, onCancel }: {
  tree: FamilyTree
  /** The note being edited; omit to create one. */
  note?: Note
  /** For a new note: who it's about. */
  personId?: Id
  onSave: (draft: NoteDraft) => void
  onDelete?: () => void
  onCancel: () => void
}) {
  const [text, setText] = useState(note?.text ?? '')
  const [about, setAbout] = useState<Id>(note ? note.personId ?? '' : personId ?? '')
  const [color, setColor] = useState<NoteColor>(note?.color ?? 'yellow')
  const [done, setDone] = useState(note?.done ?? false)
  const save = () => text.trim() && onSave({ text, personId: about || undefined, color, done })

  return (
    <Modal title={note ? 'Edit note' : 'New note'} onClose={onCancel} width={460}
      footer={<>
        {onDelete && <button className="btn btn-ghost danger-text" onClick={onDelete}><Icon name="trash" size={16} /> Delete</button>}
        <span className="footer-spacer" />
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!text.trim()} onClick={save}>{note ? 'Save' : 'Add note'}</button>
      </>}>
      <div className="person-form">
        <textarea className={`note-text note-${color}`} autoFocus rows={5} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="e.g. Add photos from Grandad's album · Find out Edith's siblings · Check the 1921 census"
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save() }} />
        <div className="row">
          <label className="field" style={{ flex: 1 }}>
            <span>About</span>
            <select value={about} onChange={(e) => setAbout(e.target.value)}>
              <option value="">Nobody in particular (general note)</option>
              {searchPeople(tree, '').map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
            </select>
          </label>
          <div className="field">
            <span>Colour</span>
            <div className="swatches" role="radiogroup">
              {NOTE_COLORS.map((c) => (
                <button key={c.value} type="button" role="radio" aria-checked={color === c.value} title={c.label}
                  className={`swatch note-${c.value} ${color === c.value ? 'on' : ''}`} onClick={() => setColor(c.value)} />
              ))}
            </div>
          </div>
        </div>
        {note && (
          <label className="check">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} /> Done
          </label>
        )}
        <small className="hint">{about ? 'Shows as a sticky on their card in the tree, and in the to-do list.' : 'Shows in the to-do list.'} Press ⌘/Ctrl + Enter to save.</small>
      </div>
    </Modal>
  )
}
