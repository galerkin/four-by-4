export function downloadJson(value: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type ShareJsonResult = 'shared' | 'downloaded' | 'cancelled'

export function canShareJsonFile(filename = 'pack.json'): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false
  if (typeof File === 'undefined') return false
  try {
    return navigator.canShare({ files: [new File(['{}'], filename, { type: 'application/json' })] })
  } catch {
    return false
  }
}

/** Shares via OS share sheet when supported (e.g. mobile Drive/agent apps), otherwise downloads. */
export async function shareOrDownloadJson(value: unknown, filename: string, title?: string): Promise<ShareJsonResult> {
  if (canShareJsonFile(filename)) {
    const file = new File([JSON.stringify(value, null, 2) + '\n'], filename, { type: 'application/json' })
    try {
      await navigator.share({ files: [file], title: title ?? filename })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      if (error && typeof error === 'object' && 'name' in error && error.name === 'AbortError') return 'cancelled'
    }
  }
  downloadJson(value, filename)
  return 'downloaded'
}
