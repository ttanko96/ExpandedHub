import type { RepositoryRef } from '@shared/registry-schema'
import type { InstalledRecord, ReleaseInfo } from '@shared/types'
import type { ReleaseProvider, RepoSnapshot } from './release-provider'

/**
 * Demo data for offline UI work. Versions and dates are illustrative only —
 * they are NOT read from GitHub. Enabled with Settings → Advanced → Demo mode.
 */
const MOCK_RELEASES: Record<string, Omit<ReleaseInfo, 'htmlUrl'>> = {
  'FishB0nes98/Tekken3Recompiled': {
    version: '1.0.0',
    tag: 'v1.0.0',
    name: 'Tekken3Recompiled 1.0.0',
    publishedAt: '2026-10-02T18:00:00Z',
    notes: '### Mock release\n- Native builds for Windows, macOS and Linux\n- Controller hot-plug support\n- Fixes for widescreen HUD scaling',
    prerelease: false,
    assets: []
  },
  'omarma/tekken3-expanded': {
    version: '1.6.5',
    tag: 'v1.6.5',
    name: 'Tekken 3 Expanded v1.6.5',
    publishedAt: '2026-12-20T19:17:40Z',
    notes: "### Mock release\n- King's Tekken 5 DR moveset\n- DR win poses with DR's cameras\n- PS2 strong-hit effects for every TTT fighter",
    prerelease: false,
    assets: [
      { name: 'Tekken3Expanded-1.6.5-Windows.zip', size: 101_488_003, downloadUrl: 'https://example.invalid/mock.zip' }
    ]
  },
  'ttanko96/t3-expanded-addons': {
    version: '1.2.5',
    tag: 'v1.2.5',
    name: 'TMST 1.2.5',
    publishedAt: '2026-12-20T16:00:00Z',
    notes: '### Mock release\n- Jukebox and Photo Mode\n- Tournament Mode and VS Mode+\n- Tekken 2 and Tekken 1 music and stages from your discs',
    prerelease: false,
    assets: [
      { name: 'tmst-1.2.5-windows.zip', size: 3_400_000, downloadUrl: 'https://example.invalid/mock.zip' },
      { name: 'tmst-1.2.5-linux.zip', size: 3_300_000, downloadUrl: 'https://example.invalid/mock.zip' },
      { name: 'tmst-1.2.5-macos.zip', size: 3_350_000, downloadUrl: 'https://example.invalid/mock.zip' }
    ]
  },
  'Jarkins556/Jarkins-Add-Ons-for-Tekken-3-Expanded': {
    version: '0.3.1',
    tag: 'v0.3.1',
    name: 'Jarkins alpha 0.3.1',
    publishedAt: '2026-12-13T20:24:52Z',
    notes: '### Mock release\n- Jarkins Lab: input display and damage readouts\n- Skin mods for the stock fighters and the guests',
    prerelease: true,
    assets: [{ name: 'Jarkins-Alpha-0.3.1.zip', size: 15_760_980, downloadUrl: 'https://example.invalid/mock.zip' }]
  }
}

/** Demo installed state, so every status can be seen in phase 1. Not written to disk. */
export const MOCK_INSTALLED: InstalledRecord[] = [
  {
    projectId: 'tekken3-recompiled',
    version: '1.0.0',
    installedAt: '2026-10-05T10:00:00Z',
    installPath: 'C:/ExpandedHub/installs/tekken3-recompiled'
  },
  {
    projectId: 'tekken3-expanded',
    version: '1.6.0',
    installedAt: '2026-12-14T10:00:00Z',
    installPath: 'C:/ExpandedHub/installs/tekken3-expanded'
  },
  // Add-ons inside it. Jarkins 0.3.1 does not work with the 1.6.5 update (registry `incompatible`):
  // the demo shows its red "remove before updating" card.
  {
    projectId: 'tmst-addon',
    version: '1.2.5',
    installedAt: '2026-12-20T17:00:00Z',
    installPath: 'C:/ExpandedHub/installs/tekken3-expanded/addons/tmst'
  },
  {
    projectId: 'jarkins-addon',
    version: '0.3.1',
    installedAt: '2026-12-14T09:00:00Z',
    installPath: 'C:/ExpandedHub/installs/tekken3-expanded/addons/jarkins'
  }
]

export class MockReleaseProvider implements ReleaseProvider {
  readonly id = 'mock' as const

  async fetch(repo: RepositoryRef): Promise<RepoSnapshot> {
    await new Promise((r) => setTimeout(r, 250 + Math.random() * 450)) // feel like a network call
    const key = `${repo.owner}/${repo.name}`
    const r = MOCK_RELEASES[key]
    const release: ReleaseInfo | null = r ? { ...r, htmlUrl: `https://github.com/${key}/releases/tag/${r.tag}` } : null
    return { release, commit: null, etags: {}, pinned: repo.pinTag ?? null }
  }

  rateLimit() {
    return null
  }
}
