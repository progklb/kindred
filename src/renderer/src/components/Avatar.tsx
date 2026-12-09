import type { FamilyTree, Person } from '@shared/model'
import { mediaUrl } from '@shared/media'
import { portraitOf } from '@shared/ops'

export function initials(p: Person): string {
  const parts = [p.givenNames.trim().split(/\s+/)[0], p.surname.trim()].filter(Boolean)
  return parts.map((s) => s[0]!.toUpperCase()).join('') || (p.nickname?.[0]?.toUpperCase() ?? '?')
}

/** A person's portrait photo, or their initials in a tinted circle. */
export function Avatar({ tree, person, className }: { tree: FamilyTree; person: Person; className: string }) {
  const portrait = portraitOf(tree, person)
  return (
    <span className={`${className} ${portrait ? 'has-photo' : ''}`}>
      {portrait ? <img src={mediaUrl(tree.id, portrait.file)} alt="" draggable={false} /> : initials(person)}
    </span>
  )
}
