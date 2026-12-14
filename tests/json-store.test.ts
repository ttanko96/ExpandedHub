import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { JsonStore } from '../src/main/services/json-store'
import { tempDir } from './helpers'

describe('JsonStore', () => {
  it('writes again after a failed write', async () => {
    const root = tempDir()
    // The store's folder is a file at first, so the first write cannot make it.
    writeFileSync(join(root, 'blocked'), 'x')
    const store = new JsonStore<{ n: number }>(join(root, 'blocked', 'data.json'), () => ({ n: 0 }))
    await expect(store.write({ n: 1 })).rejects.toThrow()
    rmSync(join(root, 'blocked'))
    await store.write({ n: 2 })
    expect(JSON.parse(readFileSync(join(root, 'blocked', 'data.json'), 'utf8'))).toEqual({ n: 2 })
  })

  it('lets two stores of the same file write at once, leaving no temp files', async () => {
    const root = tempDir()
    const file = join(root, 'data.json')
    const a = new JsonStore<{ n: number }>(file, () => ({ n: 0 }))
    const b = new JsonStore<{ n: number }>(file, () => ({ n: 0 }))
    await Promise.all(Array.from({ length: 20 }, (_, i) => (i % 2 ? a : b).write({ n: i })))
    expect(typeof JSON.parse(readFileSync(file, 'utf8')).n).toBe('number')
    expect(readdirSync(root)).toEqual(['data.json'])
  })
})
