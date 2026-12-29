// Runs in the preview page. Draws each card once as an SVG; its preview and its PNG both come from that SVG.
import { CARDS } from '../cards/index.ts'
import { cardLabel, FONTS, type FontFamily, fontFaceCss, type FontUrls, HEIGHT, type Measure, WIDTH } from '../cards/svg.ts'
import type { CardData } from '../types.ts'

type Payload = { card: CardData; fonts: FontUrls }

const EXPORT_SCALE = 2
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const status = (msg: string) => { $('status').textContent = msg }

async function loadFonts(urls: FontUrls) {
  await Promise.all(
    (Object.keys(FONTS) as FontFamily[]).map(async (k) => {
      const face = new FontFace(FONTS[k].name, `url(${urls[k]})`, { weight: FONTS[k].weight })
      document.fonts.add(await face.load())
    }),
  )
}

function canvasMeasure(): Measure {
  const ctx = document.createElement('canvas').getContext('2d')
  if (!ctx) throw new Error('No canvas')
  return (text, font) => {
    ctx.font = `${font.weight} ${font.size}px ${FONTS[font.family].css}`
    return ctx.measureText(text).width
  }
}

/** Draws an image of the card at EXPORT_SCALE and returns it as a PNG. */
const png = (img: HTMLImageElement) =>
  new Promise<Blob>((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH * EXPORT_SCALE
    canvas.height = HEIGHT * EXPORT_SCALE
    const ctx = canvas.getContext('2d')
    if (!ctx) return reject(new Error('No canvas'))
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png')
  })

async function main() {
  const payload: Payload = JSON.parse($('payload').textContent ?? '')
  await loadFonts(payload.fonts)
  const env = { measure: canvasMeasure(), fontCss: fontFaceCss(payload.fonts) }

  const cards = await Promise.all(
    CARDS.map(async (c) => {
      const url = URL.createObjectURL(new Blob([c.draw(payload.card, env)], { type: 'image/svg+xml' }))
      const img = new Image(WIDTH, HEIGHT)
      img.src = url
      await img.decode()
      // Make the PNG now, so Download can save it inside the click: browsers block downloads
      // that start after the click has been handled.
      const card = { ...c, url, img, png: png(img), pngUrl: '' }
      card.png.then((b) => { card.pngUrl = URL.createObjectURL(b) }, () => {})
      return card
    }),
  )

  const preview = $<HTMLImageElement>('card')
  let selected = cards[0]
  const select = (id: string) => {
    selected = cards.find((c) => c.id === id) ?? cards[0]
    preview.src = selected.url
    preview.alt = `${selected.name} card. ${cardLabel(payload.card)}`
    status('')
  }

  // The picker: one radio per card, labelled with a thumbnail of the user's own card.
  const picker = $('picker')
  for (const [i, c] of cards.entries()) {
    const label = document.createElement('label')
    const input = document.createElement('input')
    input.type = 'radio'
    input.name = 'card'
    input.value = c.id
    input.checked = i === 0
    input.addEventListener('change', () => select(c.id))
    const thumb = document.createElement('img')
    thumb.src = c.url
    thumb.alt = ''
    thumb.width = WIDTH
    thumb.height = HEIGHT
    const name = document.createElement('span')
    name.textContent = c.name
    label.append(input, thumb, name)
    picker.append(label)
  }
  select(cards[0].id)

  $('copy').addEventListener('click', async () => {
    try {
      // Pass the promise itself: Safari needs the clipboard call inside the click.
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': selected.png })])
      status('Copied.')
    } catch {
      status('This browser cannot copy images. Use Download.')
    }
  })

  $('download').addEventListener('click', async () => {
    const card = selected
    try {
      if (!card.pngUrl) {
        status('Preparing…')
        card.pngUrl = URL.createObjectURL(await card.png)
      }
      const a = document.createElement('a')
      a.href = card.pngUrl
      a.download = `skilldust-${card.id}.png`
      a.click()
      status('Downloaded.')
    } catch {
      status('Download failed.')
    }
  })

  for (const id of ['copy', 'download']) $<HTMLButtonElement>(id).disabled = false
}

main().catch(() => status('Could not draw the cards.'))
