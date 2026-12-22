import { useState } from 'react'
import type { DocumentItem, FamilyTree, Id } from '@shared/model'
import { formatEventDate, parseDateWithQualifier } from '@shared/dates'
import { documentKind, formatBytes, isPdf, mediaUrl } from '@shared/media'
import { displayName, personById, searchPeople, type DocumentPatch } from '@shared/ops'
import { shortUrl } from '@shared/richtext'
import { Icon } from './Icon'
import { Modal } from './Modal'

/**
 * Reads one document (PDFs show inside the app) beside its details: title,
 * date, where it came from, notes and who it's about. Edits apply on Save.
 */
export function DocumentViewer({ tree, doc, onSave, onOpen, onSaveCopy, onDelete, onClose }: {
  tree: FamilyTree
  doc: DocumentItem
  onSave: (id: Id, patch: DocumentPatch) => void
  /** Opens the file in the computer's own app for it. */
  onOpen: (doc: DocumentItem) => void
  onSaveCopy: (doc: DocumentItem) => void
  onDelete: (id: Id) => void
  onClose: () => void
}) {
  const [title, setTitle] = useState(doc.title)
  const [dateText, setDateText] = useState(doc.date ? formatEventDate({ date: doc.date, dateQualifier: doc.dateQualifier }) : '')
  const [sourceUrl, setSourceUrl] = useState(doc.sourceUrl ?? '')
  const [description, setDescription] = useState(doc.description ?? '')
  const [personIds, setPersonIds] = useState(doc.personIds)

  const parsed = parseDateWithQualifier(dateText)
  const badDate = dateText.trim() !== '' && !parsed.date
  const url = sourceUrl.trim()
  const badUrl = url !== '' && !/^https?:\/\/\S+$/i.test(url)
  const others = searchPeople(tree, '').filter((p) => !personIds.includes(p.id))
  const pdf = isPdf(doc.mimeType)

  const save = () => {
    onSave(doc.id, {
      title,
      description,
      date: parsed.date ?? '',
      dateQualifier: parsed.date && parsed.qualifier ? parsed.qualifier : undefined,
      sourceUrl: url,
      personIds
    })
    onClose()
  }

  return (
    <Modal title={doc.title} onClose={onClose} width={1180} tall
      footer={<>
        <button className="btn btn-ghost danger-text" onClick={() => onDelete(doc.id)}><Icon name="trash" size={16} /> Delete document</button>
        <span className="footer-spacer" />
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={badDate || badUrl} onClick={save}>Save</button>
      </>}>
      <div className="doc-viewer">
        <div className="doc-stage">
          {pdf ? (
            <iframe className="doc-frame" src={`${mediaUrl(tree.id, doc.file)}#navpanes=0&view=FitH`} title={doc.title} />
          ) : (
            <div className="doc-placeholder">
              <span className="doc-badge big">{documentKind(doc.file)}</span>
              <p>This kind of file opens in your computer's own app for it.</p>
              <button className="btn btn-primary" onClick={() => onOpen(doc)}><Icon name="export" size={16} /> Open {documentKind(doc.file)}</button>
            </div>
          )}
        </div>
        <div className="photo-details doc-details">
          <label className="field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. RAF service record" />
          </label>
          <label className={`field ${badDate ? 'has-error' : ''}`}>
            <span>Date</span>
            <input value={dateText} onChange={(e) => setDateText(e.target.value)} placeholder="When it was written, e.g. 1943, about 1950" />
            <small className="hint">
              {badDate ? "That date doesn't look right." : parsed.date ? `Saved as ${formatEventDate({ date: parsed.date, dateQualifier: parsed.qualifier })}` : 'Optional.'}
            </small>
          </label>
          <label className={`field ${badUrl ? 'has-error' : ''}`}>
            <span>Where it came from</span>
            <input value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://… (the web page it was saved from)" />
            {badUrl ? <small className="hint">Web addresses start with https:// or http://.</small>
              : url && <a className="story-link small" href={url} target="_blank" rel="noreferrer">{shortUrl(url)}</a>}
          </label>
          <label className="field">
            <span>Notes</span>
            <textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="What it says, what's worth checking, how it was found…" />
          </label>
          <div className="field">
            <span>About</span>
            <ul className="tag-list">
              {personIds.map((id) => {
                const p = personById(tree, id)
                return p && (
                  <li key={id}>{displayName(p)}
                    <button className="icon-btn subtle" title="Remove from this document" onClick={() => setPersonIds(personIds.filter((x) => x !== id))}><Icon name="close" size={13} /></button>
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
          <div className="row tight wrap">
            {pdf && <button className="btn btn-small" onClick={() => onOpen(doc)}><Icon name="export" size={14} /> Open in another app</button>}
            <button className="btn btn-small" onClick={() => onSaveCopy(doc)}><Icon name="download" size={14} /> Save a copy…</button>
          </div>
          <small className="hint">{[doc.originalName, documentKind(doc.file), formatBytes(doc.size)].filter(Boolean).join(' · ')}</small>
        </div>
      </div>
    </Modal>
  )
}

/** A person's (or the whole tree's) documents as a list. */
export function DocumentList({ tree, docs, showPeople, onOpen }: { tree: FamilyTree; docs: DocumentItem[]; showPeople?: boolean; onOpen: (doc: DocumentItem) => void }) {
  return (
    <ul className="doc-list">
      {docs.map((d) => {
        const meta = [
          d.date && formatEventDate({ date: d.date, dateQualifier: d.dateQualifier }),
          d.sourceUrl && shortUrl(d.sourceUrl),
          showPeople && d.personIds.map((id) => personById(tree, id)).filter(Boolean).map((p) => displayName(p!)).join(', ')
        ].filter(Boolean)
        return (
          <li key={d.id}>
            <button className="doc-row" onClick={() => onOpen(d)} title={d.description || d.title}>
              <span className={`doc-badge ${isPdf(d.mimeType) ? 'pdf' : ''}`}>{documentKind(d.file)}</span>
              <span className="doc-text">
                <span className="doc-title">{d.title}</span>
                {meta.length > 0 && <span className="doc-meta">{meta.join(' · ')}</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
