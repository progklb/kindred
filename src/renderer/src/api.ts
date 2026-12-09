import type { KindredApi } from '@shared/api'

declare global {
  interface Window {
    kindred: KindredApi
  }
}

/** Typed access to the app process. See src/shared/api.ts. */
export const api: KindredApi = window.kindred
