import { addonConflict, type AddonConflict } from '@shared/addon-compat'
import type { ProjectDefinition } from '@shared/registry-schema'
import { isNewer } from '@shared/status'
import type { ProjectState } from '@shared/types'
import { useHub } from '../store/hub-store'

/**
 * An installed add-on that has to be removed because of compatibility: it does
 * not work with its host's installed version (`now`), or with the host's new
 * version waiting as an update (`beforeUpdate`), whose build it would stop.
 */
export interface RemovalNeeded extends AddonConflict {
  beforeUpdate: boolean
}

export function removalNeeded(
  addon: ProjectDefinition,
  projects: ProjectDefinition[],
  states: Record<string, ProjectState | undefined>
): RemovalNeeded | null {
  const hostId = addon.install?.installInto?.project
  const version = states[addon.id]?.installed?.version
  const host = hostId ? projects.find((p) => p.id === hostId) : undefined
  const hostState = hostId ? states[hostId] : undefined
  if (!host || !version || !hostState?.installed) return null
  const now = addonConflict(addon, version, host, hostState.installed.version)
  if (now) return { ...now, beforeUpdate: false }
  // The host's newer release, offered as an update (or being installed right now).
  const latest = hostState.latest?.version
  const next = latest && isNewer(latest, hostState.installed.version) ? addonConflict(addon, version, host, latest) : null
  return next ? { ...next, beforeUpdate: true } : null
}

/** This add-on, if it has to be removed (see `removalNeeded`). */
export function useRemovalNeeded(addon: ProjectDefinition): RemovalNeeded | null {
  const projects = useHub((s) => s.projects)
  const states = useHub((s) => s.states)
  return removalNeeded(addon, projects, states)
}

/** The installed add-ons of `host` that have to be removed before it can be updated or built. */
export function useAddonsToRemove(host: ProjectDefinition): RemovalNeeded[] {
  const projects = useHub((s) => s.projects)
  const states = useHub((s) => s.states)
  return projects
    .filter((p) => p.install?.installInto?.project === host.id)
    .map((p) => removalNeeded(p, projects, states))
    .filter((c): c is RemovalNeeded => c !== null)
}

/** One line for the card: what to do and why. */
export function removalText(c: RemovalNeeded): string {
  return c.beforeUpdate
    ? `Remove before updating ${c.hostName} to ${c.hostVersion}: version ${c.addonVersion} does not work with it.`
    : `Version ${c.addonVersion} does not work with ${c.hostName} ${c.hostVersion}: remove it.`
}
