import { createReadStream, createWriteStream, promises as fs } from 'node:fs'
import { moveDirectory, retryFileChange } from '../file-retry'
import { dirname, resolve, sep } from 'node:path'
import { Transform } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { extractZip } from './extract-zip'

/** A `.tar.gz` / `.tgz` archive (Linux and macOS tools ship as these: Node.js, uv). */
export const isTarGz = (name: string) => /\.(tar\.gz|tgz)$/i.test(name)

/** Unpack a zip or a `.tar.gz`, chosen by the archive's file name. */
export function extractArchive(opts: Parameters<typeof extractZip>[0]): Promise<{ files: number }> {
  return isTarGz(opts.archive) ? extractTarGz(opts) : extractZip(opts)
}

/** Reads exact byte counts from a stream of chunks. */
class ByteReader {
  private chunks: Buffer[] = []
  private len = 0
  private ended = false
  private readonly it: AsyncIterator<Buffer>
  constructor(stream: AsyncIterable<Buffer>) {
    this.it = stream[Symbol.asyncIterator]()
  }

  private async fill(n: number): Promise<void> {
    while (this.len < n && !this.ended) {
      const r = await this.it.next()
      if (r.done) this.ended = true
      else {
        this.chunks.push(r.value)
        this.len += r.value.length
      }
    }
  }

  /** Exactly `n` bytes, or null at the end of the stream. */
  async exact(n: number): Promise<Buffer | null> {
    await this.fill(n)
    if (this.len < n) return null
    const all = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks)
    const out = all.subarray(0, n)
    const rest = all.subarray(n)
    this.chunks = rest.length ? [rest] : []
    this.len = rest.length
    return out
  }

  /** Between 1 and `n` bytes (whatever is buffered first), for streaming a file's content. */
  async some(n: number): Promise<Buffer> {
    await this.fill(1)
    if (this.len === 0) throw new Error('The archive ends in the middle of a file')
    const first = this.chunks[0]
    const take = Math.min(n, first.length)
    const out = first.subarray(0, take)
    if (take === first.length) this.chunks.shift()
    else this.chunks[0] = first.subarray(take)
    this.len -= take
    return out
  }

  async skip(n: number): Promise<void> {
    while (n > 0) n -= (await this.some(n)).length
  }
}

const field = (h: Buffer, at: number, len: number) => {
  const raw = h.subarray(at, at + len)
  const end = raw.indexOf(0)
  return raw.subarray(0, end < 0 ? len : end).toString('utf8')
}
const octal = (h: Buffer, at: number, len: number) => {
  // Large sizes may be stored base-256 (first byte's high bit set).
  if (h[at] & 0x80) {
    let n = 0
    for (let i = at + 1; i < at + len; i++) n = n * 256 + h[i]
    return n
  }
  return parseInt(field(h, at, len).trim() || '0', 8)
}

/** `len key=value\n` records of a pax header. */
function paxRecords(data: Buffer): Record<string, string> {
  const out: Record<string, string> = {}
  let i = 0
  while (i < data.length) {
    const space = data.indexOf(0x20, i)
    if (space < 0) break
    const len = parseInt(data.subarray(i, space).toString('utf8'), 10)
    if (!len) break
    const rec = data.subarray(space + 1, i + len - 1).toString('utf8')
    const eq = rec.indexOf('=')
    if (eq > 0) out[rec.slice(0, eq)] = rec.slice(eq + 1)
    i += len
  }
  return out
}

/**
 * Extract a gzipped tar archive into `destDir`, streamed.
 *
 * - Rejects entries that would escape `destDir`; symlinks are kept only when
 *   they point inside it (Node.js's `bin/npm`), never on Windows.
 * - With `stripRoot`, a single top-level folder holding everything is removed.
 * - Progress counts the compressed bytes read.
 */
export async function extractTarGz(opts: Parameters<typeof extractZip>[0]): Promise<{ files: number }> {
  const root = resolve(opts.destDir)
  await fs.mkdir(root, { recursive: true })
  const total = (await fs.stat(opts.archive)).size
  let read = 0
  const counter = new Transform({
    transform(chunk: Buffer, _e, cb) {
      read += chunk.length
      opts.onProgress(read, total)
      cb(null, chunk)
    }
  })
  const source = createReadStream(opts.archive)
  const gunzip = createGunzip()
  source.pipe(counter).pipe(gunzip)
  source.on('error', (e) => gunzip.destroy(e))
  const reader = new ByteReader(gunzip)
  const inside = (name: string) => {
    const target = resolve(root, name)
    if (target !== root && !target.startsWith(root + sep)) throw new Error(`Archive entry escapes the target folder: ${name}`)
    return target
  }

  let files = 0
  let longName: string | null = null
  let longLink: string | null = null
  let pax: Record<string, string> = {}
  const links: { target: string; link: string; hard: boolean }[] = []
  try {
    for (;;) {
      if (opts.signal.aborted) throw opts.signal.reason ?? new Error('Aborted')
      const h = await reader.exact(512)
      if (!h || h.every((b) => b === 0)) break
      const size = octal(h, 124, 12)
      const type = String.fromCharCode(h[156] || 0x30)
      const padded = Math.ceil(size / 512) * 512
      if (type === 'x' || type === 'g' || type === 'L' || type === 'K') {
        const data = (await reader.exact(padded))?.subarray(0, size)
        if (!data) throw new Error('The archive ends in the middle of a header')
        if (type === 'x') pax = paxRecords(data)
        else if (type === 'L') longName = data.toString('utf8').replace(/\0+$/, '')
        else if (type === 'K') longLink = data.toString('utf8').replace(/\0+$/, '')
        continue
      }
      const magic = field(h, 257, 6)
      const prefix = magic.startsWith('ustar') ? field(h, 345, 155) : ''
      const name = (pax.path ?? longName ?? (prefix ? `${prefix}/${field(h, 0, 100)}` : field(h, 0, 100))).replace(/^\.\//, '')
      const linkName = pax.linkpath ?? longLink ?? field(h, 157, 100)
      const mode = octal(h, 100, 8) & 0o777
      longName = longLink = null
      pax = {}
      if (!name || name === '.' || name === './') {
        await reader.skip(padded)
        continue
      }
      const target = inside(name)
      if (type === '5') {
        await fs.mkdir(target, { recursive: true })
        await reader.skip(padded)
      } else if (type === '0' || type === '7' || type === '\0') {
        await fs.mkdir(dirname(target), { recursive: true })
        const out = createWriteStream(target)
        let left = size
        try {
          while (left > 0) {
            const chunk = await reader.some(left)
            left -= chunk.length
            if (!out.write(chunk)) await new Promise((r) => out.once('drain', r))
          }
        } finally {
          await new Promise<void>((res, rej) => out.end((e?: Error | null) => (e ? rej(e) : res())))
        }
        await reader.skip(padded - size)
        if (mode & 0o111 && process.platform !== 'win32') await fs.chmod(target, mode)
        files++
      } else if (type === '1' || type === '2') {
        await reader.skip(padded)
        // A link is kept only when what it points to stays inside the folder.
        const pointsTo = type === '1' ? resolve(root, linkName) : resolve(dirname(target), linkName)
        if (pointsTo !== root && !pointsTo.startsWith(root + sep)) {
          opts.log(`Skipped link ${name} → ${linkName} (outside the archive)`)
          continue
        }
        links.push({ target, link: type === '1' ? pointsTo : linkName, hard: type === '1' })
      } else {
        await reader.skip(padded)
      }
    }
  } finally {
    source.destroy()
  }

  // Links last, once what they point to exists.
  for (const l of links) {
    await fs.mkdir(dirname(l.target), { recursive: true })
    await fs.rm(l.target, { force: true })
    if (l.hard) {
      await fs.copyFile(l.link, l.target).catch(() => opts.log(`Skipped link ${l.target}`))
    } else if (process.platform === 'win32') {
      opts.log(`Skipped symlink ${l.target}`)
    } else {
      await fs.symlink(l.link, l.target)
    }
  }

  if (opts.stripRoot) {
    const top = await fs.readdir(root, { withFileTypes: true })
    if (top.length === 1 && top[0].isDirectory()) {
      opts.log(`Stripping top-level folder "${top[0].name}"`)
      const moved = `${root}.strip`
      await retryFileChange(() => fs.rm(moved, { recursive: true, force: true }))
      await moveDirectory(resolve(root, top[0].name), moved, { log: opts.log })
      await retryFileChange(() => fs.rm(root, { recursive: true, force: true }))
      await moveDirectory(moved, root, { log: opts.log })
    }
  }
  return { files }
}
