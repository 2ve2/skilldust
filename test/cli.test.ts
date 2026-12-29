import { expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { version } from '../package.json'

/** Runs the CLI with an empty config folder, so a real scan would find nothing. */
function run(...args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'skilldust-empty-'))
  const r = Bun.spawnSync(['bun', join(import.meta.dir, '..', 'src', 'cli.ts'), ...args], {
    env: { ...process.env, CLAUDE_CONFIG_DIR: dir },
  })
  return { code: r.exitCode, out: r.stdout.toString(), err: r.stderr.toString() }
}

test('no Claude Code data: clear message and exit code 1', () => {
  const r = run()
  expect(r.code).toBe(1)
  expect(r.err).toContain('no Claude Code data found')
  expect(r.out).toBe('')
})

test('--version and -v print the package version and read nothing', () => {
  for (const flag of ['--version', '-v']) expect(run(flag)).toEqual({ code: 0, out: `${version}\n`, err: '' })
})

test('--help and -h print usage and read nothing', () => {
  for (const flag of ['--help', '-h']) {
    const r = run(flag)
    expect(r.code).toBe(0)
    expect(r.out).toStartWith(`skilldust ${version}\n`)
    expect(r.err).toBe('')
  }
})

test('an unknown option exits 2 and points to --help', () => {
  const r = run('--nope')
  expect(r.code).toBe(2)
  expect(r.out).toBe('')
  expect(r.err).toContain('unknown option: --nope')
  expect(r.err).toContain('--help')
})
