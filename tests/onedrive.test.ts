import { describe, expect, it, vi } from 'vitest'
import { inOneDrive, localReplacements } from '../src/shared/onedrive'
import { retryFileChange } from '../src/main/services/file-retry'
import { createDefaultDirectories, defaultDirectories } from '../src/main/services/settings-service'
import { app } from 'electron'
import { mkdtempSync, statSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { paths } from '../src/main/services/paths'
import { join } from 'node:path'

vi.mock('electron', () => ({ app: {
  isPackaged: false, getAppPath: vi.fn(() => 'project'), getPath: () => join('installed', 'ExpandedHub.exe')
} }))

const info = {
  name: 'ExpandedHub', version: '', electron: '', userDataPath: '', platform: 'win32' as const,
  oneDriveRoots: ['D:\\Company Sync\\'],
  defaultDirectories: defaultDirectories(),
  defaultRoot: paths.defaultRoot(), defaultFoldersUnavailable: false
}

describe('working directories', () => {
  it('uses the project in dev and the executable directory in packaged builds', () => {
    const root = join('project', 'Data')
    expect(paths.defaultRoot()).toBe(root)
    expect(info.defaultDirectories.installs).toBe(join(root, 'installs'))
    Object.assign(app, { isPackaged: true })
    try {
      expect(paths.defaultRoot()).toBe(join('installed', 'Data'))
    } finally {
      Object.assign(app, { isPackaged: false })
    }
  })

  it('creates all five folders and accepts an existing tree', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hub-data-'))
    vi.mocked(app.getAppPath).mockReturnValue(dir)
    try {
      await createDefaultDirectories()
      await createDefaultDirectories()
      for (const name of ['installs', 'downloads', 'temp', 'build-env', 'apk']) {
        expect(statSync(join(dir, 'Data', name)).isDirectory()).toBe(true)
      }
    } finally {
      vi.mocked(app.getAppPath).mockReturnValue('project')
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('matches Windows personal, business and custom roots at folder boundaries', () => {
    expect(inOneDrive('C:/Users/User/ONEDRIVE/Documents', info)).toBe(true)
    expect(inOneDrive('C:/OneDrive - Team/game', info)).toBe(true)
    expect(inOneDrive('d:/company sync/game', info)).toBe(true)
    expect(inOneDrive('D:/Company Sync Backup/OneDriveCopy', info)).toBe(false)
    expect(inOneDrive('/home/OneDrive/game', { ...info, platform: 'linux' })).toBe(false)
  })

  it('only replaces affected paths and preserves custom folders', () => {
    const dirs = { ...info.defaultDirectories, installs: 'D:/Games', downloads: 'D:/Company Sync/downloads' }
    expect(localReplacements(dirs, info)).toEqual({ downloads: info.defaultDirectories.downloads })
    expect(dirs.installs).toBe('D:/Games')
  })
})

it('retries temporary sharing failures but reports disk errors immediately', async () => {
  const action = vi.fn().mockRejectedValueOnce({ code: 'EBUSY' }).mockResolvedValueOnce(undefined)
  await retryFileChange(action)
  expect(action).toHaveBeenCalledTimes(2)
  action.mockRejectedValueOnce({ code: 'ENOSPC' })
  await expect(retryFileChange(action)).rejects.toMatchObject({ code: 'ENOSPC' })
  expect(action).toHaveBeenCalledTimes(3)
})
