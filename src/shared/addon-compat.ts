import semver from 'semver'
import type { ProjectDefinition } from './registry-schema'
import { normalizeVersion } from './status'

/** An add-on version that does not work with a version of the project it goes into. */
export interface AddonConflict {
  addonId: string
  addonName: string
  addonVersion: string
  hostId: string
  hostName: string
  hostVersion: string
  note: string | null
}

function cmp(a: string, b: string): number | null {
  const x = semver.valid(normalizeVersion(a))
  const y = semver.valid(normalizeVersion(b))
  return x && y ? semver.compare(x, y) : null
}

/** The registry's `incompatible` entry that `addonVersion` with `hostVersion` falls under, if any. */
export function addonConflict(
  addon: ProjectDefinition,
  addonVersion: string | null | undefined,
  host: ProjectDefinition,
  hostVersion: string | null | undefined
): AddonConflict | null {
  if (!addonVersion || !hostVersion || addon.install?.installInto?.project !== host.id) return null
  for (const rule of addon.install.incompatible ?? []) {
    const upTo = cmp(addonVersion, rule.upTo)
    const from = cmp(hostVersion, rule.hostFrom)
    if (upTo !== null && upTo <= 0 && from !== null && from >= 0) {
      return {
        addonId: addon.id,
        addonName: addon.name,
        addonVersion: normalizeVersion(addonVersion),
        hostId: host.id,
        hostName: host.name,
        hostVersion: normalizeVersion(hostVersion),
        note: rule.note ?? null
      }
    }
  }
  return null
}

/** The installed add-ons of `host` that do not work with `hostVersion`. */
export function hostConflicts(
  projects: ProjectDefinition[],
  host: ProjectDefinition,
  hostVersion: string | null | undefined,
  installedVersions: Record<string, string | null | undefined>
): AddonConflict[] {
  return projects
    .map((p) => addonConflict(p, installedVersions[p.id], host, hostVersion))
    .filter((c): c is AddonConflict => c !== null)
}

/** `: <note>.` with one full stop, or `.` without a note. */
const because = (note: string | null) => (note ? `: ${note}${/[.!?]$/.test(note) ? '' : '.'}` : '.')

/**
 * What the user is told about a conflict: `host` before updating or building the
 * host (or when its build failed), `addon` before installing the add-on itself.
 */
export function conflictText(c: AddonConflict, side: 'host' | 'addon' = 'host'): string {
  if (side === 'addon') {
    return (
      `${c.addonName} ${c.addonVersion} does not work with ${c.hostName} ${c.hostVersion}` +
      because(c.note) +
      ` Its setup would stop ${c.hostName}'s build. Wait for a ${c.addonName} version made for ${c.hostName} ${c.hostVersion}.`
    )
  }
  return (
    `${c.addonName} ${c.addonVersion} does not work with ${c.hostName} ${c.hostVersion}` +
    because(c.note) +
    ` With it installed, ${c.hostName}'s build stops. Uninstall ${c.addonName} first (Uninstall on its page),` +
    ` then install it again once a version made for ${c.hostName} ${c.hostVersion} is out.`
  )
}
