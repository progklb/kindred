import { useState } from 'react'
import type { Collection, FamilyTree, Id, MediaItem } from '@shared/model'
import { allMedia, displayName, mediaInCollection, personById, unsortedMedia } from '@shared/ops'
import { Icon } from '../components/Icon'
import { PhotoGrid } from '../components/PhotoGrid'

/** Which group of photos the library is showing. */
export type LibraryView = { kind: 'all' } | { kind: 'unsorted' } | { kind: 'collection'; id: Id }

export function photosForView(tree: FamilyTree, view: LibraryView): MediaItem[] {
  if (view.kind === 'collection') return mediaInCollection(tree, view.id)
  if (view.kind === 'unsorted') return unsortedMedia(tree)
  return allMedia(tree)
}

/**
 * The tree's photo library: every photo, grouped into collections such as
 * "Family photos" or "Dad's youth". Replaces the tree view while open.
 */
export function PhotoLibrary({ tree, view, onView, onOpen, onAddPhotos, onDropPhotos, onNewCollection, onEditCollection, onDeleteCollection, onGoToPerson }: {
  tree: FamilyTree
  view: LibraryView
  onView: (v: LibraryView) => void
  onOpen: (mediaId: Id, list: MediaItem[]) => void
  onAddPhotos: (collectionId?: Id) => void
  onDropPhotos: (files: File[], collectionId?: Id) => void
  onNewCollection: () => void
  onEditCollection: (c: Collection) => void
  onDeleteCollection: (c: Collection) => void
  onGoToPerson: (id: Id) => void
}) {
  const [dropping, setDropping] = useState(false)
  const collection = view.kind === 'collection' ? tree.collections.find((c) => c.id === view.id) : undefined
  const photos = photosForView(tree, collection ? view : view.kind === 'collection' ? { kind: 'all' } : view)
  const collectionId = collection?.id
  const title = collection?.name ?? (view.kind === 'unsorted' ? 'Not in a collection' : 'All photos')
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')
  const sortedCollections = [...tree.collections].sort((a, b) => a.name.localeCompare(b.name))

  const navItem = (v: LibraryView, label: string, count: number, icon: 'image' | 'album' | 'folder') => {
    const on = v.kind === view.kind && (v.kind !== 'collection' || (view.kind === 'collection' && view.id === v.id))
    return (
      <li key={v.kind === 'collection' ? v.id : v.kind}>
        <button className={on ? 'on' : ''} onClick={() => onView(v)}>
          <Icon name={icon} size={16} />
          <span className="lib-name">{label}</span>
          <span className="lib-count">{count}</span>
        </button>
      </li>
    )
  }

  return (
    <div className="library">
      <nav className="sidebar library-nav">
        <ul className="lib-list">
          {navItem({ kind: 'all' }, 'All photos', tree.media.length, 'image')}
          {navItem({ kind: 'unsorted' }, 'Not in a collection', unsortedMedia(tree).length, 'folder')}
        </ul>
        <div className="sidebar-count">Collections</div>
        <ul className="lib-list people-list">
          {sortedCollections.map((c) => navItem({ kind: 'collection', id: c.id }, c.name, mediaInCollection(tree, c.id).length, 'album'))}
          {!tree.collections.length && <li className="empty">Group photos into collections like “Family photos” or “Dad's youth”.</li>}
        </ul>
        <button className="btn add-person" onClick={onNewCollection}><Icon name="plus" size={16} /> New collection</button>
      </nav>

      <main className={`library-main ${dropping ? 'dropping' : ''}`}
        onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); setDropping(true) } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false) }}
        onDrop={(e) => {
          if (!hasFiles(e)) return
          e.preventDefault()
          setDropping(false)
          onDropPhotos([...e.dataTransfer.files], collectionId)
        }}>
        {dropping && <div className="drop-hint">Drop photos to add them{collection ? ` to “${collection.name}”` : ''}</div>}
        <header className="library-head">
          <div>
            <h2>{title}</h2>
            {collection?.description && <p className="muted">{collection.description}</p>}
            {collection && collection.personIds.length > 0 && (
              <p className="about-people">About{' '}
                {collection.personIds.map((id, i) => {
                  const p = personById(tree, id)
                  return p && <span key={id}>{i > 0 && ', '}<button className="link" onClick={() => onGoToPerson(id)}>{displayName(p)}</button></span>
                })}
              </p>
            )}
          </div>
          <div className="row">
            {collection && <>
              <button className="icon-btn" title="Edit collection" onClick={() => onEditCollection(collection)}><Icon name="edit" /></button>
              <button className="icon-btn danger" title="Delete collection (keeps the photos)" onClick={() => onDeleteCollection(collection)}><Icon name="trash" /></button>
            </>}
            <button className="btn btn-primary" onClick={() => onAddPhotos(collectionId)}><Icon name="plus" size={16} /> Add photos</button>
          </div>
        </header>

        {photos.length ? (
          <PhotoGrid tree={tree} photos={photos} captions columns={4} onOpen={(id) => onOpen(id, photos)} />
        ) : (
          <div className="welcome">
            <div className="welcome-mark"><Icon name="image" size={36} /></div>
            <h2>{collection ? 'This collection is empty' : 'No photos yet'}</h2>
            <p>Add photos with the button above, or drag them here from your computer. Then click a photo to describe it, say who's in it and pick portraits.</p>
          </div>
        )}
      </main>
    </div>
  )
}
