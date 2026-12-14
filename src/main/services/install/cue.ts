import { promises as fs } from 'node:fs'
import { dirname, resolve } from 'node:path'

/** Where track 1 lies in the data file a cue sheet names first. */
export interface Track1 {
  /** The first FILE of the sheet, resolved next to the sheet. */
  file: string
  /** Byte offset of track 1 in that file (0 in every normal dump). */
  start: number
  /** Byte offset where track 1 ends, or null when it runs to the end of the file (a split dump). */
  end: number | null
}

const SECTOR: Record<string, number> = { 'MODE1/2048': 2048, 'MODE1/2352': 2352, 'MODE2/2336': 2336, 'MODE2/2352': 2352, AUDIO: 2352 }

/**
 * Track 1 of a cue sheet. A split (Redump) dump has track 1 alone in its first
 * file; a single-file dump holds every track in one .bin, and track 1 there ends
 * where the next track's pregap (INDEX 00) or, without one, its INDEX 01 begins,
 * which is where Redump cuts its Track 1 file.
 */
export function cueTrack1(text: string, cueDir: string): Track1 | null {
  let file: string | null = null
  let fileNo = 0
  let track = 0
  let sector = 2352
  let start: number | null = null
  for (const line of text.split(/\r?\n/)) {
    const f = /^\s*FILE\s+(?:"([^"]+)"|(\S+))/i.exec(line)
    if (f) {
      fileNo++
      if (fileNo === 1) file = resolve(cueDir, (f[1] ?? f[2])!)
      // Track 1 is alone in its file: it runs to the end.
      else if (track >= 1) break
      continue
    }
    const t = /^\s*TRACK\s+(\d+)\s+(\S+)/i.exec(line)
    if (t) {
      track++
      if (track === 1) sector = SECTOR[t[2]!.toUpperCase()] ?? 2352
      continue
    }
    const i = /^\s*INDEX\s+(\d+)\s+(\d+):(\d+):(\d+)/i.exec(line)
    if (i && fileNo === 1) {
      const frames = (Number(i[2]) * 60 + Number(i[3])) * 75 + Number(i[4])
      if (track === 1 && start === null) start = frames * sector
      // The first index of track 2 in the same file is where track 1 stops.
      else if (track === 2) return file ? { file, start: start ?? 0, end: frames * sector } : null
    }
  }
  return file ? { file, start: start ?? 0, end: null } : null
}

export async function readCueTrack1(cuePath: string): Promise<Track1 | null> {
  return cueTrack1(await fs.readFile(cuePath, 'utf8'), dirname(cuePath))
}
