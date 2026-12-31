// The Receipt card (designs/receipt.png): 1200 × 675 SVG.
import { untouchedLine } from '../stats.ts'
import type { CardData } from '../types.ts'
import { baseline, type CardEnv, cardLabel, CTA, exactRect, fit, type FontSpec, HEIGHT, type Measure, rect, REPO, QUIET, round, seeded, spaceBetween, svgDocument, text, WIDTH } from './svg.ts'

const BLUE = '#2A57D6'
const WHITE = '#FFFFFF'
const INK = '#1B1B1F'

const HEADLINE = { x: 56, top: 56, width: 500, size: 98, letterSpacing: -2 }
const PAPER = { x: 608, width: 520, height: 632 }
const INNER = { x: 648, width: 440 } // paper minus 40px padding each side
const BARCODE = { x: INNER.x, y: 542, width: INNER.width, height: 76 }
const ROW_GAP = 24 // between a tool name and its count

const mono = (size: number, weight = 500): FontSpec => ({ family: 'spline', weight, size })

export type Bar = { x: number; y: number; width: number; height: number; thick: boolean }

/**
 * One bar per installed tool; used ones are thick. Bars are thin 3, thick 12, gap 5 (the design's
 * 46 bars fill 444 units exactly). Too many bars for one row become stacked rows.
 */
export function barcode(installed: number, used: number, seed: string, box = BARCODE): Bar[] {
  if (installed <= 0) return []
  const rng = seeded(seed)
  const order = Array.from({ length: installed }, (_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  const thick = new Set(order.slice(0, Math.min(used, installed)))
  const units = (from: number, to: number) => {
    let u = 5 * (to - from - 1)
    for (let i = from; i < to; i++) u += thick.has(i) ? 12 : 3
    return u
  }

  const MIN_SCALE = 0.5 // below this, start a new row
  const MAX_SCALE = 1.5 // few bars do not grow wider than this
  const MAX_ROWS = 4 // past this, bars get thinner instead
  const ROW_SPACE = 6
  // Split into the fewest rows (at most MAX_ROWS) whose widest row fits at MIN_SCALE.
  const split = (rows: number) => {
    const size = Math.ceil(installed / rows)
    const out: [number, number][] = []
    for (let s = 0; s < installed; s += size) out.push([s, Math.min(installed, s + size)])
    return out
  }
  let rowsWanted = 1
  while (rowsWanted < MAX_ROWS && Math.max(...split(rowsWanted).map(([s, e]) => units(s, e))) * MIN_SCALE > box.width) rowsWanted++
  const rows = split(rowsWanted)

  const bars: Bar[] = []
  const rowHeight = (box.height - (rows.length - 1) * ROW_SPACE) / rows.length
  for (const [row, [s, e]] of rows.entries()) {
    const total = units(s, e)
    const scale = rows.length === 1 ? Math.min(MAX_SCALE, box.width / total) : box.width / total
    let x = box.x + (box.width - total * scale) / 2
    const y = box.y + row * (rowHeight + ROW_SPACE)
    for (let i = s; i < e; i++) {
      const w = (thick.has(i) ? 12 : 3) * scale
      bars.push({ x, y, width: w, height: rowHeight, thick: thick.has(i) })
      x += w + 5 * scale
    }
  }
  return bars
}

/**
 * Dashed rule drawn like Chrome draws a 3px CSS dashed border: on whole pixels, dashes twice the
 * width with gaps of the width, the gaps stretched a little so both ends are dashes.
 */
function rule(top: number): string {
  const width = 3
  const dash = 2 * width
  const count = Math.floor((INNER.width + width) / (dash + width))
  const gap = (INNER.width - count * dash) / (count - 1)
  const y = Math.round(top) + width / 2
  return `<line x1="${INNER.x}" y1="${y}" x2="${INNER.x + INNER.width}" y2="${y}" stroke="${INK}" stroke-width="${width}" stroke-dasharray="${dash} ${round(gap)}"/>`
}

/** A receipt line: name on the left, value on the right; the name is shortened to fit. */
function line(top: number, lineHeight: number, font: FontSpec, name: string, value: string, measure: Measure): string {
  const y = baseline(top, lineHeight, font)
  const valueWidth = measure(value, font)
  const left = fit(name, INNER.width - valueWidth - ROW_GAP, font, measure)
  return text(left, { x: INNER.x, y, font, fill: INK }) +
    text(value, { x: INNER.x + INNER.width, y, font, fill: INK, anchor: 'end' })
}

function headline(installed: number, used: number, measure: Measure): string {
  const lines = ['I installed', `${installed} ${installed === 1 ? 'tool' : 'tools'}.`, `I use ${used}.`]
  const widthAt = (size: number, s: string) =>
    measure(s, { family: 'bricolage', weight: 800, size }) + HEADLINE.letterSpacing * (size / HEADLINE.size) * Array.from(s).length
  const widest = Math.max(...lines.map((s) => widthAt(HEADLINE.size, s)))
  const size = widest > HEADLINE.width ? Math.floor(HEADLINE.size * (HEADLINE.width / widest) * 10) / 10 : HEADLINE.size
  const font: FontSpec = { family: 'bricolage', weight: 800, size }
  const letterSpacing = HEADLINE.letterSpacing * (size / HEADLINE.size)
  return lines
    .map((s, i) => text(s, { x: HEADLINE.x, y: baseline(HEADLINE.top + i * size, size, font), font, fill: WHITE, letterSpacing }))
    .join('')
}

export function receiptSvg(data: CardData, env: CardEnv): string {
  const { measure } = env
  const center = INNER.x + INNER.width / 2
  const untouched = data.installed - data.used

  // The paper's 7 blocks, spread between its 34px top and 14px bottom padding as in the design.
  // The totals block ends with the untouched split, a 26px line under the untouched count.
  const tops = spaceBetween(34, PAPER.height - 34 - 14, [118, 3, 108, 3, 116 + 26, 3, BARCODE.height])

  const header = [
    text(fit(data.name, INNER.width, mono(38, 700), measure), { x: center, y: baseline(tops[0], 46, mono(38, 700)), font: mono(38, 700), fill: INK, anchor: 'middle' }),
    text(fit(`${data.title}, level ${data.level}`, INNER.width, mono(25), measure), { x: center, y: baseline(tops[0] + 46, 36, mono(25)), font: mono(25), fill: INK, anchor: 'middle' }),
    text('Last 30 days', { x: center, y: baseline(tops[0] + 82, 36, mono(25)), font: mono(25), fill: INK, anchor: 'middle' }),
  ]

  const top = data.topTools.length
    ? data.topTools.slice(0, 3).map((t, i) => line(tops[2] + i * 36, 36, mono(25), t.name, `${t.sessions}x`, measure))
    : [text('No tools used', { x: INNER.x, y: baseline(tops[2], 36, mono(25)), font: mono(25), fill: INK })]

  const totals = [
    line(tops[4], 36, mono(25), 'Installed', String(data.installed), measure),
    line(tops[4] + 36, 36, mono(25), 'Used', String(data.used), measure),
    line(tops[4] + 72, 44, mono(32, 700), 'Untouched', String(untouched), measure),
    text(fit(untouchedLine(data.untouched), INNER.width, mono(20), measure), {
      x: INNER.x + INNER.width, y: baseline(tops[4] + 116, 26, mono(20)), font: mono(20), fill: INK, anchor: 'end', opacity: QUIET,
    }),
  ]

  const bars = barcode(data.installed, data.used, `${data.name}|${data.installed}|${data.used}`)
  const barcodeSvg = bars
    .map((b) => exactRect(b.x, b.y, b.width, b.height, INK, b.thick ? ' data-used=""' : ''))
    .join('')

  const zigzag = Array.from({ length: 26 }, (_, i) => `L${i * 20 + 10} 18L${i * 20 + 20} 0`).join('')

  return svgDocument(cardLabel(data), env.fontCss, [
    rect(0, 0, WIDTH, HEIGHT, BLUE),
    headline(data.installed, data.used, measure),
    // The footer of the blue column: two 32px lines ending 52px above the bottom edge.
    text(CTA, { x: HEADLINE.x, y: baseline(559, 32, mono(24)), font: mono(24), fill: WHITE }),
    text(REPO, { x: HEADLINE.x, y: baseline(591, 32, mono(24)), font: mono(24), fill: WHITE, opacity: QUIET }),
    rect(PAPER.x, 0, PAPER.width, PAPER.height, WHITE),
    `<path transform="translate(${PAPER.x} ${PAPER.height - 1})" fill="${WHITE}" d="M0 0${zigzag}Z"/>`,
    ...header,
    rule(tops[1]),
    ...top,
    rule(tops[3]),
    ...totals,
    rule(tops[5]),
    `<g id="barcode">${barcodeSvg}</g>`,
  ])
}
