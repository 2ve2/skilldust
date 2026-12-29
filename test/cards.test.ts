import { describe, expect, test } from 'bun:test'
import { barcode, receiptSvg } from '../src/cards/receipt.ts'
import { baseline, escapeXml, fit, type Measure } from '../src/cards/svg.ts'
import type { CardData } from '../src/types.ts'

// Monospace-like fake: every character is 0.6em; the display font is 0.55em.
const measure: Measure = (s, f) => Array.from(s).length * f.size * (f.family === 'spline' ? 0.6 : 0.55)
const env = { measure, fontCss: '' }

const card = (over: Partial<CardData> = {}): CardData => ({
  name: 'Sara', level: 14, title: 'Frontend mage', installed: 46, used: 9,
  topTools: [{ name: 'frontend-design', sessions: 142 }, { name: 'playwright-mcp', sessions: 87 }, { name: 'code-review', sessions: 31 }],
  ...over,
})

/** Text content of every <text> element, unescaped. */
const texts = (svg: string) =>
  [...svg.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((m) =>
    m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'))

describe('escapeXml', () => {
  test('escapes markup and drops characters XML forbids', () => {
    expect(escapeXml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;')
    expect(escapeXml('a\u0000b\u001bc\ud800d\uffffe')).toBe('abcde')
    expect(escapeXml('tab\there 😀')).toBe('tab\there 😀')
  })
})

describe('fit', () => {
  const font = { family: 'spline', weight: 500, size: 10 } as const // 6px per character
  test('keeps text that fits', () => expect(fit('abcdef', 36, font, measure)).toBe('abcdef'))
  test('shortens with an ellipsis and never exceeds the width', () => {
    const out = fit('abcdefghij', 36, font, measure)
    expect(out).toBe('abcde…')
    expect(measure(out, font)).toBeLessThanOrEqual(36)
  })
  test('does not split emoji or leave trailing spaces', () => {
    expect(fit('ab 😀😀😀😀', 30, font, measure)).toBe('ab 😀…')
    expect(fit('ab   cdefgh', 30, font, measure)).toBe('ab…')
  })
})

describe('baseline', () => {
  test('matches Chrome line layout for the design rows', () => {
    expect(baseline(591, 32, { family: 'spline', weight: 500, size: 24 })).toBe(615)
    expect(baseline(56, 98, { family: 'bricolage', weight: 800, size: 98 })).toBe(137)
  })
})

describe('barcode', () => {
  for (const [installed, used] of [[1, 1], [1, 0], [9, 9], [46, 9], [300, 60], [1234, 1000]]) {
    test(`${installed} tools, ${used} used: one bar each, used ones thick, inside the box`, () => {
      const bars = barcode(installed, used, 'seed')
      expect(bars.length).toBe(installed)
      expect(bars.filter((b) => b.thick).length).toBe(used)
      for (const b of bars) {
        expect(b.x).toBeGreaterThanOrEqual(648 - 1e-9)
        expect(b.x + b.width).toBeLessThanOrEqual(1088 + 1e-9)
        expect(b.y).toBeGreaterThanOrEqual(542)
        expect(b.y + b.height).toBeLessThanOrEqual(618 + 1e-9)
        expect(b.height).toBeGreaterThan(10)
      }
    })
  }
  test('the design: 46 bars fill the width in one row', () => {
    const bars = barcode(46, 9, 'seed')
    expect(new Set(bars.map((b) => b.y)).size).toBe(1)
    expect(bars[0].x).toBe(648)
    expect(bars.at(-1)!.x + bars.at(-1)!.width).toBeCloseTo(1088)
  })
  test('the same data always gives the same barcode', () => {
    expect(barcode(46, 9, 'a')).toEqual(barcode(46, 9, 'a'))
    expect(barcode(46, 9, 'a')).not.toEqual(barcode(46, 9, 'b'))
  })
})

describe('receipt card', () => {
  test('shows the numbers, the top tools and the footer', () => {
    const t = texts(receiptSvg(card(), env))
    expect(t).toEqual([
      'I installed', '46 tools.', 'I use 9.', 'Get yours: npx skilldust',
      'Sara', 'Frontend mage, level 14', 'Last 30 days',
      'frontend-design', '142x', 'playwright-mcp', '87x', 'code-review', '31x',
      'Installed', '46', 'Used', '9', 'Untouched', '37',
    ])
  })

  test('is 1200 × 675 with one barcode bar per installed tool', () => {
    const svg = receiptSvg(card(), env)
    expect(svg).toStartWith('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675"')
    const g = /<g id="barcode"[^>]*>(.*?)<\/g>/.exec(svg)![1]
    expect(g.match(/<rect /g)!.length).toBe(46)
    expect(g.match(/data-used/g)!.length).toBe(9)
  })

  test('singular tool and no tools used', () => {
    const t = texts(receiptSvg(card({ installed: 1, used: 0, topTools: [] }), env))
    expect(t).toContain('1 tool.')
    expect(t).toContain('No tools used')
  })

  test('escapes every name', () => {
    const svg = receiptSvg(card({ name: '<script>x</script>', topTools: [{ name: '"><img onerror=x>', sessions: 1 }] }), env)
    expect(svg).not.toContain('<script')
    expect(svg).not.toContain('<img')
    expect(texts(svg)).toContain('"><img onerror=x>')
  })

  test('long names are shortened to fit, never overflow', () => {
    const long = 'x'.repeat(200)
    const svg = receiptSvg(card({ name: long, title: long, topTools: [{ name: long, sessions: 99999 }] }), env)
    for (const s of texts(svg)) {
      if (s.startsWith('xxx')) expect(s.endsWith('…')).toBe(true)
      // Every receipt line fits in the 440px paper column (38px bold is the widest font used).
      expect(measure(s, { family: 'spline', weight: 500, size: 25 })).toBeLessThanOrEqual(s.startsWith('I ') ? Infinity : 440 * (38 / 25))
    }
    const row = texts(svg).find((s) => s.startsWith('xxx') && s.length < 30)!
    expect(measure(row, { family: 'spline', weight: 500, size: 25 }) + measure('99999x', { family: 'spline', weight: 500, size: 25 })).toBeLessThanOrEqual(440)
  })

  test('a headline too wide for its column gets smaller', () => {
    const wide: Measure = (s, f) => Array.from(s).length * f.size * (f.family === 'spline' ? 0.6 : 0.9)
    const svg = receiptSvg(card({ installed: 123456 }), { measure: wide, fontCss: '' })
    const size = Number(/<text [^>]*font-size="([\d.]+)"[^>]*>I installed</.exec(svg)![1])
    expect(size).toBeLessThan(98)
    expect(Array.from('123456 tools.').length * size * 0.9 - 2 * (size / 98) * 13).toBeLessThanOrEqual(500)
  })
})
