import { existsSync, readdirSync, readFileSync, readlinkSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ app: { getVersion: () => '0.1.0', getName: () => 'ExpandedHub', isPackaged: false }, net: {}, shell: {} }))

import { availableOn, osName, ProjectDefinition, toolDetect } from '@shared/registry-schema'
import { extractArchive, extractTarGz, isTarGz } from '../src/main/services/downloads/extract-tar'
import { pickInstaller } from '../src/main/services/hub-updater'
import { autostartEntry, autostartFile, desktopExec } from '../src/main/services/linux-autostart'
import { tempDir } from './helpers'

/** Minimal ustar writer for fixtures: files, folders, symlinks and pax long names. */
function makeTar(entries: { name: string; data?: string; type?: '0' | '2' | '5'; link?: string; mode?: number; pax?: boolean }[]): Buffer {
  const blocks: Buffer[] = []
  const header = (name: string, size: number, type: string, link = '', mode = 0o644) => {
    const h = Buffer.alloc(512)
    h.write(name.slice(0, 100), 0, 'utf8')
    h.write(mode.toString(8).padStart(7, '0') + '\0', 100)
    h.write('0000000\0', 108)
    h.write('0000000\0', 116)
    h.write(size.toString(8).padStart(11, '0') + '\0', 124)
    h.write('00000000000\0', 136)
    h.write('        ', 148)
    h.write(type, 156)
    h.write(link, 157)
    h.write('ustar\0', 257)
    h.write('00', 263)
    let sum = 0
    for (const b of h) sum += b
    h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148)
    return h
  }
  const pad = (b: Buffer) => Buffer.concat([b, Buffer.alloc((512 - (b.length % 512)) % 512)])
  for (const e of entries) {
    const data = Buffer.from(e.data ?? '')
    if (e.pax) {
      const rec = (k: string, v: string) => {
        const body = ` ${k}=${v}\n`
        let len = body.length + 1
        while (`${len}${body}`.length !== len) len = `${len}${body}`.length
        return `${len}${body}`
      }
      const paxData = Buffer.from(rec('path', e.name))
      blocks.push(header('PaxHeader', paxData.length, 'x'), pad(paxData))
    }
    blocks.push(header(e.pax ? 'short' : e.name, e.type === '0' || !e.type ? data.length : 0, e.type ?? '0', e.link, e.mode))
    if ((e.type ?? '0') === '0') blocks.push(pad(data))
  }
  blocks.push(Buffer.alloc(1024))
  return Buffer.concat(blocks)
}

const run = (archive: string, destDir: string, stripRoot = true) =>
  extractTarGz({ archive, destDir, stripRoot, signal: new AbortController().signal, onProgress: () => {}, log: () => {} })

describe('tar.gz tools (Node.js, uv on Linux)', () => {
  it('unpacks files, strips the single top folder and keeps execute bits and links inside', async () => {
    const dir = tempDir()
    const archive = join(dir, 'node-v22-linux-x64.tar.gz')
    const long = `node-v22/lib/node_modules/npm/${'deep/'.repeat(25)}file.js`
    writeFileSync(
      archive,
      gzipSync(
        makeTar([
          { name: 'node-v22/', type: '5', mode: 0o755 },
          { name: 'node-v22/bin/node', data: '#!/bin/sh\necho 22', mode: 0o755 },
          { name: 'node-v22/lib/node_modules/npm/bin/npm-cli.js', data: 'cli' },
          { name: 'node-v22/bin/npm', type: '2', link: '../lib/node_modules/npm/bin/npm-cli.js' },
          { name: long, data: 'long', pax: true }
        ])
      )
    )
    const out = join(dir, 'out')
    const r = await run(archive, out)
    expect(r.files).toBe(3)
    expect(readFileSync(join(out, 'bin/node'), 'utf8')).toContain('echo 22')
    expect(readFileSync(join(out, long.slice('node-v22/'.length)), 'utf8')).toBe('long')
    if (process.platform !== 'win32') {
      expect(statSync(join(out, 'bin/node')).mode & 0o111).not.toBe(0)
      expect(readlinkSync(join(out, 'bin/npm'))).toBe('../lib/node_modules/npm/bin/npm-cli.js')
    } else {
      expect(existsSync(join(out, 'bin/npm'))).toBe(false)
    }
  })

  it('refuses an entry that leaves the folder and skips a link pointing out of it', async () => {
    const dir = tempDir()
    const evil = join(dir, 'evil.tar.gz')
    writeFileSync(evil, gzipSync(makeTar([{ name: '../escape.txt', data: 'x' }])))
    await expect(run(evil, join(dir, 'a'))).rejects.toThrow(/escapes/)
    const link = join(dir, 'link.tgz')
    writeFileSync(link, gzipSync(makeTar([{ name: 'ok.txt', data: 'ok' }, { name: 'passwd', type: '2', link: '/etc/passwd' }])))
    await run(link, join(dir, 'b'), false)
    expect(readdirSync(join(dir, 'b'))).toEqual(['ok.txt'])
  })

  it('chooses the unpacker by the file name', () => {
    expect(isTarGz('uv-x86_64-unknown-linux-gnu.tar.gz')).toBe(true)
    expect(isTarGz('x.TGZ')).toBe(true)
    expect(isTarGz('node-v22-win-x64.zip')).toBe(false)
    expect(typeof extractArchive).toBe('function')
  })
})

describe('hub self-update on Linux', () => {
  const asset = (name: string) => ({ name, size: 1, browser_download_url: `https://github.com/x/y/releases/download/v1/${name}` })
  const list = [asset('ExpandedHub-Setup-1.3.0.exe'), asset('ExpandedHub-1.3.0-arm64.AppImage'), asset('ExpandedHub-1.3.0-x86_64.AppImage')]
  it("picks this machine's AppImage on Linux and the installer on Windows", () => {
    expect(pickInstaller(list, 'linux', 'x64')?.name).toBe('ExpandedHub-1.3.0-x86_64.AppImage')
    expect(pickInstaller(list, 'linux', 'arm64')?.name).toBe('ExpandedHub-1.3.0-arm64.AppImage')
    expect(pickInstaller(list, 'win32', 'x64')?.name).toBe('ExpandedHub-Setup-1.3.0.exe')
    expect(pickInstaller([asset('ExpandedHub-Setup-1.3.0.exe')], 'linux', 'x64')).toBeNull()
  })
  it('writes an autostart entry that starts the AppImage', () => {
    expect(autostartFile({ XDG_CONFIG_HOME: '/home/a/.cfg' }).replace(/\\/g, '/')).toBe('/home/a/.cfg/autostart/expandedhub.desktop')
    expect(desktopExec('/home/a/My "Apps"/ExpandedHub.AppImage')).toBe('"/home/a/My \\"Apps\\"/ExpandedHub.AppImage"')
    expect(autostartEntry('/opt/ExpandedHub.AppImage')).toContain('Exec="/opt/ExpandedHub.AppImage"\n')
  })
})

describe('projects on Linux', () => {
  const dir = join(__dirname, '..', 'registry', 'projects')
  const load = (id: string) => ProjectDefinition.parse(JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')))
  const all = readdirSync(dir)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => ProjectDefinition.parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))))

  it('installs the Linux builds where a project has one, and says the rest are Windows-only', () => {
    const linux = all.filter((p) => p.install && availableOn(p, 'linux')).map((p) => p.id).sort()
    expect(linux).toEqual(['driftengine-tekken3', 'jarkins-addon', 'tekken3-expanded', 'tekken3-remake', 'tmst-addon'])
    expect(availableOn(load('tekken3-recompiled'), 'linux')).toBe(false)
    expect(osName('linux')).toBe('Linux')
  })

  it.each(all.filter((p) => p.install && availableOn(p, 'linux')).map((p) => [p.id, p] as const))(
    '%s has every step, package and launcher for Linux',
    (_id, p) => {
      const install = p.install!
      for (const s of [...install.steps, ...install.extras.flatMap((x) => x.steps)]) {
        if (s.type === 'run') expect(s.command.linux, s.label).toBeTruthy()
        if (s.type === 'download' && s.from === 'asset') expect(s.assetPattern?.linux).toBeTruthy()
      }
      const tools = [...install.tools, ...install.extras.flatMap((x) => x.tools)].filter((t) => !t.platforms || t.platforms.includes('linux'))
      for (const t of tools) {
        // Detected on Linux (no `py` launcher there), or downloaded by the hub.
        const detect = toolDetect(t, 'linux')
        expect(detect ?? t.provision?.linux ?? t.pick, t.id).toBeTruthy()
        expect(detect ?? '', t.id).not.toMatch(/^py\b/)
        if (t.provision?.linux) expect(t.pick?.markers.length === 0 || t.pick?.markers.includes(t.provision.linux.executable.split('/').pop()!), t.id).toBe(true)
      }
      const out = install.output
      if (out.executable?.win32 && !install.installInto) expect(out.executable.linux, 'output.executable.linux').toBeTruthy()
    }
  )

  it('starts Tekken 3 Expanded from the script its Linux setup writes', () => {
    const p = load('tekken3-expanded')
    expect(p.install?.output.executable?.linux).toBe('Tekken 3 Expanded.sh')
    const locate = p.install?.steps.find((s) => s.type === 'locateOutput')
    expect(locate?.type === 'locateOutput' && locate.patterns).toContain('build-release/Tekken_3_Expanded')
  })
})
