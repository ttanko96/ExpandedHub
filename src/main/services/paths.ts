import { app } from 'electron'
import { dirname, join } from 'node:path'

/** In development use the project, never node_modules/electron. AppImage mounts are read-only. */
function defaultRoot(): string {
  if (!app.isPackaged) return join(app.getAppPath(), 'Data')
  const image = process.platform === 'linux' && process.env.APPIMAGE
  return join(dirname(image || app.getPath('exe')), 'Data')
}

/** Central place for every filesystem location the app uses. */
export const paths = {
  /** Curated project registry. Shipped next to the app when packaged. */
  registry: () => (app.isPackaged ? join(process.resourcesPath, 'registry') : join(app.getAppPath(), 'registry')),
  userData: () => app.getPath('userData'),
  settingsFile: () => join(app.getPath('userData'), 'settings.json'),
  installedFile: () => join(app.getPath('userData'), 'installed.json'),
  releaseCacheFile: () => join(app.getPath('userData'), 'cache', 'releases.json'),
  defaultRoot
}
