import type { AppInfo, AppSettings } from './types'

// The renderer has no Node path API. Compare complete Windows path segments.
function normalize(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

export function inOneDrive(path: string | null | undefined, info: AppInfo | null): boolean {
  if (!path || info?.platform !== 'win32') return false
  const value = normalize(path)
  return value.split('/').some((part) => /^onedrive(?: - .+)?$/.test(part)) ||
    info.oneDriveRoots.some((root) => (value + '/').startsWith(normalize(root) + '/'))
}

export function localReplacements(dirs: AppSettings['directories'], info: AppInfo) {
  const patch: Partial<typeof dirs> = {}
  for (const key of Object.keys(info.defaultDirectories) as (keyof typeof dirs)[]) {
    const local = info.defaultDirectories[key]
    if (inOneDrive(dirs[key], info) && !inOneDrive(local, info)) patch[key] = local
  }
  return patch
}
