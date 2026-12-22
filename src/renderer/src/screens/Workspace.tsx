import { useEffect, useRef, useState } from 'react'
import type { ThemeSource } from '@shared/api'
import type { Collection, DocumentItem, FamilyTree, Id, MediaItem, Note } from '@shared/model'
import type { AddDocumentsResult, AddPhotosResult } from '@shared/api'
import { DOCUMENT_TYPES } from '@shared/media'
import {
  addNote, openNotes, removeNote, updateNote, addDocuments, removeDocument, updateDocument, type DocumentPatch,
  addMedia, createCollection, removeCollection, removeMedia, setMainPortrait, setPortrait, updateCollection, updateMedia,
  addPerson, addRelative, displayName, emptyPersonDraft, lifespan, linkParentChild, linkPartners, parentsOf,
  partnersOf, personById, removePerson, removeRelationship, searchPeople, setHomePerson, updatePartnership,
  updatePerson, type PersonDraft, type RelativeRole
} from '@shared/ops'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { LinkPersonDialog } from '../components/LinkPersonDialog'
import { PersonForm } from '../components/PersonForm'
import { PersonPanel } from '../components/PersonPanel'
import { PhotoViewer, type PhotoEdit } from '../components/PhotoViewer'
import { CollectionDialog, type CollectionDraft } from '../components/CollectionDialog'
import { PhotoLibrary, type LibraryView } from './PhotoLibrary'
import { DocumentLibrary, type DocumentsView } from './DocumentLibrary'
import { ContextMenu } from '../components/ContextMenu'
import { DocumentViewer } from '../components/DocumentViewer'
import { NoteDialog, type NoteDraft } from '../components/NoteDialog'
import { TodoPanel } from '../components/TodoPanel'
import { ThemeToggle } from '../components/ThemeToggle'
import { useUi } from '../components/Ui'
import { useTreeDoc } from '../state/useTreeDoc'
import { TreeCanvas } from '../tree/TreeCanvas'

type FormState =
  | { mode: 'new' }
  | { mode: 'edit'; id: Id }
  | { mode: 'relative'; anchorId: Id; role: RelativeRole }

const ROLE_WORD: Record<RelativeRole, string> = { parent: 'parent', child: 'child', partner: 'partner', sibling: 'brother or sister' }

export function Workspace({ initial, theme, onTheme, onClose }: {
  initial: FamilyTree
  theme: ThemeSource
  onTheme: (t: ThemeSource) => void
  onClose: () => void
}) {
  const ui = useUi()
  const doc = useTreeDoc(initial)
  const { tree, apply } = doc
  const [focusId, setFocusId] = useState<Id | undefined>(initial.homePersonId ?? initial.people[0]?.id)
  const [form, setForm] = useState<FormState | null>(null)
  const [linking, setLinking] = useState(false)
  const [mode, setMode] = useState<'tree' | 'photos' | 'documents'>('tree')
  const [docsView, setDocsView] = useState<DocumentsView>({ kind: 'all' })
  const [libraryView, setLibraryView] = useState<LibraryView>({ kind: 'all' })
  /** The open photo, the list the arrows step through, and whose panel it came from. */
  const [viewing, setViewing] = useState<{ id: Id; list: Id[]; personId?: Id } | null>(null)
  const [collectionForm, setCollectionForm] = useState<{ editing?: Collection; personIds?: Id[] } | null>(null)
  const [query, setQuery] = useState('')
  const [viewingDoc, setViewingDoc] = useState<Id | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; personId?: Id } | null>(null)
  const [noteForm, setNoteForm] = useState<{ note?: Note; personId?: Id } | null>(null)
  const [showTodos, setShowTodos] = useState(() => localStorage.getItem('kindred.showTodos') !== 'false')
  useEffect(() => localStorage.setItem('kindred.showTodos', String(showTodos)), [showTodos])
  const searchRef = useRef<HTMLInputElement>(null)

  // Keep the focus valid after deletes and undo.
  const focus = personById(tree, focusId) ?? personById(tree, tree.homePersonId) ?? tree.people[0]

  // Shortcuts: undo/redo and Cmd/Ctrl+F for search.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      const typing = (e.target as HTMLElement).matches('input, textarea, select')
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (mod && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault()
        if (e.shiftKey) doc.redo()
        else doc.undo()
      } else if (mod && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault()
        doc.redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [doc])

  const attempt = (fn: () => void) => {
    try {
      fn()
    } catch (err) {
      ui.toast((err as Error).message, 'error')
    }
  }

  const saveForm = (draft: PersonDraft, extra: { otherParentId?: string }) => {
    if (!form) return
    attempt(() => {
      if (form.mode === 'edit') {
        apply((t) => updatePerson(t, form.id, draft))
      } else if (form.mode === 'new') {
        let newId = ''
        apply((t) => {
          const r = addPerson(t, draft)
          newId = r.person.id
          return r.tree
        })
        setFocusId(newId)
      } else {
        apply((t) => addRelative(t, form.anchorId, form.role, draft, { otherParentId: extra.otherParentId }).tree)
      }
      setForm(null)
    })
  }

  const formProps = (() => {
    if (!form) return null
    if (form.mode === 'edit') {
      const p = personById(tree, form.id)!
      const { id: _id, createdAt: _c, updatedAt: _u, ...draft } = p
      return { title: `Edit ${displayName(p)}`, initial: draft, saveLabel: 'Save changes' }
    }
    if (form.mode === 'new') {
      return {
        title: tree.people.length ? 'Add a person' : 'Add the first person',
        initial: emptyPersonDraft(),
        saveLabel: 'Add person'
      }
    }
    const anchor = personById(tree, form.anchorId)!
    const inheritSurname = form.role === 'child' || form.role === 'sibling'
    return {
      title: `Add ${displayName(anchor)}'s ${ROLE_WORD[form.role]}`,
      initial: emptyPersonDraft({ surname: inheritSurname ? anchor.surname : '' }),
      saveLabel: 'Add to tree',
      otherParentOptions: form.role === 'child' ? partnersOf(tree, anchor.id) : undefined
    }
  })()

  const exportTree = async () => {
    try {
      const path = await api.exportTree(tree)
      if (path) ui.toast(`Exported to ${path}`, 'success')
    } catch (err) {
      ui.toast(`Export failed: ${(err as Error).message}`, 'error')
    }
  }

  /** Adds stored photos to the tree, tagged with a person and/or placed in a collection. */
  const addPhotos = async (pending: Promise<AddPhotosResult>, opts: { personId?: Id; collectionId?: Id }) => {
    try {
      const { items, skipped } = await pending
      if (items.length) {
        apply((t) => addMedia(t, items, opts))
        const who = personById(tree, opts.personId)
        const where = tree.collections.find((c) => c.id === opts.collectionId)
        const target = [who && displayName(who), where && `“${where.name}”`].filter(Boolean).join(' in ')
        ui.toast(`Added ${items.length} photo${items.length === 1 ? '' : 's'}${target ? ` to ${target}` : ''}.`, 'success')
      }
      if (skipped.length) ui.toast(`Skipped ${skipped.join(', ')}: only JPEG, PNG, GIF, WebP and AVIF images are supported.`, 'error')
    } catch (err) {
      ui.toast(`Couldn't add photos: ${(err as Error).message}`, 'error')
    }
  }
  const choosePhotos = (opts: { personId?: Id; collectionId?: Id }) => addPhotos(api.choosePhotos(tree.id), opts)
  /** Dropped files: documents (PDFs etc.) are attached as documents, everything else is tried as a photo. */
  const dropPhotos = (files: File[], opts: { personId?: Id; collectionId?: Id }) => {
    const paths = files.map((f) => api.pathForFile(f)).filter(Boolean)
    const isDoc = (p: string) => p.includes('.') && p.slice(p.lastIndexOf('.')).toLowerCase() in DOCUMENT_TYPES
    const docs = paths.filter(isDoc)
    const images = paths.filter((p) => !isDoc(p))
    if (docs.length) addDocs(api.addDocumentFiles(tree.id, docs), opts.personId)
    if (images.length) addPhotos(api.addPhotoFiles(tree.id, images), opts)
  }

  const addDocs = async (pending: Promise<AddDocumentsResult>, personId?: Id) => {
    try {
      const { items, skipped } = await pending
      if (items.length) {
        apply((t) => addDocuments(t, items, { personId }))
        const who = personById(tree, personId)
        ui.toast(`Added ${items.length === 1 ? `“${items[0].title}”` : `${items.length} documents`}${who ? ` to ${displayName(who)}` : ''}.`, 'success')
        if (items.length === 1) setViewingDoc(items[0].id)
      }
      if (skipped.length) ui.toast(`Skipped ${skipped.join(', ')}: that kind of file can't be attached.`, 'error')
    } catch (err) {
      ui.toast(`Couldn't add documents: ${(err as Error).message}`, 'error')
    }
  }
  const saveDoc = (id: Id, patch: DocumentPatch) => apply((t) => updateDocument(t, id, patch))
  const openDocExternally = (d: DocumentItem) => api.openDocument(tree.id, d.file).catch((err) => ui.toast(`Couldn't open it: ${(err as Error).message}`, 'error'))
  const saveDocCopy = async (d: DocumentItem) => {
    try {
      const ext = d.file.slice(d.file.lastIndexOf('.'))
      const path = await api.saveDocumentCopy(tree.id, d.file, d.title.toLowerCase().endsWith(ext) ? d.title : d.title + ext)
      if (path) ui.toast(`Saved a copy to ${path}`, 'success')
    } catch (err) {
      ui.toast(`Couldn't save a copy: ${(err as Error).message}`, 'error')
    }
  }
  const deleteDoc = async (id: Id) => {
    const d = tree.documents.find((x) => x.id === id)
    const ok = await ui.confirm({
      title: 'Delete document?',
      message: <>This removes “{d?.title}” from the tree. You can undo with ⌘Z / Ctrl+Z.</>,
      confirmLabel: 'Delete document',
      danger: true
    })
    if (!ok) return
    setViewingDoc(null)
    apply((t) => removeDocument(t, id))
  }

  const openPhoto = (id: Id, list: MediaItem[], personId?: Id) => setViewing({ id, list: list.map((m) => m.id), personId })

  const savePhoto = (id: Id, edit: PhotoEdit) =>
    apply((t) => edit.portraits.reduce((acc, p) => setPortrait(acc, p.personId, id, p.isPortrait), updateMedia(t, id, edit.patch)))

  const saveCollection = (draft: CollectionDraft) => {
    const editing = collectionForm?.editing
    if (editing) {
      apply((t) => updateCollection(t, editing.id, draft))
    } else {
      let id = ''
      apply((t) => {
        const r = createCollection(t, draft.name, draft)
        id = r.collection.id
        return r.tree
      })
      if (mode === 'photos') setLibraryView({ kind: 'collection', id })
      else ui.toast(`Created “${draft.name.trim()}”. Photos you add now go straight into it.`, 'success')
    }
    setCollectionForm(null)
  }

  const deleteCollection = async (c: Collection) => {
    const ok = await ui.confirm({
      title: 'Delete collection?',
      message: <>This deletes the collection “{c.name}”. Its photos stay in the tree. You can undo with ⌘Z / Ctrl+Z.</>,
      confirmLabel: 'Delete collection',
      danger: true
    })
    if (!ok) return
    apply((t) => removeCollection(t, c.id))
    setLibraryView({ kind: 'all' })
  }

  /** Used by the photo viewer's "New collection…" option. */
  const quickCollection = async (): Promise<Id | null> => {
    const name = await ui.prompt({ title: 'New photo collection', label: 'Name', placeholder: "e.g. Family photos, Dad's youth", confirmLabel: 'Create' })
    if (!name) return null
    let id = ''
    apply((t) => {
      const r = createCollection(t, name)
      id = r.collection.id
      return r.tree
    })
    return id
  }

  const deletePhoto = async (mediaId: Id) => {
    const m = tree.media.find((x) => x.id === mediaId)
    const others = (m?.personIds.length ?? 0) - 1
    const ok = await ui.confirm({
      title: 'Delete photo?',
      message: <>This removes the photo from the tree{others > 0 ? <> for everyone in it ({others + 1} people)</> : null}. You can undo with ⌘Z / Ctrl+Z.</>,
      confirmLabel: 'Delete photo',
      danger: true
    })
    if (!ok) return
    setViewing(null)
    apply((t) => removeMedia(t, mediaId))
  }

  const deletePerson = async () => {
    if (!focus) return
    const ok = await ui.confirm({
      title: 'Delete person?',
      message: <>This removes <b>{displayName(focus)}</b> and their links to other people. You can undo with ⌘Z / Ctrl+Z.</>,
      confirmLabel: 'Delete',
      danger: true
    })
    if (ok) apply((t) => removePerson(t, focus.id))
  }

  const saveNote = (draft: NoteDraft) => {
    const editing = noteForm?.note
    if (editing) apply((t) => updateNote(t, editing.id, { text: draft.text, color: draft.color, done: draft.done, personId: draft.personId ?? null }))
    else {
      apply((t) => addNote(t, draft.text, { personId: draft.personId, color: draft.color }).tree)
      setShowTodos(true)
    }
    setNoteForm(null)
  }
  const toggleNote = (n: Note) => apply((t) => updateNote(t, n.id, { done: !n.done }))
  const deleteNote = (n: Note) => { apply((t) => removeNote(t, n.id)); setNoteForm(null); ui.toast('Note deleted. Undo brings it back.') }
  const openNoteCount = openNotes(tree).length

  const people = searchPeople(tree, query)
  const statusText = { saved: 'All changes saved', saving: 'Saving…', error: 'Could not save' }[doc.status]

  return (
    <div className="workspace">
      <header className="topbar drag">
        <div className="topbar-left">
          <button className="btn btn-ghost no-drag" onClick={onClose} title="Back to all your trees">
            <Icon name="back" /> My trees
          </button>
          <h1 className="tree-title">{tree.name}</h1>
          <div className="segmented mode-switch no-drag" role="tablist">
            <button role="tab" aria-selected={mode === 'tree'} className={mode === 'tree' ? 'on' : ''} onClick={() => setMode('tree')}><Icon name="tree" size={15} /> Family tree</button>
            <button role="tab" aria-selected={mode === 'photos'} className={mode === 'photos' ? 'on' : ''} onClick={() => setMode('photos')}><Icon name="image" size={15} /> Photos</button>
            <button role="tab" aria-selected={mode === 'documents'} className={mode === 'documents' ? 'on' : ''} onClick={() => setMode('documents')}><Icon name="file" size={15} /> Documents</button>
          </div>
          <span className={`save-status ${doc.status}`}>{statusText}</span>
        </div>
        <div className="topbar-right no-drag">
          <button className="icon-btn" disabled={!doc.canUndo} onClick={doc.undo} title="Undo (⌘Z / Ctrl+Z)"><Icon name="undo" /></button>
          <button className="icon-btn" disabled={!doc.canRedo} onClick={doc.redo} title="Redo (⇧⌘Z / Ctrl+Y)"><Icon name="redo" /></button>
          {mode === 'tree' && (
            <button className={`btn ${showTodos ? 'on' : ''}`} onClick={() => setShowTodos(!showTodos)} title={showTodos ? 'Hide the to-do list' : 'Show the to-do list'}>
              <Icon name="list" size={16} /> To-do{openNoteCount > 0 && <span className="count-badge">{openNoteCount}</span>}
            </button>
          )}
          <button className="btn" onClick={exportTree} title="Save a copy of this tree as a file"><Icon name="export" size={16} /> Export</button>
          <ThemeToggle value={theme} onChange={onTheme} />
        </div>
      </header>

      {mode === 'documents' ? (
        <div className="workspace-body">
          <DocumentLibrary tree={tree} view={docsView} onView={setDocsView}
            onOpen={(d) => setViewingDoc(d.id)}
            onAdd={(personId) => addDocs(api.chooseDocuments(tree.id), personId)}
            onDrop={(files, personId) => dropPhotos(files, { personId })}
            onGoToPerson={(id) => { setFocusId(id); setMode('tree') }} />
        </div>
      ) : mode === 'photos' ? (
        <div className="workspace-body">
          <PhotoLibrary tree={tree} view={libraryView} onView={setLibraryView}
            onOpen={(id, list) => openPhoto(id, list)}
            onAddPhotos={(collectionId) => choosePhotos({ collectionId })}
            onDropPhotos={(files, collectionId) => dropPhotos(files, { collectionId })}
            onNewCollection={() => setCollectionForm({})}
            onEditCollection={(c) => setCollectionForm({ editing: c })}
            onDeleteCollection={deleteCollection}
            onGoToPerson={(id) => { setFocusId(id); setMode('tree') }} />
        </div>
      ) : (
      <div className="workspace-body">
        <nav className="sidebar">
          <div className="search">
            <Icon name="search" size={16} />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" />
          </div>
          <div className="sidebar-count">{tree.people.length} {tree.people.length === 1 ? 'person' : 'people'}</div>
          <ul className="people-list">
            {people.map((p) => (
              <li key={p.id}>
                <button className={`sex-${p.sex} ${p.id === focus?.id ? 'on' : ''}`} onClick={() => setFocusId(p.id)}>
                  <span className="dot" />
                  <span className="pl-name">{p.surname ? <><b>{p.surname}</b>, {p.givenNames || p.nickname}</> : displayName(p)}</span>
                  <span className="pl-dates">{lifespan(p)}</span>
                </button>
              </li>
            ))}
            {query && people.length === 0 && <li className="empty">No one matches “{query}”.</li>}
          </ul>
          <button className="btn add-person" onClick={() => setForm({ mode: 'new' })}><Icon name="plus" size={16} /> Add person</button>
          {tree.homePersonId && focus?.id !== tree.homePersonId && (
            <button className="btn btn-ghost" onClick={() => setFocusId(tree.homePersonId)}><Icon name="home" size={16} /> Go to home person</button>
          )}
        </nav>

        <main className="stage">
          {focus ? (
            <TreeCanvas tree={tree} focusId={focus.id} selectedId={focus.id} onSelect={setFocusId}
              onAddParent={() => setForm({ mode: 'relative', anchorId: focus.id, role: 'parent' })}
              onContextMenu={(x, y, personId) => setMenu({ x, y, personId })}
              onOpenNote={(id) => setNoteForm({ note: tree.notes.find((n) => n.id === id) })}>
              {showTodos && (
                <TodoPanel tree={tree} onToggle={toggleNote} onEdit={(note) => setNoteForm({ note })} onAdd={() => setNoteForm({})}
                  onGoTo={setFocusId} onClose={() => setShowTodos(false)} />
              )}
            </TreeCanvas>
          ) : (
            <div className="welcome">
              <div className="welcome-mark"><Icon name="tree" size={40} /></div>
              <h2>Who should we start with?</h2>
              <p>Most people begin with themselves, then add parents and grandparents one step at a time. You can always change details later.</p>
              <button className="btn btn-primary btn-large" onClick={() => setForm({ mode: 'new' })}><Icon name="plus" /> Add the first person</button>
            </div>
          )}
        </main>

        {focus && (
          <PersonPanel tree={tree} person={focus} actions={{
            onNavigate: setFocusId,
            onEdit: () => setForm({ mode: 'edit', id: focus.id }),
            onDelete: deletePerson,
            onMakeHome: () => apply((t) => setHomePerson(t, focus.id)),
            onAddRelative: (role) => {
              if (role === 'parent' && parentsOf(tree, focus.id).length >= 2) return ui.toast('This person already has two parents.')
              setForm({ mode: 'relative', anchorId: focus.id, role })
            },
            onLinkExisting: () => setLinking(true),
            onUnlink: async (relId, description) => {
              const ok = await ui.confirm({ title: 'Remove relationship?', message: <>Remove {description}? Both people stay in the tree.</>, confirmLabel: 'Remove' })
              if (ok) apply((t) => removeRelationship(t, relId))
            },
            onPartnershipKind: (relId, kind) => apply((t) => updatePartnership(t, relId, { kind })),
            onAddPhotos: (collectionId) => choosePhotos({ personId: focus.id, collectionId }),
            onDropPhotos: (files, collectionId) => dropPhotos(files, { personId: focus.id, collectionId }),
            onOpenPhoto: (id, list) => openPhoto(id, list, focus.id),
            onNewCollection: () => setCollectionForm({ personIds: [focus.id] }),
            onAddNote: () => setNoteForm({ personId: focus.id }),
            onEditNote: (note) => setNoteForm({ note }),
            onToggleNote: toggleNote,
            onAddDocuments: () => addDocs(api.chooseDocuments(tree.id), focus.id),
            onOpenDocument: (d) => setViewingDoc(d.id)
          }} />
        )}
      </div>
      )}

      {form && formProps && <PersonForm key={JSON.stringify(form)} {...formProps} onSave={saveForm} onCancel={() => setForm(null)} />}
      {viewing && tree.media.some((m) => m.id === viewing.id) && (
        <PhotoViewer key={viewing.id} tree={tree} media={tree.media.find((m) => m.id === viewing.id)!}
          contextPersonId={viewing.personId}
          photos={viewing.list.map((id) => tree.media.find((m) => m.id === id)).filter((m): m is MediaItem => !!m)}
          onSave={savePhoto}
          onMakeMain={(personId, mediaId) => apply((t) => setMainPortrait(t, personId, mediaId))}
          onNewCollection={quickCollection}
          onDelete={deletePhoto}
          onNavigate={(id) => setViewing({ ...viewing, id })}
          onClose={() => setViewing(null)} />
      )}
      {menu && (() => {
        const p = personById(tree, menu.personId)
        return (
          <ContextMenu x={menu.x} y={menu.y} title={p ? displayName(p) : undefined} onClose={() => setMenu(null)}
            items={p ? [
              { label: 'Add a note…', icon: 'note', onClick: () => setNoteForm({ personId: p.id }) },
              { label: 'Edit details…', icon: 'edit', onClick: () => { setFocusId(p.id); setForm({ mode: 'edit', id: p.id }) } },
              { label: 'Add photos…', icon: 'image', onClick: () => choosePhotos({ personId: p.id }) },
              { label: 'Attach documents…', icon: 'file', onClick: () => addDocs(api.chooseDocuments(tree.id), p.id) },
              { label: 'Centre the tree here', icon: 'tree', onClick: () => setFocusId(p.id) }
            ] : [
              { label: 'Add a general note…', icon: 'note', onClick: () => setNoteForm({}) },
              { label: showTodos ? 'Hide the to-do list' : 'Show the to-do list', icon: 'list', onClick: () => setShowTodos(!showTodos) },
              { label: 'Add person…', icon: 'plus', onClick: () => setForm({ mode: 'new' }) }
            ]} />
        )
      })()}
      {viewingDoc && tree.documents.some((d) => d.id === viewingDoc) && (
        <DocumentViewer key={viewingDoc} tree={tree} doc={tree.documents.find((d) => d.id === viewingDoc)!}
          onSave={saveDoc} onOpen={openDocExternally} onSaveCopy={saveDocCopy} onDelete={deleteDoc} onClose={() => setViewingDoc(null)} />
      )}
      {noteForm && (
        <NoteDialog tree={tree} note={noteForm.note} personId={noteForm.personId}
          onSave={saveNote} onCancel={() => setNoteForm(null)}
          onDelete={noteForm.note ? () => deleteNote(noteForm.note!) : undefined} />
      )}
      {collectionForm && (
        <CollectionDialog tree={tree} initial={collectionForm.editing ?? { personIds: collectionForm.personIds }}
          onSave={saveCollection} onCancel={() => setCollectionForm(null)} />
      )}
      {linking && focus && (
        <LinkPersonDialog tree={tree} anchor={focus} onCancel={() => setLinking(false)}
          onLink={(role, otherId) => attempt(() => {
            apply((t) => {
              if (role === 'partner') return linkPartners(t, focus.id, otherId)
              if (role === 'parent') {
                if (parentsOf(t, focus.id).length >= 2) throw new Error(`${displayName(focus)} already has two parents.`)
                return linkParentChild(t, otherId, focus.id)
              }
              return linkParentChild(t, focus.id, otherId)
            })
            setLinking(false)
          })} />
      )}
    </div>
  )
}
