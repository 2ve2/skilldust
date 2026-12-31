import { describe, expect, test } from 'bun:test'
import { countOf, kindOf, level, rankBySessions, title, toCardData, untouchedLine } from '../src/stats.ts'
import type { Tool } from '../src/types.ts'

const tool = (name: string, sessions: number, uses = sessions, kind: Tool['kind'] = 'skill'): Tool => ({ name, kind, uses, sessions })

describe('level', () => {
  test('floor(sqrt(sum of sessions)), at least 1', () => {
    expect(level([])).toBe(1)
    expect(level([tool('a', 0)])).toBe(1)
    expect(level([tool('a', 3)])).toBe(1)
    expect(level([tool('a', 100), tool('b', 96)])).toBe(14)
    expect(level([tool('a', 1, 10_000)])).toBe(1)
  })
})

describe('ranking', () => {
  test('by sessions, then uses, then name', () => {
    const r = rankBySessions([tool('b', 2, 5), tool('a', 7, 8), tool('c', 7, 1278, 'mcp'), tool('d', 2, 5)])
    expect(r.map((t) => t.name)).toEqual(['c', 'a', 'b', 'd'])
  })
})

describe('title', () => {
  test('kind with the most sessions', () => {
    expect(title([tool('app-design', 5), tool('ui-styling', 2), tool('pr', 7)])).toBe('Frontend mage')
    expect(title([tool('expo:expo-ui', 1)])).toBe('Mobile mage')
  })
  test('Tool mage when nothing matches or nothing is used', () => {
    expect(title([tool('grilling', 4)])).toBe('Tool mage')
    expect(title([tool('app-design', 0)])).toBe('Tool mage')
  })
  test('matches whole words only', () => {
    expect(kindOf('build-guide')).toBeUndefined()
    expect(kindOf('chrome-devtools')).toBe('Frontend')
  })
})

describe('card data', () => {
  test('top 3 by sessions, used never above installed', () => {
    const tools = [tool('chrome-devtools', 7, 1278, 'mcp'), tool('pr', 7, 8), tool('app-design', 5, 6), tool('kaggle', 2, 10, 'mcp'), tool('tdd', 0)]
    expect(toCardData(tools, 'Sara')).toEqual({
      name: 'Sara',
      level: 4,
      title: 'Frontend mage',
      topTools: [{ name: 'chrome-devtools', sessions: 7 }, { name: 'pr', sessions: 7 }, { name: 'app-design', sessions: 5 }],
      installed: 5,
      used: 4,
      untouched: { skills: 1, mcp: 0 },
    })
  })
})

describe('untouched split', () => {
  test('counts unused tools by kind; adds up to installed - used', () => {
    const tools = [tool('a', 0), tool('b', 0), tool('c', 3), tool('m', 0, 0, 'mcp'), tool('n', 2, 9, 'mcp')]
    const d = toCardData(tools, 'x')
    expect(d.untouched).toEqual({ skills: 2, mcp: 1 })
    expect(d.untouched.skills + d.untouched.mcp).toBe(d.installed - d.used)
  })
  test('singular, plural and zero', () => {
    expect(countOf(0, 'skill', 'skills')).toBe('no skills')
    expect(countOf(1, 'skill', 'skills')).toBe('1 skill')
    expect(countOf(2, 'skill', 'skills')).toBe('2 skills')
    expect(untouchedLine({ skills: 52, mcp: 15 })).toBe('52 skills, 15 MCP servers')
    expect(untouchedLine({ skills: 1, mcp: 1 })).toBe('1 skill, 1 MCP server')
    expect(untouchedLine({ skills: 0, mcp: 3 })).toBe('no skills, 3 MCP servers')
    expect(untouchedLine({ skills: 0, mcp: 0 })).toBe('no skills, no MCP servers')
  })
})
