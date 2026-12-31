// Shared pieces for drawing cards as SVG strings. Runs in the browser and in tests.

export const WIDTH = 1200
export const HEIGHT = 675

/** Every card ends with the call to action, then where the project lives, a little quieter. */
export const CTA = 'Get yours: npx skilldust'
export const REPO = 'github.com/2ve2/skilldust'
/** Opacity of secondary lines: the repo link, the untouched split. */
export const QUIET = 0.7

/** Bundled fonts (see scripts/fonts.sh). Vertical metrics are hhea ascent/descent over units per em. */
export const FONTS = {
  bricolage: {
    name: 'Bricolage Grotesque', weight: '800', file: 'BricolageGrotesque-ExtraBold.woff2',
    css: "'Bricolage Grotesque', sans-serif", ascent: 930 / 1000, descent: 270 / 1000,
  },
  spline: {
    name: 'Spline Sans Mono', weight: '500 700', file: 'SplineSansMono-500-700.woff2',
    css: "'Spline Sans Mono', monospace", ascent: 1927 / 2000, descent: 473 / 2000,
  },
  archivo: {
    name: 'Archivo', weight: '500 900', file: 'Archivo-500-900.woff2',
    css: "'Archivo', sans-serif", ascent: 878 / 1000, descent: 210 / 1000,
  },
  familjen: {
    name: 'Familjen Grotesk', weight: '500 700', file: 'FamiljenGrotesk-500-700.woff2',
    css: "'Familjen Grotesk', sans-serif", ascent: 1230 / 1200, descent: 270 / 1200,
  },
  jersey: {
    name: 'Jersey 15', weight: '400', file: 'Jersey15-Regular.woff2',
    css: "'Jersey 15', sans-serif", ascent: 1050 / 1350, descent: 300 / 1350,
  },
} as const

export type FontFamily = keyof typeof FONTS
export type FontSpec = { family: FontFamily; weight: number; size: number }
export type FontUrls = Record<FontFamily, string>
/** Width in px of text set in a font. The browser measures with canvas; tests pass a fake. */
export type Measure = (text: string, font: FontSpec) => number
/** What a card needs besides its data: a way to measure text, and the @font-face rules to embed. */
export type CardEnv = { measure: Measure; fontCss: string }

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
 * The font, made smaller (down to minSize) until the text fits in maxWidth. Text that is still too
 * wide at minSize is for `fit` to shorten.
 */
export function shrink(text: string, maxWidth: number, font: FontSpec, minSize: number, measure: Measure): FontSpec {
  const width = measure(text, font)
  if (width <= maxWidth) return font
  return { ...font, size: Math.max(minSize, Math.floor(font.size * (maxWidth / width) * 10) / 10) }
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

/** Tops of blocks laid out like CSS `justify-content: space-between` in a column. */
export function spaceBetween(top: number, height: number, sizes: number[]): number[] {
  const gap = sizes.length > 1 ? (height - sizes.reduce((a, b) => a + b, 0)) / (sizes.length - 1) : 0
  const tops: number[] = []
  let y = top
  for (const s of sizes) {
    tops.push(y)
    y += s + gap
  }
  return tops
}

type TextOptions = {
  x: number; y: number; font: FontSpec; fill: string
  anchor?: 'start' | 'middle' | 'end'; letterSpacing?: number; tabular?: boolean; opacity?: number
}

/** A <text> element. `content` is escaped here. */
export function text(content: string, o: TextOptions): string {
  const attrs = [
    `x="${round(o.x)}"`, `y="${round(o.y)}"`,
    `font-family="${escapeXml(FONTS[o.font.family].css)}"`, `font-weight="${o.font.weight}"`, `font-size="${round(o.font.size)}"`,
    `fill="${o.fill}"`,
  ]
  if (o.anchor && o.anchor !== 'start') attrs.push(`text-anchor="${o.anchor}"`)
  if (o.letterSpacing) attrs.push(`letter-spacing="${round(o.letterSpacing)}"`)
  if (o.tabular) attrs.push('class="tnum"')
  if (o.opacity !== undefined && o.opacity < 1) attrs.push(`fill-opacity="${o.opacity}"`)
  return `<text ${attrs.join(' ')}>${escapeXml(content)}</text>`
}

/**
 * A filled box with its edges on whole pixels, the way Chrome paints CSS boxes and borders, so
 * rules and bars stay crisp. Use `exactRect` for shapes that are not CSS boxes in the design.
 */
export function rect(x: number, y: number, width: number, height: number, fill: string, extra = ''): string {
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  return exactRect(x0, y0, Math.round(x + width) - x0, Math.round(y + height) - y0, fill, extra)
}

export const exactRect = (x: number, y: number, width: number, height: number, fill: string, extra = '') =>
  `<rect x="${round(x)}" y="${round(y)}" width="${round(width)}" height="${round(height)}" fill="${fill}"${extra}/>`

/** The whole card: a 1200 × 675 SVG with the fonts embedded, so it renders the same anywhere. */
export const svgDocument = (label: string, fontCss: string, body: string[]) =>
  [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" role="img" aria-label="${escapeXml(label)}">`,
    `<style>${fontCss}.tnum{font-variant-numeric:tabular-nums}</style>`,
    ...body,
    '</svg>',
  ].join('')

/** The card's accessible label, the same for every card. */
export const cardLabel = (d: { name: string; installed: number; used: number }) =>
  `${d.name}: installed ${d.installed} ${d.installed === 1 ? 'tool' : 'tools'}, used ${d.used} in the last 30 days.`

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
