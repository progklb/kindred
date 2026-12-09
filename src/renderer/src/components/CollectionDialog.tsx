import { useState } from 'react'
import type { Collection, FamilyTree, Id } from '@shared/model'
import { displayName, personById, searchPeople } from '@shared/ops'
import { Icon } from './Icon'
import { Modal } from './Modal'

export interface CollectionDraft { name: string; description: string; personIds: Id[] }

/** Create or edit a photo collection: name, description and who it's about. */
export function CollectionDialog({ tree, initial, onSave, onCancel }: {
  tree: FamilyTree
  initial?: Partial<Collection>
  onSave: (draft: CollectionDraft) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [personIds, setPersonIds] = useState<Id[]>(initial?.personIds ?? [])
  const others = searchPeople(tree, '').filter((p) => !personIds.includes(p.id))
  const editing = !!initial?.id

  return (
    <Modal title={editing ? 'Edit collection' : 'New photo collection'} onClose={onCancel} width={480}
      footer={<>
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={!name.trim()} onClick={() => onSave({ name, description, personIds })}>
          {editing ? 'Save' : 'Create collection'}
        </button>
      </>}>
      <form className="person-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave({ name, description, personIds }) }}>
        <label className="field">
          <span>Name</span>
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Family photos, Dad's youth, Childhood memories" />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional: what's in it, where the photos came from…" />
        </label>
        <div className="field">
          <span>Who is it about? <em>(leave empty for the whole family)</em></span>
          <ul className="tag-list">
            {personIds.map((id) => {
              const p = personById(tree, id)
              return p && (
                <li key={id}>{displayName(p)}
                  <button type="button" className="icon-btn subtle" title="Remove" onClick={() => setPersonIds(personIds.filter((x) => x !== id))}><Icon name="close" size={13} /></button>
                </li>
              )
            })}
          </ul>
          {others.length > 0 && (
            <select value="" onChange={(e) => e.target.value && setPersonIds([...personIds, e.target.value])}>
              <option value="">Add someone…</option>
              {others.map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
            </select>
          )}
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
