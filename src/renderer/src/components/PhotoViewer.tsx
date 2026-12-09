import { useEffect, useState } from 'react'
import type { FamilyTree, Id, MediaItem } from '@shared/model'
import { formatEventDate, parseDateWithQualifier } from '@shared/dates'
import { mediaUrl } from '@shared/media'
import { displayName, personById, searchPeople, type MediaPatch } from '@shared/ops'
import { Icon } from './Icon'
import { Modal } from './Modal'

export interface PhotoEdit {
  patch: MediaPatch
  /** People whose portrait status for this photo changed. */
  portraits: { personId: Id; isPortrait: boolean }[]
}

const isPortraitOf = (tree: FamilyTree, personId: Id, mediaId: Id) =>
  !!personById(tree, personId)?.portraitMediaIds?.includes(mediaId)

/**
 * Shows one photo large, with its description, date, the people in it (and
 * whether it's their portrait) and the collections it belongs to. Edits are
 * kept locally and applied together on Save, or when moving to another photo.
 */
export function PhotoViewer({ tree, media, contextPersonId, photos, onSave, onMakeMain, onNewCollection, onDelete, onNavigate, onClose }: {
  tree: FamilyTree
  media: MediaItem
  /** The person whose panel this was opened from, if any. */
  contextPersonId?: Id
  /** The photos to step through with the arrows. */
  photos: MediaItem[]
  onSave: (id: Id, edit: PhotoEdit) => void
  onMakeMain: (personId: Id, mediaId: Id) => void
  /** Asks for a name, creates the collection and returns its id (or null if cancelled). */
  onNewCollection: () => Promise<Id | null>
  onDelete: (mediaId: Id) => void
  onNavigate: (mediaId: Id) => void
  onClose: () => void
}) {
  const [description, setDescription] = useState(media.description ?? '')
  const [dateText, setDateText] = useState(media.date ? formatEventDate({ date: media.date, dateQualifier: media.dateQualifier }) : '')
  const [personIds, setPersonIds] = useState(media.personIds)
  const [collectionIds, setCollectionIds] = useState(media.collectionIds)
  const [portraitFor, setPortraitFor] = useState<Id[]>(media.personIds.filter((id) => isPortraitOf(tree, id, media.id)))

  const parsed = parseDateWithQualifier(dateText)
  const badDate = dateText.trim() !== '' && !parsed.date
  const index = photos.findIndex((p) => p.id === media.id)

  const edit = (): PhotoEdit => ({
    patch: {
      description: description.trim(),
      date: parsed.date ?? '',
      dateQualifier: parsed.date && parsed.qualifier ? parsed.qualifier : undefined,
      personIds,
      collectionIds
    },
    portraits: [...new Set([...personIds, ...media.personIds])]
      .map((personId) => ({ personId, isPortrait: personIds.includes(personId) && portraitFor.includes(personId) }))
      .filter((p) => p.isPortrait !== isPortraitOf(tree, p.personId, media.id))
  })
  const dirty = () => {
    const e = edit()
    return (
      e.portraits.length > 0 ||
      e.patch.description !== (media.description ?? '') ||
      e.patch.date !== (media.date ?? '') ||
      (e.patch.dateQualifier ?? '') !== (media.dateQualifier ?? '') ||
      personIds.join() !== media.personIds.join() ||
      collectionIds.join() !== media.collectionIds.join()
    )
  }
  const saveIfDirty = () => {
    if (!badDate && dirty()) onSave(media.id, edit())
  }
  const go = (delta: number) => {
    const next = photos[index + delta]
    if (!next || badDate) return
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
  const otherCollections = tree.collections.filter((c) => !collectionIds.includes(c.id))
  const context = contextPersonId ? personById(tree, contextPersonId) : undefined
  const contextMain = context?.portraitMediaIds?.[0] === media.id

  return (
    <Modal title={media.description?.split('\n')[0].slice(0, 60) || 'Photo'} onClose={onClose} width={960}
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
          {index >= 0 && index < photos.length - 1 && <button className="photo-nav next" onClick={() => go(1)} aria-label="Next photo"><Icon name="back" size={22} /></button>}
          {photos.length > 1 && index >= 0 && <span className="photo-count">{index + 1} of {photos.length}</span>}
        </div>
        <div className="photo-details">
          <label className="field">
            <span>Description</span>
            <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)}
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
            <span>People in this photo <em>(☆ = use as their portrait)</em></span>
            <ul className="tag-list">
              {personIds.map((id) => {
                const p = personById(tree, id)
                const on = portraitFor.includes(id)
                return p && (
                  <li key={id} className={on ? 'portrait-on' : ''}>
                    <button className="tag-star" title={on ? `Portrait of ${displayName(p)}: click to unmark` : `Use as a portrait of ${displayName(p)}`}
                      onClick={() => setPortraitFor(on ? portraitFor.filter((x) => x !== id) : [...portraitFor, id])}>
                      <Icon name="star" size={13} />
                    </button>
                    {displayName(p)}
                    <button className="icon-btn subtle" title="Remove from this photo" onClick={() => setPersonIds(personIds.filter((x) => x !== id))}><Icon name="close" size={13} /></button>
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
            {context && portraitFor.includes(context.id) && personIds.includes(context.id) && (
              contextMain
                ? <small className="hint">This is {displayName(context)}'s main portrait, shown on the tree.</small>
                : isPortraitOf(tree, context.id, media.id) && (
                  <button className="btn btn-small" onClick={() => onMakeMain(context.id, media.id)}>
                    <Icon name="star" size={14} /> Make {displayName(context)}'s main portrait
                  </button>
                )
            )}
          </div>

          <div className="field">
            <span>Collections</span>
            <ul className="tag-list">
              {collectionIds.map((id) => {
                const c = tree.collections.find((x) => x.id === id)
                return c && (
                  <li key={id} className="tag-collection">{c.name}
                    <button className="icon-btn subtle" title="Remove from this collection" onClick={() => setCollectionIds(collectionIds.filter((x) => x !== id))}><Icon name="close" size={13} /></button>
                  </li>
                )
              })}
            </ul>
            <select value="" onChange={async (e) => {
              const v = e.target.value
              if (v === '__new') {
                const id = await onNewCollection()
                if (id) setCollectionIds((ids) => [...ids, id])
              } else if (v) setCollectionIds([...collectionIds, v])
            }}>
              <option value="">Add to a collection…</option>
              {otherCollections.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              <option value="__new">New collection…</option>
            </select>
          </div>
          {media.originalName && <small className="hint">Original file: {media.originalName}</small>}
        </div>
      </div>
    </Modal>
  )
}
