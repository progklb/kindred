import type { ThemeSource } from '@shared/api'
import { Icon } from './Icon'

const OPTIONS: { value: ThemeSource; icon: 'sun' | 'moon' | 'monitor'; label: string }[] = [
  { value: 'light', icon: 'sun', label: 'Light' },
  { value: 'system', icon: 'monitor', label: 'Match system' },
  { value: 'dark', icon: 'moon', label: 'Dark' }
]

export function ThemeToggle({ value, onChange }: { value: ThemeSource; onChange: (t: ThemeSource) => void }) {
  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Appearance">
      {OPTIONS.map((o) => (
        <button key={o.value} role="radio" aria-checked={value === o.value} className={value === o.value ? 'on' : ''} title={o.label} onClick={() => onChange(o.value)}>
          <Icon name={o.icon} size={15} />
        </button>
      ))}
    </div>
  )
}
