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

/** Custom URL scheme the window uses to show stored photos: kindred-media://media/<treeId>/<file> */
export const MEDIA_SCHEME = 'kindred-media'

export function mediaUrl(treeId: string, file: string): string {
  return `${MEDIA_SCHEME}://media/${encodeURIComponent(treeId)}/${encodeURIComponent(file)}`
}
