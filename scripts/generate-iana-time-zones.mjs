import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import process from 'node:process'

const [dataDirectory] = process.argv.slice(2)
if (dataDirectory === undefined) {
  throw new Error(
    'Usage: node scripts/generate-iana-time-zones.mjs <extracted tzdata directory>',
  )
}

const version = readFileSync(join(dataDirectory, 'version'), 'utf8').trim()
if (!/^\d{4}[a-z]+$/u.test(version)) {
  throw new Error(`Invalid tzdata release version: ${version}`)
}

const names = execFileSync('make', ['-s', '-o', 'version', 'zonenames'], {
  cwd: dataDirectory,
  encoding: 'utf8',
})
  .trim()
  .split('\n')
  .sort()

if (
  !names.includes('UTC') ||
  names.some((name) => !/^[A-Za-z0-9_+./-]+$/u.test(name)) ||
  new Set(names.map((name) => name.toLowerCase())).size !== names.length
) {
  throw new Error('Invalid Zone or Link names from IANA tzdata')
}

const source = [
  `// Zone and Link names from IANA tzdata ${version} (public domain).`,
  `// https://data.iana.org/time-zones/releases/tzdata${version}.tar.gz`,
  '// Refresh with `node scripts/generate-iana-time-zones.mjs <extracted tzdata directory>`.',
  'export const ianaTimeZoneNames: readonly string[] = [',
  ...names.map((name) => `  '${name}',`),
  ']',
  '',
].join('\n')

writeFileSync(
  new URL('../src/functions/iana-time-zone-names.ts', import.meta.url),
  source,
)
