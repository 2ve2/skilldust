import { expect, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

test('no Claude Code data: clear message and exit code 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'skilldust-empty-'))
  const r = Bun.spawnSync(['bun', join(import.meta.dir, '..', 'src', 'cli.ts')], {
    env: { ...process.env, CLAUDE_CONFIG_DIR: dir },
  })
  expect(r.exitCode).toBe(1)
  expect(r.stderr.toString()).toContain('no Claude Code data found')
  expect(r.stdout.toString()).toBe('')
})
