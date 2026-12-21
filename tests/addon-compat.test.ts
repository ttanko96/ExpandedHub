import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ProjectDefinition } from '../src/shared/registry-schema'
import { addonConflict, conflictText, hostConflicts } from '../src/shared/addon-compat'

const read = (id: string) => ProjectDefinition.parse(JSON.parse(readFileSync(`registry/projects/${id}.json`, 'utf8')))
const expanded = read('tekken3-expanded')
const jarkins = read('jarkins-addon')
const tmst = read('tmst-addon')
const projects = [expanded, jarkins, tmst]

describe('add-on compatibility (registry `incompatible`)', () => {
  it('Jarkins 0.3.1 breaks Tekken 3 Expanded 1.6.5 and later, not 1.6.0', () => {
    expect(addonConflict(jarkins, '0.3.1', expanded, '1.6.5')).toMatchObject({ addonId: 'jarkins-addon', hostVersion: '1.6.5' })
    expect(addonConflict(jarkins, 'v0.3.1', expanded, 'v1.7.0')).not.toBeNull()
    expect(addonConflict(jarkins, '0.3.1', expanded, '1.6.0')).toBeNull()
  })

  it('a newer Jarkins is assumed to work', () => {
    expect(addonConflict(jarkins, '0.3.2', expanded, '1.6.5')).toBeNull()
    expect(addonConflict(jarkins, '0.4.0', expanded, '1.6.5')).toBeNull()
  })

  it('unknown versions never warn', () => {
    expect(addonConflict(jarkins, null, expanded, '1.6.5')).toBeNull()
    expect(addonConflict(jarkins, '0.3.1', expanded, undefined)).toBeNull()
  })

  it('lists only the installed add-ons that break the host version', () => {
    const installed = { 'tekken3-expanded': '1.6.0', 'tmst-addon': '1.2.5', 'jarkins-addon': '0.3.1' }
    expect(hostConflicts(projects, expanded, '1.6.5', installed).map((c) => c.addonId)).toEqual(['jarkins-addon'])
    expect(hostConflicts(projects, expanded, '1.6.0', installed)).toEqual([])
    expect(hostConflicts(projects, expanded, '1.6.5', { 'tmst-addon': '1.2.5' })).toEqual([])
  })

  it('tells the user what to do', () => {
    const c = addonConflict(jarkins, '0.3.1', expanded, '1.6.5')!
    expect(conflictText(c)).toMatch(/Jarkins Add-On 0\.3\.1 does not work with Tekken 3 Expanded 1\.6\.5.*Uninstall Jarkins Add-On first/)
    expect(conflictText(c)).toMatch(/'select_guest'\)\. With it installed/)
    expect(conflictText(c, 'addon')).toMatch(/Wait for a Jarkins Add-On version made for Tekken 3 Expanded 1\.6\.5/)
  })
})
