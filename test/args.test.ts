import { describe, expect, test } from 'bun:test'
import { helpText, parseArgs } from '../src/args.ts'

describe('parseArgs', () => {
  test('no options runs the tool', () => expect(parseArgs([])).toEqual({ kind: 'run' }))
  test('help and version, long and short', () => {
    expect(parseArgs(['--help'])).toEqual({ kind: 'help' })
    expect(parseArgs(['-h'])).toEqual({ kind: 'help' })
    expect(parseArgs(['--version'])).toEqual({ kind: 'version' })
    expect(parseArgs(['-v'])).toEqual({ kind: 'version' })
  })
  test('anything else is an error, never a run', () => {
    expect(parseArgs(['--nope'])).toEqual({ kind: 'error', message: 'unknown option: --nope' })
    expect(parseArgs(['serve'])).toEqual({ kind: 'error', message: 'unknown option: serve' })
    expect(parseArgs(['-v', '--help'])).toEqual({ kind: 'error', message: 'use one option at a time' })
  })
})

test('help names both options, the config folder and the privacy promise', () => {
  const t = helpText('9.9.9')
  for (const s of ['skilldust 9.9.9', '--help', '--version', 'CLAUDE_CONFIG_DIR', 'Nothing leaves your machine']) expect(t).toContain(s)
})
