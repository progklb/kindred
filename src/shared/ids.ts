/** Random, collision-safe ids. Prefixed so ids are easy to recognise in files. */
export function newId(prefix: 'tree' | 'per' | 'rel' | 'med' | 'col' | 'note' | 'doc'): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
}

export function nowIso(): string {
  return new Date().toISOString()
}
