import { AlertTriangle, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { inOneDrive } from '@shared/onedrive'
import { useHub } from '../../store/hub-store'

export function FolderWarning() {
  const { appInfo, settings, states } = useHub()
  const [dismissed, setDismissed] = useState(false)
  if (dismissed || !settings || !appInfo) return null

  const dirs = Object.values(settings.directories)
  const synced = dirs.some((dir) => inOneDrive(dir, appInfo))
  const installed = Object.values(states).some((state) => inOneDrive(state.installed?.installPath, appInfo))
  const unavailable = appInfo.defaultFoldersUnavailable &&
    Object.values(appInfo.defaultDirectories).some((dir) => dirs.includes(dir))
  if (!synced && !installed && !unavailable) return null

  return (
    <aside role="alert" className="relative flex items-center gap-3 border-b border-amber-500/30 bg-ink-850 px-6 py-3 text-sm text-amber-300">
      <AlertTriangle size={18} className="shrink-0" />
      <div className="flex-1">
        {unavailable && 'The Hub could not access its data folders. Choose writable folders. '}
        {(synced || installed) && 'OneDrive sync can interrupt downloads, builds and updates. '}
        {synced && 'Choose local working folders. '}
        {installed && 'An installed game is in OneDrive and will still update there.'}
      </div>
      <Link className="underline" to="/settings?section=directories">Review folders</Link>
      <button aria-label="Dismiss until restart" onClick={() => setDismissed(true)}><X size={16} /></button>
    </aside>
  )
}
