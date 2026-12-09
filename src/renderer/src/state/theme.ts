import { useEffect, useState } from 'react'
import type { ThemeSource } from '@shared/api'
import { api } from '../api'

const KEY = 'kindred.theme'

/** Light/dark/system preference, remembered between launches. */
export function useTheme(): [ThemeSource, (t: ThemeSource) => void] {
  const [source, setSource] = useState<ThemeSource>(() => (localStorage.getItem(KEY) as ThemeSource) || 'system')

  useEffect(() => {
    localStorage.setItem(KEY, source)
    api.setThemeSource(source)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = source === 'dark' || (source === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [source])

  return [source, setSource]
}
