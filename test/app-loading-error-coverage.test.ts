// @vitest-environment node
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// #752: every route segment under (app) must ship its own loading.tsx and
// error.tsx, so a slow chunk or a thrown error never leaves a blank content
// area. This fails if a new segment is added without them.

const appDir = join(process.cwd(), 'src', 'app', '(app)')

function findPageDirs(dir: string): string[] {
  const dirs: string[] = []
  for (const name of readdirSync(dir)) {
    const fullPath = join(dir, name)
    if (!statSync(fullPath).isDirectory()) continue
    if (existsSync(join(fullPath, 'page.tsx'))) dirs.push(fullPath)
    dirs.push(...findPageDirs(fullPath))
  }
  return dirs
}

const segments = [appDir, ...findPageDirs(appDir)]

function label(segment: string): string {
  return relative(appDir, segment) || '(app)'
}

describe('(app) route segment loading/error coverage (#752)', () => {
  it('finds every page segment', () => {
    expect(segments.length).toBeGreaterThan(10)
  })

  for (const segment of segments) {
    it(`${label(segment)} has a loading.tsx`, () => {
      expect(existsSync(join(segment, 'loading.tsx'))).toBe(true)
    })

    it(`${label(segment)} has an error.tsx`, () => {
      expect(existsSync(join(segment, 'error.tsx'))).toBe(true)
    })
  }
})
