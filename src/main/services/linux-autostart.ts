import { promises as fs } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** `~/.config/autostart/expandedhub.desktop` (XDG_CONFIG_HOME): started at login by the desktop. */
export function autostartFile(env: NodeJS.ProcessEnv = process.env): string {
  return join(env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'autostart', 'expandedhub.desktop')
}

/** Exec= quoting of the Desktop Entry spec: the path in double quotes, `"`, `` ` ``, `$` and `\` escaped. */
export function desktopExec(path: string): string {
  return `"${path.replace(/(["`$\\])/g, '\\$1')}"`
}

export function autostartEntry(appImage: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=ExpandedHub',
    'Comment=Mod manager and updater for Tekken 3 community projects',
    `Exec=${desktopExec(appImage)}`,
    'Terminal=false',
    'X-GNOME-Autostart-enabled=true',
    ''
  ].join('\n')
}

/**
 * Linux has no login items: "Launch on startup" writes (or removes) an
 * autostart entry for the AppImage. Only an AppImage has a fixed path to start.
 */
export async function setLinuxAutostart(enabled: boolean, appImage: string | undefined): Promise<void> {
  const file = autostartFile()
  if (!enabled || !appImage) {
    await fs.rm(file, { force: true })
    return
  }
  await fs.mkdir(join(file, '..'), { recursive: true })
  await fs.writeFile(file, autostartEntry(appImage), 'utf8')
}
