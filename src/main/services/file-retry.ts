import { promises as fs } from 'node:fs'

/**
 * Windows refuses changes to a file that is open for a moment (an antivirus
 * or the search indexer reading it, another write finishing): EPERM, EACCES or
 * EBUSY. Those pass within milliseconds, so try again a few times.
 */
export async function retryFileChange(change: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await change()
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (attempt >= 6 || (code !== 'EPERM' && code !== 'EACCES' && code !== 'EBUSY')) throw err
      await new Promise((r) => setTimeout(r, 15 * 2 ** attempt))
    }
  }
}

const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY'])

/**
 * Moves a freshly written folder to its final name. Renaming a folder fails on
 * Windows while any file in it is open, and right after thousands of files
 * were written the antivirus may be reading them for many seconds: rename is
 * tried for about 10 seconds, then the files are copied over instead and the
 * temporary folder is removed (or left behind, if it is still held). `to`
 * must not exist.
 */
export async function moveDirectory(
  from: string,
  to: string,
  opts: { renameFor?: number; log?: (line: string) => void } = {}
): Promise<void> {
  const until = Date.now() + (opts.renameFor ?? 10_000)
  let wait = 50
  for (;;) {
    try {
      return await fs.rename(from, to)
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? ''
      if (!BUSY.has(code)) throw err
      if (Date.now() >= until) {
        opts.log?.(`Could not rename ${from} (${code}: a file in it is still open); copying the files instead`)
        break
      }
      await new Promise((r) => setTimeout(r, wait))
      wait = Math.min(wait * 2, 1000)
    }
  }
  try {
    await fs.cp(from, to, { recursive: true, errorOnExist: true, force: false })
  } catch (err) {
    await fs.rm(to, { recursive: true, force: true }).catch(() => {})
    throw err
  }
  await retryFileChange(() => fs.rm(from, { recursive: true, force: true })).catch((err) => {
    opts.log?.(`Left ${from} behind (${(err as Error).message}); it is removed on the next extraction`)
  })
}
