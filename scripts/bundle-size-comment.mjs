#!/usr/bin/env node
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const MAX_FILE_BYTES = 1024 * 1024
const MAX_ROUTE_ROWS = 60
const SAFE_ROUTE = /^[A-Za-z0-9._:/@*()\[\]-]{1,160}$/

export function readMeasurement(directory, filename) {
  const path = join(directory, filename)
  if (!existsSync(path)) return null

  const { size } = statSync(path)
  if (size > MAX_FILE_BYTES) {
    throw new Error(`${filename} exceeds the 1 MB size limit`)
  }

  const measurement = JSON.parse(readFileSync(path, 'utf8'))
  if (
    !measurement ||
    !Number.isSafeInteger(measurement.gzipBytes) ||
    measurement.gzipBytes < 0 ||
    !measurement.routes ||
    typeof measurement.routes !== 'object' ||
    Array.isArray(measurement.routes)
  ) {
    throw new Error(`${filename} has an invalid bundle-size measurement`)
  }

  const routeEntries = Object.entries(measurement.routes)
  if (routeEntries.length > 1000) {
    throw new Error(`${filename} contains too many route buckets`)
  }
  for (const [route, bytes] of routeEntries) {
    if (!SAFE_ROUTE.test(route) || !Number.isSafeInteger(bytes) || bytes < 0) {
      throw new Error(`${filename} contains an invalid route bucket`)
    }
  }

  return measurement
}

function formatKB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

export function formatBundleSizeComment(baseline, current) {
  const lines = ['### Bundle size by route', '']
  if (!current) {
    lines.push('Bundle-size measurement is unavailable for this CI run.')
    return lines.join('\n')
  }

  if (!baseline) {
    lines.push('No `main` baseline was available; showing the current build only.', '')
  }

  lines.push(
    '| Route / chunk | Baseline (gzip) | This build (gzip) | Change |',
    '| --- | ---: | ---: | ---: |'
  )

  const routes = [
    ...new Set([...Object.keys(baseline?.routes ?? {}), ...Object.keys(current.routes)]),
  ].sort()
  const shownRoutes = routes.slice(0, MAX_ROUTE_ROWS)

  for (const route of shownRoutes) {
    const before = baseline?.routes[route]
    const after = current.routes[route]
    const change =
      before === undefined
        ? 'new'
        : after === undefined
          ? 'removed'
          : `${after - before >= 0 ? '+' : ''}${formatKB(after - before)}`
    lines.push(
      `| \`${route}\` | ${before === undefined ? '—' : formatKB(before)} | ${after === undefined ? '—' : formatKB(after)} | ${change} |`
    )
  }

  if (routes.length > shownRoutes.length) {
    lines.push('', `_${routes.length - shownRoutes.length} additional route bucket(s) omitted._`)
  }

  return lines.join('\n')
}

function main() {
  const directory = process.argv[2] ?? '.'
  const baseline = readMeasurement(directory, 'bundle-size-baseline.json')
  const current = readMeasurement(directory, 'bundle-size-current.json')
  process.stdout.write(`${formatBundleSizeComment(baseline, current)}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
