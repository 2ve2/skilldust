// The Pixel card (designs/pixel.png): a game-profile style 1200 × 675 SVG.
import type { CardData } from '../types.ts'
import { baseline, type CardEnv, cardLabel, CTA, fit, type FontSpec, HEIGHT, rect, REPO, REPO_OPACITY, round, shrink, spaceBetween, svgDocument, text, WIDTH } from './svg.ts'

const PINK = '#F3B6CB'
const INK = '#2B1B4D'
const YELLOW = '#F7BE38'
const MUTED = '#C97F9B'

const PANEL = { x: 40, y: 40, width: 340, height: 595 } // 6px border, padding 24px 24px 20px
const MAGE = { x: 64, y: 70, width: 292, height: 438 }
const RIGHT = { x: 428, top: 40, width: 732, height: 595 }
const NAME_COL = 236
const COL_GAP = 20

const familjen = (size: number, weight = 500): FontSpec => ({ family: 'familjen', weight, size })
const jersey = (size: number): FontSpec => ({ family: 'jersey', weight: 400, size })

/** The mage from the design, in its own 14 × 21 pixel grid (viewBox "2 0 14 21"). */
const MAGE_PATHS: [string, string][] = [
  [INK, 'M8 0h2v1h-2zM7 1h3v1h-3zM7 2h4v1h-4zM6 3h5v1h-5zM6 4h6v1h-6zM3 6h11v1h-11zM4 7h1v5h-1zM12 7h1v5h-1zM5 20h3v1h-3zM9 20h3v1h-3zM14 5h1v16h-1z'],
  ['#E0527F', 'M5 5h7v1h-7zM13 2h3v3h-3zM5 15h7v1h-7z'],
  ['#FFFFFF', 'M14 3h1v1h-1z'],
  ['#A9643F', 'M5 7h7v3h-7zM6 10h5v1h-5z'],
  ['#1F6F5C', 'M5 11h7v1h-7zM4 12h9v1h-9zM3 13h10v2h-10zM4 15h1v1h-1zM12 15h1v1h-1zM4 16h9v2h-9zM3 18h11v2h-11z'],
  ['#A9643F', 'M13 13h1v1h-1zM3 15h1v1h-1z'],
  [INK, 'M6 8h1v1h-1zM10 8h1v1h-1z'],
]

export type Slot = { x: number; y: number; size: number; border: number; used: boolean }

/**
 * One slot per installed tool, used ones first and filled. The design's grid is 23 columns with
 * 6px gaps, which holds 46 tools in two rows. More tools get more, smaller columns so the grid
 * stays at most `maxHeight` tall. Gap and border shrink with the slot.
 */
export function slots(installed: number, used: number, x: number, y: number, width: number, maxHeight = 120): Slot[] {
  if (installed <= 0) return []
  const GAP = 6 / ((width - 22 * 6) / 23) // gap as a share of the design's slot size
  const layout = (cols: number) => {
    const size = width / (cols + (cols - 1) * GAP)
    const rows = Math.ceil(installed / cols)
    return { cols, size, height: rows * size + (rows - 1) * size * GAP }
  }
  let best = layout(23)
  while (best.height > maxHeight && best.cols < installed) best = layout(best.cols + 1)

  const gap = best.size * GAP
  const border = (3 / ((width - 22 * 6) / 23)) * best.size
  return Array.from({ length: installed }, (_, i) => ({
    x: x + (i % best.cols) * (best.size + gap),
    y: y + Math.floor(i / best.cols) * (best.size + gap),
    size: best.size,
    border,
    used: i < used,
  }))
}

export function pixelSvg(data: CardData, env: CardEnv): string {
  const { measure } = env
  const body: string[] = [
    rect(0, 0, WIDTH, HEIGHT, PINK),
    rect(PANEL.x, PANEL.y, PANEL.width, PANEL.height, INK),
    rect(PANEL.x + 6, PANEL.y + 6, PANEL.width - 12, PANEL.height - 12, YELLOW),
    `<svg x="${MAGE.x}" y="${MAGE.y}" width="${MAGE.width}" height="${MAGE.height}" viewBox="2 0 14 21" shape-rendering="crispEdges">` +
      MAGE_PATHS.map(([fill, d]) => `<path fill="${fill}" d="${d}"/>`).join('') + '</svg>',
  ]

  const panelInner = PANEL.width - 12 - 48
  const levelText = `Level ${data.level}`
  const levelFont = shrink(levelText, panelInner, jersey(72), 36, measure)
  body.push(text(fit(levelText, panelInner, levelFont, measure), { x: PANEL.x + PANEL.width / 2, y: baseline(PANEL.y + PANEL.height - 6 - 20 - 64, 64, levelFont), font: levelFont, fill: INK, anchor: 'middle' }))

  // Right column: name, most used, slots, footer, spread like the design's flex column.
  const top = data.topTools.slice(0, 3)
  const rowCount = Math.max(1, top.length)
  const usedHeight = 28 + 12 + rowCount * 36 + (rowCount - 1) * 12
  const grid = slots(data.installed, data.used, RIGHT.x, 0, RIGHT.width)
  const gridHeight = grid.length ? grid[grid.length - 1].y + grid[0].size : 0
  const [nameTop, usedTop, slotsTop, footTop] = spaceBetween(RIGHT.top, RIGHT.height, [158, usedHeight, 36 + 14 + gridHeight, 56])

  const nameFont = shrink(data.name, RIGHT.width, jersey(148), 72, measure)
  body.push(text(fit(data.name, RIGHT.width, nameFont, measure), { x: RIGHT.x, y: baseline(nameTop, 112, nameFont), font: nameFont, fill: INK }))
  const titleFont = familjen(34, 700)
  body.push(text(fit(data.title, RIGHT.width, titleFont, measure), { x: RIGHT.x, y: baseline(nameTop + 116, 42, titleFont), font: titleFont, fill: INK }))

  const small = familjen(22)
  body.push(text('Most used in the last 30 days', { x: RIGHT.x, y: baseline(usedTop, 28, small), font: small, fill: INK }))
  const rowFont = familjen(28, 700)
  if (top.length === 0) {
    body.push(text('No tools used', { x: RIGHT.x, y: baseline(usedTop + 40, 36, rowFont), font: rowFont, fill: INK }))
  }
  const numberCol = Math.max(64, ...top.map((t) => measure(String(t.sessions), rowFont)))
  const barCol = RIGHT.width - NAME_COL - numberCol - 2 * COL_GAP
  const most = Math.max(1, ...top.map((t) => t.sessions))
  for (const [i, t] of top.entries()) {
    const rowTop = usedTop + 40 + i * 48
    const y = baseline(rowTop, 36, rowFont)
    body.push(text(fit(t.name, NAME_COL, rowFont, measure), { x: RIGHT.x, y, font: rowFont, fill: INK }))
    body.push(rect(RIGHT.x + NAME_COL + COL_GAP, rowTop + 6, (t.sessions / most) * barCol, 24, INK))
    body.push(text(String(t.sessions), { x: RIGHT.x + RIGHT.width, y, font: rowFont, fill: INK, anchor: 'end', tabular: true }))
  }

  const tools = `${data.installed} ${data.installed === 1 ? 'tool' : 'tools'} installed, ${data.used} actually used`
  body.push(text(fit(tools, RIGHT.width, rowFont, measure), { x: RIGHT.x, y: baseline(slotsTop, 36, rowFont), font: rowFont, fill: INK }))
  const gridTop = slotsTop + 50
  body.push(
    `<g id="slots">${grid
      .map((s) => {
        // A CSS box: edges on whole pixels, the border drawn inside them.
        const x0 = Math.round(s.x)
        const y0 = Math.round(gridTop + s.y)
        const side = Math.round(s.x + s.size) - x0
        const half = s.border / 2
        return `<rect x="${round(x0 + half)}" y="${round(y0 + half)}" width="${round(side - s.border)}" height="${round(side - s.border)}" fill="${s.used ? YELLOW : 'none'}" stroke="${s.used ? INK : MUTED}" stroke-width="${round(s.border)}"${s.used ? ' data-used=""' : ''}/>`
      })
      .join('')}</g>`,
  )

  body.push(text(CTA, { x: RIGHT.x, y: baseline(footTop, 28, small), font: small, fill: INK }))
  body.push(text(REPO, { x: RIGHT.x, y: baseline(footTop + 28, 28, small), font: small, fill: INK, opacity: REPO_OPACITY }))
  return svgDocument(cardLabel(data), env.fontCss, body)
}
