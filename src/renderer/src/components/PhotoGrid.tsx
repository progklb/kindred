import type { FamilyTree, Id, MediaItem } from '@shared/model'
import { formatEventDate } from '@shared/dates'
import { mediaUrl } from '@shared/media'
import { Icon } from './Icon'

/** A grid of photo thumbnails. Portraits get a gold border; the main portrait a star. */
export function PhotoGrid({ tree, photos, onOpen, portraitIds = [], captions = false, columns = 3 }: {
  tree: FamilyTree
  photos: MediaItem[]
  onOpen: (mediaId: Id) => void
  portraitIds?: Id[]
  captions?: boolean
  columns?: number
}) {
  return (
    <ul className={`photo-grid ${captions ? 'with-captions' : ''}`} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {photos.map((m) => {
        const pi = portraitIds.indexOf(m.id)
        return (
          <li key={m.id}>
            <button onClick={() => onOpen(m.id)} title={m.description || 'Open photo'} className={pi >= 0 ? 'is-portrait' : ''}>
              <img src={mediaUrl(tree.id, m.file)} alt={m.description ?? ''} loading="lazy" draggable={false} />
              {pi === 0 && <span className="main-portrait" title="Main portrait"><Icon name="star" size={12} /></span>}
            </button>
            {captions && (
              <div className="caption">
                <span className="caption-text">{m.description?.split('\n')[0] || <span className="muted">No description</span>}</span>
                {m.date && <span className="caption-date">{formatEventDate({ date: m.date, dateQualifier: m.dateQualifier })}</span>}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
