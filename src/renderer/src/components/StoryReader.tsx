import type { FamilyTree, Person } from '@shared/model'
import { displayName, lifespan } from '@shared/ops'
import { Avatar } from './Avatar'
import { Icon } from './Icon'
import { Modal } from './Modal'
import { RichText } from './RichText'

/** A person's life story in a wide, book-like reading view. */
export function StoryReader({ tree, person, onEdit, onClose }: { tree: FamilyTree; person: Person; onEdit: () => void; onClose: () => void }) {
  return (
    <Modal title="Life story" onClose={onClose} width={780} tall
      footer={<>
        <button className="btn" onClick={onEdit}><Icon name="edit" size={16} /> Edit</button>
        <span className="footer-spacer" />
        <button className="btn btn-primary" onClick={onClose}>Done</button>
      </>}>
      <article className="story">
        <header className={`story-head sex-${person.sex}`}>
          <Avatar tree={tree} person={person} className="panel-avatar story-avatar" />
          <div>
            <h2>{displayName(person)}</h2>
            <div className="panel-sub">{lifespan(person) || (person.isLiving ? 'Living' : '')}</div>
          </div>
        </header>
        <RichText text={person.notes ?? ''} className="story-text" />
      </article>
    </Modal>
  )
}
