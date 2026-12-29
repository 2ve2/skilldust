// Shared pieces for drawing cards as SVG strings. Runs in the browser and in tests.

export type FontFamily = 'display' | 'mono'
export type FontSpec = { family: FontFamily; weight: number; size: number }
/** Width in px of text set in a font. The browser measures with canvas; tests pass a fake. */
export type Measure = (text: string, font: FontSpec) => number

/** Bundled fonts (see scripts/fonts.sh). Vertical metrics are hhea ascent/descent over units per em. */
export const FONTS = {
  display: {
    name: 'Bricolage Grotesque', weight: '800', file: 'BricolageGrotesque-ExtraBold.woff2',
    css: "'Bricolage Grotesque', sans-serif", ascent: 930 / 1000, descent: 270 / 1000,
  },
  mono: {
    name: 'Spline Sans Mono', weight: '500 700', file: 'SplineSansMono-500-700.woff2',
    css: "'Spline Sans Mono', monospace", ascent: 1927 / 2000, descent: 473 / 2000,
  },
} as const

export type FontUrls = Record<FontFamily, string>

/** @font-face rules for an SVG <style>, with the fonts given as data: URLs. */
export const fontFaceCss = (urls: FontUrls) =>
  (Object.keys(FONTS) as FontFamily[])
    .map((k) => `@font-face{font-family:'${FONTS[k].name}';font-weight:${FONTS[k].weight};src:url(${urls[k]}) format('woff2')}`)
    .join('')

const XML: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** XML 1.0 `Char`: tab, newline, carriage return, and everything else but other controls, lone surrogates, U+FFFE and U+FFFF. */
const xmlChar = (cp: number) =>
  cp === 0x9 || cp === 0xa || cp === 0xd || (cp >= 0x20 && cp <= 0xd7ff) || (cp >= 0xe000 && cp <= 0xfffd) || cp >= 0x10000

/** Escapes text for SVG content and attribute values, and drops characters XML does not allow. */
export const escapeXml = (s: string) =>
  Array.from(s)
    .filter((c) => xmlChar(c.codePointAt(0) ?? 0))
    .join('')
    .replace(/[&<>"']/g, (c) => XML[c])

/** The text, shortened with "…" so it is at most maxWidth wide. */
export function fit(text: string, maxWidth: number, font: FontSpec, measure: Measure): string {
  if (measure(text, font) <= maxWidth) return text
  const chars = Array.from(text)
  let lo = 0
  let hi = chars.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measure(`${chars.slice(0, mid).join('').trimEnd()}…`, font) <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return `${chars.slice(0, lo).join('').trimEnd()}…`
}

/**
 * Baseline y of a line of text placed like Chrome lays out CSS: ascent and descent rounded to
 * whole pixels, the content area centred in the line box with the half-leading rounded down.
 */
export function baseline(top: number, lineHeight: number, font: FontSpec): number {
  const f = FONTS[font.family]
  const ascent = Math.round(f.ascent * font.size)
  const descent = Math.round(f.descent * font.size)
  return top + Math.floor((lineHeight - ascent - descent) / 2) + ascent
}

type TextOptions = { x: number; y: number; font: FontSpec; fill: string; anchor?: 'start' | 'middle' | 'end'; letterSpacing?: number }

/** A <text> element. `content` is escaped here. */
export function text(content: string, o: TextOptions): string {
  const attrs = [
    `x="${round(o.x)}"`, `y="${round(o.y)}"`,
    `font-family="${escapeXml(FONTS[o.font.family].css)}"`, `font-weight="${o.font.weight}"`, `font-size="${round(o.font.size)}"`,
    `fill="${o.fill}"`,
  ]
  if (o.anchor && o.anchor !== 'start') attrs.push(`text-anchor="${o.anchor}"`)
  if (o.letterSpacing) attrs.push(`letter-spacing="${round(o.letterSpacing)}"`)
  return `<text ${attrs.join(' ')}>${escapeXml(content)}</text>`
}

export const round = (n: number) => Math.round(n * 100) / 100

/** Deterministic pseudo-random numbers in [0, 1), so a card looks the same every time. */
export function seeded(seed: string): () => number {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ (c.codePointAt(0) ?? 0), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
