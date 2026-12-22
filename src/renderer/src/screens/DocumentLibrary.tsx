import { useState } from 'react'
import type { DocumentItem, FamilyTree, Id } from '@shared/model'
import { formatEventDate } from '@shared/dates'
import { documentKind, isPdf } from '@shared/media'
import { displayName, documentsForPerson, peopleWithDocuments, personById, searchDocuments, sortedDocuments, unlinkedDocuments } from '@shared/ops'
import { shortUrl } from '@shared/richtext'
import { Icon } from '../components/Icon'

/** Which documents the tab is showing. */
export type DocumentsView = { kind: 'all' } | { kind: 'unlinked' } | { kind: 'person'; id: Id }

/**
 * Every document in the tree in one place, by person, with search. A
 * document about several people shows under each of them.
 */
export function DocumentLibrary({ tree, view, onView, onOpen, onAdd, onDrop, onGoToPerson }: {
  tree: FamilyTree
  view: DocumentsView
  onView: (v: DocumentsView) => void
  onOpen: (doc: DocumentItem) => void
  /** Adds documents, about the given person if any. */
  onAdd: (personId?: Id) => void
  onDrop: (files: File[], personId?: Id) => void
  onGoToPerson: (id: Id) => void
}) {
  const [query, setQuery] = useState('')
  const [dropping, setDropping] = useState(false)
  const person = view.kind === 'person' ? personById(tree, view.id) : undefined
  const base = person ? documentsForPerson(tree, person.id) : view.kind === 'unlinked' ? unlinkedDocuments(tree) : sortedDocuments(tree)
  const docs = searchDocuments(tree, base, query)
  const title = person ? displayName(person) : view.kind === 'unlinked' ? 'Not linked to anyone' : 'All documents'
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')
  const isOn = (v: DocumentsView) => v.kind === view.kind && (v.kind !== 'person' || (view.kind === 'person' && view.id === v.id))

  const navItem = (v: DocumentsView, label: string, count: number, icon: 'file' | 'folder' | 'person') => (
    <li key={v.kind === 'person' ? v.id : v.kind}>
      <button className={isOn(v) ? 'on' : ''} onClick={() => onView(v)}>
        <Icon name={icon} size={16} />
        <span className="lib-name">{label}</span>
        <span className="lib-count">{count}</span>
      </button>
    </li>
  )
  const people = peopleWithDocuments(tree)

  return (
    <div className="library">
      <nav className="sidebar library-nav">
        <ul className="lib-list">
          {navItem({ kind: 'all' }, 'All documents', tree.documents.length, 'file')}
          {navItem({ kind: 'unlinked' }, 'Not linked to anyone', unlinkedDocuments(tree).length, 'folder')}
        </ul>
        <div className="sidebar-count">By person</div>
        <ul className="lib-list people-list">
          {people.map(({ person: p, count }) => navItem({ kind: 'person', id: p.id }, displayName(p), count, 'person'))}
          {!people.length && <li className="empty">Documents appear here under everyone they're about.</li>}
        </ul>
        <button className="btn add-person" onClick={() => onAdd(person?.id)}><Icon name="plus" size={16} /> Add documents</button>
      </nav>

      <main className={`library-main ${dropping ? 'dropping' : ''}`}
        onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true) } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false) }}
        onDrop={(e) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          setDropping(false)
          onDrop([...e.dataTransfer.files], person?.id)
        }}>
        {dropping && <div className="drop-hint">Drop documents to add them{person ? ` to ${displayName(person)}` : ''}</div>}
        <header className="library-head">
          <div>
            <h2>{title}</h2>
            {person && <p className="about-people"><button className="link" onClick={() => onGoToPerson(person.id)}>Show {displayName(person)} in the tree</button></p>}
          </div>
          <div className="row">
            <div className="search doc-search">
              <Icon name="search" size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search documents" />
            </div>
            <button className="btn btn-primary" onClick={() => onAdd(person?.id)}><Icon name="plus" size={16} /> Add documents</button>
          </div>
        </header>

        {docs.length ? (
          <ul className="doc-cards">
            {docs.map((d) => (
              <li key={d.id} className="doc-card">
                <button className="doc-card-main" onClick={() => onOpen(d)}>
                  <span className={`doc-badge ${isPdf(d.mimeType) ? 'pdf' : ''}`}>{documentKind(d.file)}</span>
                  <span className="doc-text">
                    <span className="doc-title">{d.title}</span>
                    <span className="doc-meta">{[d.date && formatEventDate({ date: d.date, dateQualifier: d.dateQualifier }), d.sourceUrl && shortUrl(d.sourceUrl)].filter(Boolean).join(' · ') || 'No date'}</span>
                    {d.description && <span className="doc-desc">{d.description}</span>}
                  </span>
                </button>
                {d.personIds.length > 0 && (
                  <div className="doc-people">
                    {d.personIds.map((id) => {
                      const p = personById(tree, id)
                      return p && <button key={id} className={`chip-mini ${person?.id === id ? 'on' : ''}`} onClick={() => onView({ kind: 'person', id })} title={`Documents about ${displayName(p)}`}>{displayName(p)}</button>
                    })}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <div className="welcome">
            <div className="welcome-mark"><Icon name="file" size={36} /></div>
            <h2>{query ? `Nothing matches “${query}”` : tree.documents.length ? 'No documents here' : 'No documents yet'}</h2>
            <p>Attach PDFs such as saved web pages, certificates and reports with the button above, or drag them here. To keep a web page, print it from your browser and choose Save as PDF.</p>
          </div>
        )}
      </main>
    </div>
  )
}
