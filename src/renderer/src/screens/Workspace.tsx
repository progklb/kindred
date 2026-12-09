import { useEffect, useRef, useState } from 'react'
import type { ThemeSource } from '@shared/api'
import type { FamilyTree, Id } from '@shared/model'
import type { AddPhotosResult } from '@shared/api'
import {
  addMedia, mediaForPerson, removeMedia, setPortrait, updateMedia,
  addPerson, addRelative, displayName, emptyPersonDraft, lifespan, linkParentChild, linkPartners, parentsOf,
  partnersOf, personById, removePerson, removeRelationship, searchPeople, setHomePerson, updatePartnership,
  updatePerson, type PersonDraft, type RelativeRole
} from '@shared/ops'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { LinkPersonDialog } from '../components/LinkPersonDialog'
import { PersonForm } from '../components/PersonForm'
import { PersonPanel } from '../components/PersonPanel'
import { PhotoViewer } from '../components/PhotoViewer'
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
  const [viewing, setViewing] = useState<Id | null>(null)
  const [query, setQuery] = useState('')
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

  const addPhotos = async (pending: Promise<AddPhotosResult>) => {
    if (!focus) return
    try {
      const { items, skipped } = await pending
      if (items.length) {
        apply((t) => addMedia(t, items, focus.id))
        ui.toast(`Added ${items.length} photo${items.length === 1 ? '' : 's'} to ${displayName(focus)}.`, 'success')
      }
      if (skipped.length) ui.toast(`Skipped ${skipped.join(', ')}: only JPEG, PNG, GIF, WebP and AVIF images are supported.`, 'error')
    } catch (err) {
      ui.toast(`Couldn't add photos: ${(err as Error).message}`, 'error')
    }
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
          <span className={`save-status ${doc.status}`}>{statusText}</span>
        </div>
        <div className="topbar-right no-drag">
          <button className="icon-btn" disabled={!doc.canUndo} onClick={doc.undo} title="Undo (⌘Z / Ctrl+Z)"><Icon name="undo" /></button>
          <button className="icon-btn" disabled={!doc.canRedo} onClick={doc.redo} title="Redo (⇧⌘Z / Ctrl+Y)"><Icon name="redo" /></button>
          <button className="btn" onClick={exportTree} title="Save a copy of this tree as a file"><Icon name="export" size={16} /> Export</button>
          <ThemeToggle value={theme} onChange={onTheme} />
        </div>
      </header>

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
              onAddParent={() => setForm({ mode: 'relative', anchorId: focus.id, role: 'parent' })} />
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
            onAddPhotos: () => addPhotos(api.choosePhotos(tree.id)),
            onDropPhotos: (files) => addPhotos(api.addPhotoFiles(tree.id, files.map((f) => api.pathForFile(f)).filter(Boolean))),
            onOpenPhoto: setViewing
          }} />
        )}
      </div>

      {form && formProps && <PersonForm key={JSON.stringify(form)} {...formProps} onSave={saveForm} onCancel={() => setForm(null)} />}
      {viewing && focus && tree.media.some((m) => m.id === viewing) && (
        <PhotoViewer key={viewing} tree={tree} media={tree.media.find((m) => m.id === viewing)!} personId={focus.id}
          photos={mediaForPerson(tree, focus.id)}
          onSave={(id, patch) => apply((t) => updateMedia(t, id, patch))}
          onSetPortrait={(mediaId) => apply((t) => setPortrait(t, focus.id, mediaId))}
          onDelete={deletePhoto}
          onNavigate={setViewing}
          onClose={() => setViewing(null)} />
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
