// Runs in the preview page. Draws the card once as an SVG; the preview and the PNG both come from it.
import { receiptSvg } from '../cards/receipt.ts'
import { FONTS, type FontFamily, fontFaceCss, type FontUrls, HEIGHT, type Measure, WIDTH } from '../cards/svg.ts'
import type { CardData } from '../types.ts'

type Payload = { card: CardData; fonts: FontUrls }

const EXPORT_SCALE = 2
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = (msg: string) => { $('status').textContent = msg }

async function loadFonts(urls: FontUrls) {
  for (const k of Object.keys(FONTS) as FontFamily[]) {
    const face = new FontFace(FONTS[k].name, `url(${urls[k]})`, { weight: FONTS[k].weight })
    document.fonts.add(await face.load())
  }
}

function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d')!
  return (text, font) => {
    ctx.font = `${font.weight} ${font.size}px ${FONTS[font.family].css}`
    return ctx.measureText(text).width
  }
}

async function main() {
  const payload: Payload = JSON.parse($('payload').textContent!)
  await loadFonts(payload.fonts)
  const svg = receiptSvg(payload.card, { measure: canvasMeasure(), fontCss: fontFaceCss(payload.fonts) })
  const img = $<HTMLImageElement>('card')
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  img.alt = `${payload.card.name}: installed ${payload.card.installed} tools, used ${payload.card.used} in the last 30 days.`
  await img.decode()

  const png = () =>
    new Promise<Blob>((resolve, reject) => {
      const canvas = document.createElement('canvas')
      canvas.width = WIDTH * EXPORT_SCALE
      canvas.height = HEIGHT * EXPORT_SCALE
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
    })

  $('copy').addEventListener('click', async () => {
    try {
      // Pass the promise itself: Safari needs the clipboard call inside the click.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })])
      status('Copied.')
    } catch {
      status('This browser cannot copy images. Use Download.')
    }
  })

  $('download').addEventListener('click', async () => {
    try {
      const url = URL.createObjectURL(await png())
      const a = document.createElement('a')
      a.href = url
      a.download = 'skilldust.png'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      status('Downloaded.')
    } catch {
      status('Download failed.')
    }
  })

  for (const id of ['copy', 'download']) $<HTMLButtonElement>(id).disabled = false
}

main().catch(() => status('Could not draw the card.'))
