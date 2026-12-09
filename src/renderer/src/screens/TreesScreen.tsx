import { useCallback, useEffect, useState } from 'react'
import type { ThemeSource } from '@shared/api'
import type { FamilyTree, TreeSummary } from '@shared/model'
import { createTree } from '@shared/ops'
import { api } from '../api'
import { Icon } from '../components/Icon'
import { ThemeToggle } from '../components/ThemeToggle'
import { useUi } from '../components/Ui'

function ago(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`
  return new Date(iso).toLocaleDateString()
}

/** The "profiles" screen: every tree the user keeps, as separate projects. */
export function TreesScreen({ theme, onTheme, onOpen }: { theme: ThemeSource; onTheme: (t: ThemeSource) => void; onOpen: (tree: FamilyTree) => void }) {
  const ui = useUi()
  const [trees, setTrees] = useState<TreeSummary[] | null>(null)
  const [menu, setMenu] = useState<string | null>(null)

  const refresh = useCallback(() => api.listTrees().then(setTrees), [])
  useEffect(() => {
    refresh()
  }, [refresh])
  useEffect(() => {
    const close = () => setMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])

  const open = async (id: string) => {
    try {
      onOpen(await api.loadTree(id))
    } catch (err) {
      ui.toast(`Couldn't open that tree: ${(err as Error).message}`, 'error')
    }
  }

  const create = async () => {
    const name = await ui.prompt({ title: 'New family tree', label: 'Name', placeholder: 'e.g. The Baker family', confirmLabel: 'Create tree' })
    if (!name) return
    const tree = createTree(name)
    await api.saveTree(tree)
    onOpen(tree)
  }

  const importTree = async () => {
    try {
      const result = await api.importTree()
      if (!result) return
      await refresh()
      const notes = [
        result.renamedId && 'You already had this tree, so it was added as a separate copy.',
        result.warnings.length && `${result.warnings.length} small problem(s) were fixed while importing.`
      ].filter(Boolean)
      ui.toast(`Imported “${result.tree.name}” with ${result.tree.people.length} people. ${notes.join(' ')}`, 'success')
      if (result.warnings.length) console.warn('Import warnings:', result.warnings)
    } catch (err) {
      ui.toast((err as Error).message.replace(/^Error invoking remote method '[^']+': (\w+: )?/, ''), 'error')
    }
  }

  const rename = async (t: TreeSummary) => {
    const name = await ui.prompt({ title: 'Rename tree', label: 'Name', initial: t.name, confirmLabel: 'Rename' })
    if (!name || name === t.name) return
    const tree = await api.loadTree(t.id)
    await api.saveTree({ ...tree, name, updatedAt: new Date().toISOString() })
    refresh()
  }

  const exportTree = async (t: TreeSummary) => {
    const path = await api.exportTree(await api.loadTree(t.id))
    if (path) ui.toast(`Exported to ${path}`, 'success')
  }

  const remove = async (t: TreeSummary) => {
    const ok = await ui.confirm({
      title: 'Delete tree?',
      message: <>“{t.name}” and its {t.peopleCount} people will be moved to your computer's Trash / Recycle Bin, so you can still restore it from there.</>,
      confirmLabel: 'Move to Trash',
      danger: true
    })
    if (!ok) return
    await api.deleteTree(t.id)
    refresh()
  }

  return (
    <div className="trees-screen">
      <header className="topbar drag">
        <div className="brand"><span className="brand-mark"><Icon name="tree" size={20} /></span> Kindred</div>
        <div className="topbar-right no-drag"><ThemeToggle value={theme} onChange={onTheme} /></div>
      </header>

      <div className="trees-content">
        <div className="trees-head">
          <div>
            <h1>Your family trees</h1>
            <p className="muted">Each tree is kept separately. Open one to explore and edit it.</p>
          </div>
          <div className="row">
            <button className="btn" onClick={importTree}><Icon name="import" size={16} /> Import</button>
            <button className="btn btn-primary" onClick={create}><Icon name="plus" size={16} /> New tree</button>
          </div>
        </div>

        {trees && trees.length === 0 && (
          <div className="welcome card">
            <div className="welcome-mark"><Icon name="tree" size={40} /></div>
            <h2>Welcome to Kindred</h2>
            <p>Kindred helps you record your family: who people are, when and where they lived, and how they're related. Start a new tree, or import one you exported earlier.</p>
            <div className="row center">
              <button className="btn btn-primary btn-large" onClick={create}><Icon name="plus" /> Start my first tree</button>
              <button className="btn btn-large" onClick={importTree}><Icon name="import" /> Import a file</button>
            </div>
          </div>
        )}

        <div className="tree-grid">
          {trees?.map((t) => (
            <div key={t.id} className="tree-card" role="button" tabIndex={0} onClick={() => open(t.id)} onKeyDown={(e) => e.key === 'Enter' && open(t.id)}>
              <div className="tree-card-mark"><Icon name="tree" size={22} /></div>
              <h3>{t.name}</h3>
              {t.description && <p className="muted">{t.description}</p>}
              <div className="tree-card-meta">{t.peopleCount} {t.peopleCount === 1 ? 'person' : 'people'} · edited {ago(t.updatedAt)}</div>
              <button className="icon-btn tree-card-menu" title="More" onClick={(e) => { e.stopPropagation(); setMenu(menu === t.id ? null : t.id) }}>
                <Icon name="more" />
              </button>
              {menu === t.id && (
                <div className="menu" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => { setMenu(null); rename(t) }}><Icon name="edit" size={15} /> Rename</button>
                  <button onClick={() => { setMenu(null); exportTree(t) }}><Icon name="export" size={15} /> Export…</button>
                  <button className="danger" onClick={() => { setMenu(null); remove(t) }}><Icon name="trash" size={15} /> Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>

        <footer className="trees-footer">
          <button className="btn btn-ghost btn-small" onClick={() => api.revealDataFolder()}><Icon name="folder" size={15} /> Show where trees are stored</button>
        </footer>
      </div>
    </div>
  )
}
