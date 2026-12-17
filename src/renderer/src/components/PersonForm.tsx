import { useState } from 'react'
import type { DateQualifier, LifeEvent, Person, Sex } from '@shared/model'
import { formatEventDate, formatPartialDate, parseDateWithQualifier } from '@shared/dates'
import { displayName, type PersonDraft } from '@shared/ops'
import { Modal } from './Modal'

interface EventInput { text: string; qualifier: DateQualifier; place: string }

const toInput = (e?: LifeEvent): EventInput => ({
  text: formatPartialDate(e?.date),
  qualifier: e?.dateQualifier ?? 'exact',
  place: e?.place ?? ''
})

function fromInput(e: EventInput): LifeEvent | undefined {
  const ev: LifeEvent = {}
  const { date, qualifier } = parseDateWithQualifier(e.text)
  if (date) {
    ev.date = date
    const q = qualifier ?? e.qualifier
    if (q !== 'exact') ev.dateQualifier = q
  }
  if (e.place.trim()) ev.place = e.place.trim()
  return Object.keys(ev).length ? ev : undefined
}

const SEXES: { value: Sex; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'other', label: 'Other' },
  { value: 'unknown', label: 'Not sure' }
]

function EventFields({ label, value, onChange }: { label: string; value: EventInput; onChange: (v: EventInput) => void }) {
  const parsed = fromInput({ ...value, place: '' })
  const invalid = value.text.trim() !== '' && !parsed?.date
  return (
    <fieldset className="event-fields">
      <legend>{label}</legend>
      <div className="row">
        <label className="field" style={{ flex: '0 0 120px' }}>
          <span>Accuracy</span>
          <select value={value.qualifier} onChange={(e) => onChange({ ...value, qualifier: e.target.value as DateQualifier })}>
            <option value="exact">Exact</option>
            <option value="about">About</option>
            <option value="before">Before</option>
            <option value="after">After</option>
          </select>
        </label>
        <label className={`field ${invalid ? 'has-error' : ''}`} style={{ flex: 1 }}>
          <span>Date</span>
          <input value={value.text} placeholder="e.g. 1950, Mar 1950, 12/03/1950 or about 1925" onChange={(e) => onChange({ ...value, text: e.target.value })} />
          <small className="hint">
            {invalid ? "That date doesn't look right. Try 1950, Mar 1950 or 12/03/1950 (day first)." : parsed?.date ? `Saved as ${formatEventDate(parsed)}` : 'Leave blank if unknown. A year on its own is fine.'}
          </small>
        </label>
      </div>
      <label className="field">
        <span>Place</span>
        <input value={value.place} placeholder="Town, county, country" onChange={(e) => onChange({ ...value, place: e.target.value })} />
      </label>
    </fieldset>
  )
}

export interface PersonFormProps {
  title: string
  initial: PersonDraft
  saveLabel?: string
  /** Offered when adding a child: who is the other parent? */
  otherParentOptions?: Person[]
  onSave: (draft: PersonDraft, extra: { otherParentId?: string }) => void
  onCancel: () => void
}

export function PersonForm({ title, initial, saveLabel = 'Save', otherParentOptions, onSave, onCancel }: PersonFormProps) {
  const [givenNames, setGivenNames] = useState(initial.givenNames)
  const [surname, setSurname] = useState(initial.surname)
  const [birthSurname, setBirthSurname] = useState(initial.birthSurname ?? '')
  const [nickname, setNickname] = useState(initial.nickname ?? '')
  const [sex, setSex] = useState<Sex>(initial.sex)
  const [isLiving, setIsLiving] = useState(initial.isLiving)
  const [birth, setBirth] = useState(toInput(initial.birth))
  const [death, setDeath] = useState(toInput(initial.death))
  const [notes, setNotes] = useState(initial.notes ?? '')
  const [otherParentId, setOtherParentId] = useState(otherParentOptions?.[0]?.id ?? '')

  const badDate = [birth, ...(isLiving ? [] : [death])].some((e) => e.text.trim() && !parseDateWithQualifier(e.text).date)
  const hasName = (givenNames + surname + nickname).trim() !== ''

  const submit = () => {
    if (badDate || !hasName) return
    const draft: PersonDraft = { givenNames: givenNames.trim(), surname: surname.trim(), sex, isLiving }
    if (birthSurname.trim()) draft.birthSurname = birthSurname.trim()
    if (nickname.trim()) draft.nickname = nickname.trim()
    if (notes.trim()) draft.notes = notes.trim()
    const b = fromInput(birth)
    if (b) draft.birth = b
    const d = isLiving ? undefined : fromInput(death)
    if (d) draft.death = d
    onSave(draft, { otherParentId: otherParentId || undefined })
  }

  return (
    <Modal title={title} onClose={onCancel} width={600}
      footer={<>
        {!hasName && <span className="footer-hint">Add at least a first name or surname.</span>}
        <button className="btn" onClick={onCancel}>Cancel</button>
        <button className="btn btn-primary" disabled={badDate || !hasName} onClick={submit}>{saveLabel}</button>
      </>}>
      <form className="person-form" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <div className="row">
          <label className="field" style={{ flex: 1.3 }}>
            <span>First and middle names</span>
            <input autoFocus value={givenNames} onChange={(e) => setGivenNames(e.target.value)} />
          </label>
          <label className="field" style={{ flex: 1 }}>
            <span>Surname</span>
            <input value={surname} onChange={(e) => setSurname(e.target.value)} />
          </label>
        </div>
        <div className="row">
          <label className="field" style={{ flex: 1 }}>
            <span>Surname at birth <em>(if different)</em></span>
            <input value={birthSurname} onChange={(e) => setBirthSurname(e.target.value)} placeholder="e.g. maiden name" />
          </label>
          <label className="field" style={{ flex: 1 }}>
            <span>Known as</span>
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="Nickname" />
          </label>
        </div>

        <div className="row">
          <div className="field" style={{ flex: 1 }}>
            <span>Sex</span>
            <div className="segmented" role="radiogroup">
              {SEXES.map((s) => (
                <button type="button" key={s.value} role="radio" aria-checked={sex === s.value} className={sex === s.value ? 'on' : ''} onClick={() => setSex(s.value)}>{s.label}</button>
              ))}
            </div>
          </div>
          <div className="field" style={{ flex: '0 0 auto' }}>
            <span>Status</span>
            <div className="segmented" role="radiogroup">
              <button type="button" role="radio" aria-checked={isLiving} className={isLiving ? 'on' : ''} onClick={() => setIsLiving(true)}>Living</button>
              <button type="button" role="radio" aria-checked={!isLiving} className={!isLiving ? 'on' : ''} onClick={() => setIsLiving(false)}>Deceased</button>
            </div>
          </div>
        </div>

        {otherParentOptions && otherParentOptions.length > 0 && (
          <label className="field">
            <span>Other parent</span>
            <select value={otherParentId} onChange={(e) => setOtherParentId(e.target.value)}>
              {otherParentOptions.map((p) => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
              <option value="">Unknown or not in the tree</option>
            </select>
          </label>
        )}

        <EventFields label="Birth" value={birth} onChange={setBirth} />
        {!isLiving && <EventFields label="Death" value={death} onChange={setDeath} />}

        <label className="field">
          <span>Life story and notes</span>
          <textarea rows={notes.length > 300 ? 12 : 4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Stories, occupations, where the information came from…" />
          <small className="hint">Leave a blank line between paragraphs. Start a line with “•” or “-” for a list, or “#” for a heading. A line of “---” adds a divider. Links become clickable.</small>
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}
