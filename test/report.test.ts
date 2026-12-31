import { describe, expect, test } from 'bun:test'
import { clean, report, wrap } from '../src/report.ts'
import { toCardData } from '../src/stats.ts'
import type { Scan, Tool } from '../src/types.ts'

const skill = (name: string, uses = 0): Tool => ({ name, kind: 'skill', uses, sessions: uses ? 1 : 0 })
const mcp = (name: string, loads: Tool['loads'], uses = 0): Tool => ({ name, kind: 'mcp', uses, sessions: uses ? 1 : 0, loads })

const scan = (tools: Tool[], uncounted: Scan['uncounted'] = []): Scan => ({ tools, notInstalled: [], uncounted, logFiles: 3 })
const lines = (s: Scan) => report(s, toCardData(s.tools, 'Sara'))
const section = (s: Scan) => {
  const l = lines(s)
  return l.slice(l.findIndex((x) => x.startsWith('Untouched in 30 days')))
}

describe('untouched section', () => {
  const s = scan(
    [
      skill('tdd'), skill('pr', 5), skill('grilling'),
      mcp('chrome-devtools', { everySession: true, projects: [] }, 9),
      mcp('blender', { everySession: false, projects: ['~'] }),
      mcp('pg', { everySession: false, projects: ['api', 'site'] }),
      mcp('notes', { everySession: true, projects: ['api'] }),
    ],
    [{ name: 'datadog', plugins: ['engineering'] }, { name: 'figma', plugins: ['design'] }],
  )

  test('lists unused skills and MCP servers by kind, with counts and where each server loads', () => {
    expect(section(s)).toEqual([
      'Untouched in 30 days: 2 skills, 3 MCP servers',
      '',
      '  Skills (2)',
      '    grilling, tdd',
      '',
      '  MCP servers (3)',
      '    blender  ~',
      '    notes    every session',
      '    pg       api, site',
      '',
      '  Not counted: plugin MCP servers never used (design, engineering)',
      '    datadog, figma',
    ])
  })

  test('plugin servers change no number', () => {
    const withPlugins = lines(s)
    const without = lines({ ...s, uncounted: [] })
    const counts = (l: string[]) => l.filter((x) => /^ {2}(Installed|Used|Untouched) /.test(x) || x.startsWith('Untouched in'))
    expect(counts(withPlugins)).toEqual(counts(without))
    expect(counts(without)).toContain('  Untouched     5   untouched in 30 days')
  })

  test('singular and none', () => {
    expect(section(scan([skill('tdd'), mcp('blender', { everySession: true, projects: [] }, 2)]))).toEqual([
      'Untouched in 30 days: 1 skill, no MCP servers',
      '',
      '  Skills (1)',
      '    tdd',
      '',
      '  MCP servers: none',
    ])
    expect(section(scan([skill('pr', 1)]))).toEqual([
      'Untouched in 30 days: no skills, no MCP servers', '', '  Skills: none', '', '  MCP servers: none',
    ])
  })

  test('names are cleaned of control characters', () => {
    expect(section(scan([skill('bad\u001b[31mname')])).join('\n')).toContain('bad[31mname')
  })
})

describe('wrap', () => {
  test('joins with commas and wraps at the width', () => {
    expect(wrap(['aaaa', 'bbbb', 'cccc'], '  ', 14)).toEqual(['  aaaa, bbbb,', '  cccc'])
    expect(wrap([], '  ')).toEqual([])
  })
  test('clean shortens long names', () => expect(clean('x'.repeat(60)).length).toBe(48))
})
