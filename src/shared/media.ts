/** Image types Kindred can show. (HEIC isn't supported by the app's browser engine.) */
export const IMAGE_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif'
}

export const IMAGE_EXTENSIONS = Object.keys(IMAGE_TYPES).map((e) => e.slice(1))

/**
 * Document types that can be attached to people. PDFs are shown inside the
 * app; the others open in the computer's own app for them.
 */
export const DOCUMENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.rtf': 'application/rtf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.odt': 'application/vnd.oasis.opendocument.text',
  '.pages': 'application/vnd.apple.pages',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.csv': 'text/csv',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.mhtml': 'multipart/related',
  '.webarchive': 'application/x-webarchive'
}

export const DOCUMENT_EXTENSIONS = Object.keys(DOCUMENT_TYPES).map((e) => e.slice(1))

export const isPdf = (mimeType: string) => mimeType === 'application/pdf'

/** "doc_ab12.pdf" or "Report.docx" → "PDF", "DOCX" */
export function documentKind(file: string): string {
  const ext = file.includes('.') ? file.slice(file.lastIndexOf('.') + 1) : ''
  return ext.toUpperCase() || 'FILE'
}

export function formatBytes(n: number | undefined): string {
  if (!n) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
}

/** Custom URL scheme the window uses to show stored photos: kindred-media://media/<treeId>/<file> */
export const MEDIA_SCHEME = 'kindred-media'

export function mediaUrl(treeId: string, file: string): string {
  return `${MEDIA_SCHEME}://media/${encodeURIComponent(treeId)}/${encodeURIComponent(file)}`
}
