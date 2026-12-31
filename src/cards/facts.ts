// The Facts card (designs/facts.png): a nutrition-label style 1200 × 675 SVG.
import { untouchedLine } from '../stats.ts'
import type { CardData } from '../types.ts'
import { baseline, type CardEnv, cardLabel, CTA, fit, type FontSpec, HEIGHT, rect, REPO, QUIET, shrink, spaceBetween, svgDocument, text, WIDTH } from './svg.ts'

const ORANGE = '#EE5A36'
const INK = '#111111'
const WHITE = '#FFFFFF'

// The label: a white box with a 5px border, 36px in from the edge, padded 26px 30px.
const CONTENT = { top: 67, height: 541 }
const LEFT = { x: 71, width: 430 }
const DIVIDER_X = 541 // the right column's 5px left border
const RIGHT = { x: 586, width: 543 }
const ROW_GAP = 24 // between a row's name and its value

const archivo = (size: number, weight = 500): FontSpec => ({ family: 'archivo', weight, size })

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function factsSvg(data: CardData, env: CardEnv): string {
  const { measure } = env
  const untouched = data.installed - data.used
  const body: string[] = [
    rect(0, 0, WIDTH, HEIGHT, ORANGE),
    rect(36, 36, 1128, 603, INK),
    rect(41, 41, 1118, 593, WHITE),
  ]

  // Left column: title, who, and the installed count.
  const [titleTop, whoTop, installedTop] = spaceBetween(CONTENT.top, CONTENT.height, [244, 112, 104])
  const h1 = archivo(136, 900)
  for (const [i, word] of ['Agent', 'Facts'].entries()) {
    body.push(text(word, { x: LEFT.x, y: baseline(titleTop + i * 122, 122, h1), font: h1, fill: INK, letterSpacing: -5 }))
  }

  body.push(rect(LEFT.x, whoTop, LEFT.width, 18, INK))
  const nameFont = archivo(30, 900)
  const titleFont = archivo(30)
  body.push(text(fit(data.name, LEFT.width, nameFont, measure), { x: LEFT.x, y: baseline(whoTop + 32, 40, nameFont), font: nameFont, fill: INK }))
  body.push(text(fit(`${data.title}, level ${data.level}`, LEFT.width, titleFont, measure), { x: LEFT.x, y: baseline(whoTop + 72, 40, titleFont), font: titleFont, fill: INK }))

  body.push(rect(LEFT.x, installedTop, LEFT.width, 8, INK))
  const labelFont = archivo(40, 900)
  const count = String(data.installed)
  const countRoom = LEFT.width - measure('Installed', labelFont) - ROW_GAP
  const countFont = shrink(count, countRoom, archivo(104, 900), 40, measure)
  const rowTop = installedTop + 16 // below the 8px rule and 8px padding; the row is 88px tall
  body.push(text('Installed', { x: LEFT.x, y: baseline(rowTop + 88 - 56, 56, labelFont), font: labelFont, fill: INK }))
  body.push(text(count, { x: LEFT.x + LEFT.width, y: baseline(rowTop, 88, countFont), font: countFont, fill: INK, anchor: 'end' }))

  // The column rule between the two halves.
  body.push(rect(DIVIDER_X, CONTENT.top, 5, CONTENT.height, INK))

  // Right column: header, rows, footnote.
  const rows: [string, string][] = [
    ...data.topTools.slice(0, 3).map((t): [string, string] => [t.name, plural(t.sessions, 'session', 'sessions')]),
    ['Tools used', String(data.used)],
    ['Tools untouched*', String(untouched)],
  ]
  // The last row (untouched) also holds the split by kind: 24px more.
  const SPLIT = 24
  const rowsHeight = rows.length * 60 + (rows.length - 1) * 2 + SPLIT
  // Footer: 18px rule, 14px padding, then the footnote, the call to action and the repo, 32px each.
  const [headTop, rowsTop, footTop] = spaceBetween(CONTENT.top, CONTENT.height, [50, rowsHeight, 128])

  const headFont = archivo(26)
  body.push(text('Amount per 30 days', { x: RIGHT.x, y: baseline(headTop, 32, headFont), font: headFont, fill: INK }))
  body.push(rect(RIGHT.x, headTop + 42, RIGHT.width, 8, INK))

  const nameCol = archivo(30, 900)
  const valueCol = archivo(30)
  for (const [i, [name, value]] of rows.entries()) {
    const top = rowsTop + i * 62
    const y = baseline(top + 11, 38, nameCol)
    const valueWidth = measure(value, valueCol)
    body.push(text(fit(name, RIGHT.width - valueWidth - ROW_GAP, nameCol, measure), { x: RIGHT.x, y, font: nameCol, fill: INK }))
    body.push(text(value, { x: RIGHT.x + RIGHT.width, y, font: valueCol, fill: INK, anchor: 'end' }))
    if (i < rows.length - 1) body.push(rect(RIGHT.x, top + 60, RIGHT.width, 2, INK))
  }
  const split = archivo(20)
  const lastTop = rowsTop + (rows.length - 1) * 62
  body.push(text(fit(untouchedLine(data.untouched), RIGHT.width, split, measure), {
    x: RIGHT.x + RIGHT.width, y: baseline(lastTop + 11 + 38, SPLIT, split), font: split, fill: INK, anchor: 'end', opacity: QUIET,
  }))

  body.push(rect(RIGHT.x, footTop, RIGHT.width, 18, INK))
  const percent = data.installed > 0 ? Math.round((untouched / data.installed) * 100) : 0
  const noteFont = archivo(24)
  const ctaFont = archivo(24, 900)
  body.push(text(fit(`*${percent}% of installed tools did nothing in 30 days.`, RIGHT.width, noteFont, measure), { x: RIGHT.x, y: baseline(footTop + 32, 32, noteFont), font: noteFont, fill: INK }))
  body.push(text(CTA, { x: RIGHT.x, y: baseline(footTop + 64, 32, ctaFont), font: ctaFont, fill: INK }))
  body.push(text(REPO, { x: RIGHT.x, y: baseline(footTop + 96, 32, noteFont), font: noteFont, fill: INK, opacity: QUIET }))

  return svgDocument(cardLabel(data), env.fontCss, body)
}
