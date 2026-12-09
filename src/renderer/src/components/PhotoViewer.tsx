import { useEffect, useState } from 'react'
import type { DateQualifier, FamilyTree, Id, MediaItem } from '@shared/model'
import { formatEventDate, parseDateWithQualifier } from '@shared/dates'
import { mediaUrl } from '@shared/media'
import { displayName, personById, searchPeople, type MediaPatch } from '@shared/ops'
import { Icon } from './Icon'
import { Modal } from './Modal'

/**
 * Shows one photo large, with its description, date and the people in it.
 * Edits are kept locally until Save (or moving to the next photo).
 */
export function PhotoViewer({ tree, media, personId, photos, onSave, onSetPortrait, onDelete, onNavigate, onClose }: {
  tree: FamilyTree
  media: MediaItem
  /** Whose photos we're browsing. */
  personId: Id
  /** The photos to step through with the arrows. */
  photos: MediaItem[]
  onSave: (id: Id, patch: MediaPatch) => void
  onSetPortrait: (mediaId: Id) => void
  onDelete: (mediaId: Id) => void
  onNavigate: (mediaId: Id) => void
  onClose: () => void
}) {
  const [description, setDescription] = useState(media.description ?? '')
  const [dateText, setDateText] = useState(media.date ? formatEventDate({ date: media.date, dateQualifier: media.dateQualifier }) : '')
  const [personIds, setPersonIds] = useState(media.personIds)
  const [adding, setAdding] = useState('')

  const parsed = parseDateWithQualifier(dateText)
  const badDate = dateText.trim() !== '' && !parsed.date
  const person = personById(tree, personId)
  const isPortrait = person?.portraitMediaId === media.id
  const index = photos.findIndex((p) => p.id === media.id)

  const patch = (): MediaPatch => ({
    description: description.trim(),
    date: parsed.date ?? '',
    dateQualifier: (parsed.date && parsed.qualifier) || ('' as DateQualifier),
    personIds
  })
  const dirty =
    description.trim() !== (media.description ?? '') ||
    (parsed.date ?? '') !== (media.date ?? '') ||
    (parsed.date ? parsed.qualifier ?? '' : '') !== (media.dateQualifier ?? '') ||
    personIds.join() !== media.personIds.join()

  const saveIfDirty = () => {
    if (dirty && !badDate) onSave(media.id, patch())
  }
  const go = (delta: number) => {
    const next = photos[index + delta]
    if (!next) return
    saveIfDirty()
    onNavigate(next.id)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches('input, textarea, select')) return
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const others = searchPeople(tree, '').filter((p) => !personIds.includes(p.id))

  return (
    <Modal title={media.description?.split('\n')[0].slice(0, 60) || 'Photo'} onClose={onClose} width={920}
      footer={<>
        <button className="btn btn-ghost danger-text" onClick={() => onDelete(media.id)}><Icon name="trash" size={16} /> Delete photo</button>
        <span className="footer-spacer" />
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={badDate} onClick={() => { saveIfDirty(); onClose() }}>Save</button>
      </>}>
      <div className="photo-viewer">
        <div className="photo-stage">
          <img src={mediaUrl(tree.id, media.file)} alt={media.description ?? ''} />
          {index > 0 && <button className="photo-nav prev" onClick={() => go(-1)} aria-label="Previous photo"><Icon name="back" size={22} /></button>}
          {index < photos.length - 1 && <button className="photo-nav next" onClick={() => go(1)} aria-label="Next photo"><Icon name="back" size={22} /></button>}
          {photos.length > 1 && <span className="photo-count">{index + 1} of {photos.length}</span>}
        </div>
        <div className="photo-details">
          {person && (
            <button className="btn btn-small" disabled={isPortrait} onClick={() => onSetPortrait(media.id)}>
              {isPortrait ? `${displayName(person)}'s portrait` : `Use as ${displayName(person)}'s portrait`}
            </button>
          )}
          <label className="field">
            <span>Description</span>
            <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Who's in it, where and when it was taken, the story behind it…" />
          </label>
          <label className={`field ${badDate ? 'has-error' : ''}`}>
            <span>Date taken</span>
            <input value={dateText} onChange={(e) => setDateText(e.target.value)} placeholder="e.g. 1975, Jun 1975, about 1960" />
            <small className="hint">
              {badDate ? "That date doesn't look right." : parsed.date ? `Saved as ${formatEventDate({ date: parsed.date, dateQualifier: parsed.qualifier })}` : 'Optional.'}
            </small>
          </label>
          <div className="field">
            <span>People in this photo</span>
            <ul className="tag-list">
              {personIds.map((id) => {
                const p = personById(tree, id)
                return p && (
                  <li key={id}>
                    {displayName(p)}
                    <button className="icon-btn subtle" title="Remove from this photo" onClick={() => setPersonIds(personIds.filter((x) => x !== id))}><Icon name="close" size={13} /></button>
                  </li>
                )
              })}
            </ul>
            {others.length > 0 && (
              <select value={adding} onChange={(e) => { if (e.target.value) setPersonIds([...personIds, e.target.value]); setAdding('') }}>
                <option value="">Add someone…</option>
                {others.map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
              </select>
            )}
          </div>
          {media.originalName && <small className="hint">Original file: {media.originalName}</small>}
        </div>
      </div>
    </Modal>
  )
}
