import { mkdtemp, mkdir, open, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { moveDirectory } from '../src/main/services/file-retry'

let root = ''
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true })
})

async function tree(): Promise<{ from: string; to: string }> {
  root = await mkdtemp(join(tmpdir(), 'hub-move-'))
  const from = join(root, 'v1.6.5.extracting')
  await mkdir(join(from, 'src'), { recursive: true })
  await writeFile(join(from, 'src', 'a.c'), 'int a;')
  await writeFile(join(from, 'README.md'), 'readme')
  return { from, to: join(root, 'v1.6.5') }
}

it('renames a folder nothing holds', async () => {
  const { from, to } = await tree()
  await moveDirectory(from, to)
  expect(await readFile(join(to, 'src', 'a.c'), 'utf8')).toBe('int a;')
  await expect(stat(from)).rejects.toMatchObject({ code: 'ENOENT' })
})

it('copies the files when a file inside stays open (antivirus scan on Windows)', async () => {
  const { from, to } = await tree()
  const held = await open(join(from, 'src', 'a.c'), 'r')
  const lines: string[] = []
  try {
    await moveDirectory(from, to, { renameFor: 200, log: (l) => lines.push(l) })
  } finally {
    await held.close()
  }
  expect(await readFile(join(to, 'src', 'a.c'), 'utf8')).toBe('int a;')
  expect(await readFile(join(to, 'README.md'), 'utf8')).toBe('readme')
  if (process.platform === 'win32') expect(lines.join('\n')).toMatch(/copying the files instead/)
})

it('waits for a short hold to pass and renames', async () => {
  const { from, to } = await tree()
  const held = await open(join(from, 'README.md'), 'r')
  setTimeout(() => void held.close(), 300)
  const lines: string[] = []
  await moveDirectory(from, to, { renameFor: 5000, log: (l) => lines.push(l) })
  expect(lines).toEqual([])
  await expect(stat(from)).rejects.toMatchObject({ code: 'ENOENT' })
})
