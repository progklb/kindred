import { useState } from 'react'
import type { FamilyTree } from '@shared/model'
import { UiProvider } from './components/Ui'
import { TreesScreen } from './screens/TreesScreen'
import { Workspace } from './screens/Workspace'
import { useTheme } from './state/theme'

export function App() {
  const [theme, setTheme] = useTheme()
  const [open, setOpen] = useState<FamilyTree | null>(null)
  const platform = navigator.userAgent.includes('Mac') ? 'mac' : 'other'

  return (
    <UiProvider>
      <div className={`app platform-${platform}`}>
        {open ? (
          <Workspace key={open.id} initial={open} theme={theme} onTheme={setTheme} onClose={() => setOpen(null)} />
        ) : (
          <TreesScreen theme={theme} onTheme={setTheme} onOpen={setOpen} />
        )}
      </div>
    </UiProvider>
  )
}
