import { describe, expect, test } from 'bun:test'
import { factsSvg } from '../src/cards/facts.ts'
import { CARDS } from '../src/cards/index.ts'
import { pixelSvg, slots } from '../src/cards/pixel.ts'
import { barcode, receiptSvg } from '../src/cards/receipt.ts'
import { baseline, escapeXml, FONTS, type FontFamily, fit, type Measure } from '../src/cards/svg.ts'
import type { CardData } from '../src/types.ts'

// Fake fonts, a little wider than the real ones: every character is the same share of an em.
const EM: Record<FontFamily, number> = { spline: 0.6, bricolage: 0.55, archivo: 0.45, familjen: 0.5, jersey: 0.5 }
const measure: Measure = (s, f) => Array.from(s).length * f.size * EM[f.family]

/** Every <text> element with its attributes, content unescaped. */
const textElements = (svg: string) =>
  [...svg.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map((m) => {
    const attrs = Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]))
    const css = attrs['font-family'].replace(/&#39;/g, "'")
    const family = (Object.keys(FONTS) as FontFamily[]).find((k) => FONTS[k].css === css)!
    const content = m[2].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    const font = { family, weight: Number(attrs['font-weight']), size: Number(attrs['font-size']) }
    const width = measure(content, font) + Number(attrs['letter-spacing'] ?? 0) * Array.from(content).length
    const x = Number(attrs.x)
    const left = attrs['text-anchor'] === 'end' ? x - width : attrs['text-anchor'] === 'middle' ? x - width / 2 : x
    return { content, left, right: left + width }
  })
const env = { measure, fontCss: '' }

/** Card data; the untouched split defaults to up to 6 MCP servers, the rest skills. */
function card(over: Partial<CardData> = {}): CardData {
  const base = {
    name: 'Sara', level: 14, title: 'Frontend mage', installed: 46, used: 9,
    topTools: [{ name: 'frontend-design', sessions: 142 }, { name: 'playwright-mcp', sessions: 87 }, { name: 'code-review', sessions: 31 }],
    ...over,
  }
  const total = base.installed - base.used
  return { ...base, untouched: over.untouched ?? { skills: total - Math.min(6, total), mcp: Math.min(6, total) } }
}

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
      'I installed', '46 tools.', 'I use 9.', 'Get yours: npx skilldust', 'github.com/2ve2/skilldust',
      'Sara', 'Frontend mage, level 14', 'Last 30 days',
      'frontend-design', '142x', 'playwright-mcp', '87x', 'code-review', '31x',
      'Installed', '46', 'Used', '9', 'Untouched', '37', '31 skills, 6 MCP servers',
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

describe('every card', () => {
  const hostile = card({
    name: '<script>alert(1)</script>',
    topTools: [{ name: '"><img src=x onerror=alert(1)>', sessions: 2 }, { name: "a&b 'c'", sessions: 1 }],
  })

  test('the Receipt comes first and ids are unique', () => {
    expect(CARDS[0].id).toBe('receipt')
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length)
  })

  for (const c of CARDS) {
    test(`${c.name}: 1200 × 675, ends with the call to action, escapes names`, () => {
      const svg = c.draw(hostile, env)
      expect(svg).toStartWith('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675"')
      expect(svg).not.toContain('<script')
      expect(svg).not.toContain('<img')
      expect(svg).not.toContain('NaN')
      const t = texts(svg)
      expect(t[t.indexOf('Get yours: npx skilldust') + 1]).toBe('github.com/2ve2/skilldust')
      expect(svg).toContain('fill-opacity="0.7">github.com/2ve2/skilldust<')
      expect(texts(svg).some((s) => s.startsWith('"><img'))).toBe(true)
    })

    test(`${c.name}: long names are shortened, nothing leaves the card`, () => {
      const long = 'W'.repeat(300)
      const svg = c.draw(card({ name: long, title: long, level: 99999, installed: 123456, used: 99999, topTools: [{ name: long, sessions: 99999 }] }), env)
      expect(texts(svg).some((s) => s.startsWith('WWW') && s.endsWith('…'))).toBe(true)
      for (const t of textElements(svg)) {
        expect(t.left).toBeGreaterThanOrEqual(0)
        expect(t.right).toBeLessThanOrEqual(1200)
      }
    })

    test(`${c.name}: works with one tool and with nothing used`, () => {
      for (const d of [card({ installed: 1, used: 1, topTools: [{ name: 'pr', sessions: 1 }] }), card({ installed: 1, used: 0, topTools: [] })]) {
        const svg = c.draw(d, env)
        expect(svg).not.toContain('NaN')
        expect(texts(svg)).toContain('Get yours: npx skilldust')
      }
    })
  }
})

describe('facts card', () => {
  test('rows, sessions and the untouched share', () => {
    const t = texts(factsSvg(card(), env))
    expect(t).toEqual([
      'Agent', 'Facts', 'Sara', 'Frontend mage, level 14', 'Installed', '46',
      'Amount per 30 days',
      'frontend-design', '142 sessions', 'playwright-mcp', '87 sessions', 'code-review', '31 sessions',
      'Tools used', '9', 'Tools untouched*', '37', '31 skills, 6 MCP servers',
      '*80% of installed tools did nothing in 30 days.', 'Get yours: npx skilldust', 'github.com/2ve2/skilldust',
    ])
    expect(texts(factsSvg(card({ topTools: [{ name: 'pr', sessions: 1 }] }), env))).toContain('1 session')
  })
})

describe('pixel card', () => {
  test('texts as in the design', () => {
    expect(texts(pixelSvg(card(), env))).toEqual([
      'Level 14', 'Sara', 'Frontend mage', 'Most used in the last 30 days',
      'frontend-design', '142', 'playwright-mcp', '87', 'code-review', '31',
      '46 tools installed, 9 actually used', 'Get yours: npx skilldust', 'github.com/2ve2/skilldust',
    ])
    expect(texts(pixelSvg(card({ installed: 1, used: 1 }), env))).toContain('1 tool installed, 1 actually used')
  })

  for (const [installed, used] of [[1, 0], [9, 9], [46, 9], [300, 60], [1234, 1000]]) {
    test(`${installed} tools: one slot each, used ones first, inside the column and at most 120px tall`, () => {
      const s = slots(installed, used, 428, 0, 732)
      expect(s.length).toBe(installed)
      expect(s.filter((x) => x.used).length).toBe(used)
      expect(s.slice(0, used).every((x) => x.used)).toBe(true)
      for (const x of s) {
        expect(x.x).toBeGreaterThanOrEqual(428)
        expect(x.x + x.size).toBeLessThanOrEqual(1160 + 1e-9)
        expect(x.y + x.size).toBeLessThanOrEqual(120 + 1e-9)
      }
      const g = /<g id="slots">(.*?)<\/g>/.exec(pixelSvg(card({ installed, used }), env))![1]
      expect(g.match(/<rect /g)!.length).toBe(installed)
      expect((g.match(/data-used/g) ?? []).length).toBe(used)
    })
  }

  test('the design: 46 tools fill two rows of 23', () => {
    const s = slots(46, 9, 428, 0, 732)
    expect(new Set(s.map((x) => x.y)).size).toBe(2)
    expect(s[22].x + s[22].size).toBeCloseTo(1160)
  })
})

describe('untouched split on the cards', () => {
  const cases: [CardData['untouched'], string][] = [
    [{ skills: 1, mcp: 0 }, '1 skill, no MCP servers'],
    [{ skills: 0, mcp: 1 }, 'no skills, 1 MCP server'],
    [{ skills: 0, mcp: 0 }, 'no skills, no MCP servers'],
  ]
  for (const [untouched, line] of cases) {
    test(`Receipt and Facts show "${line}" under the untouched count`, () => {
      const used = 46 - untouched.skills - untouched.mcp
      for (const draw of [receiptSvg, factsSvg]) {
        const t = texts(draw(card({ used, untouched }), env))
        const count = t.indexOf(String(untouched.skills + untouched.mcp), t.indexOf(draw === receiptSvg ? 'Untouched' : 'Tools untouched*'))
        expect(t[count + 1]).toBe(line)
      }
    })
  }

  test('Pixel stays as it was: no split line', () => {
    const t = texts(pixelSvg(card(), env))
    expect(t.some((s) => s.includes('skills,') || s.includes('MCP server'))).toBe(false)
  })

  test('the split is quieter text and fits the column', () => {
    const svg = receiptSvg(card({ untouched: { skills: 123456, mcp: 654321 } }), env)
    expect(svg).toContain('fill-opacity="0.7">123456 skills, 654321 MCP servers<')
    for (const t of textElements(svg)) expect(t.right).toBeLessThanOrEqual(1200)
  })
})
