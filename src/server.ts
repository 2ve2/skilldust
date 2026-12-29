// Local preview: one page on 127.0.0.1, no network access from the page.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { FONTS, type FontFamily, type FontUrls } from './cards/svg.ts'
import type { CardData } from './types.ts'

export type Assets = { script: string; fonts: FontUrls }

/** Reads the built page script and the bundled fonts. `dir` is the folder that holds page.js. */
export function loadAssets(dir: URL): Assets {
  let script: string
  try {
    script = readFileSync(new URL('page.js', dir), 'utf8')
  } catch {
    throw new Error('page.js is missing. Run "bun run build" first.')
  }
  const fonts = {} as FontUrls
  for (const k of Object.keys(FONTS) as FontFamily[]) {
    const data = readFileSync(new URL(`../fonts/${FONTS[k].file}`, dir)).toString('base64')
    fonts[k] = `data:font/woff2;base64,${data}`
  }
  return { script, fonts }
}

export const csp = (nonce: string) =>
  [
    "default-src 'none'",
    `script-src 'nonce-${nonce}'`,
    `style-src 'nonce-${nonce}'`,
    'img-src blob: data:',
    'font-src data:',
    "connect-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')

/** JSON that is safe inside a <script> element. */
const scriptJson = (v: unknown) =>
  JSON.stringify(v).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)

const STYLE = `
:root{color-scheme:light dark;--bg:#f4f4f6;--fg:#1b1b1f;--muted:#5c5c66;--btn:#1b1b1f;--btn-fg:#fff;--ring:#2a57d6}
@media (prefers-color-scheme:dark){:root{--bg:#141417;--fg:#ececf1;--muted:#a3a3ad;--btn:#ececf1;--btn-fg:#141417;--ring:#8fa9ff}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
main{width:min(1200px,100%);padding:24px 16px}
img{display:block;width:100%;height:auto;aspect-ratio:1200/675}
#card{border-radius:8px;box-shadow:0 2px 24px rgb(0 0 0/.18)}
fieldset{border:0;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
legend{padding:0;margin-bottom:8px;font-weight:600}
fieldset label{display:grid;gap:6px;cursor:pointer;color:var(--muted)}
fieldset label img{border-radius:6px;outline:3px solid transparent;outline-offset:2px}
fieldset input{position:absolute;opacity:0;width:1px;height:1px}
fieldset label:has(input:checked){color:var(--fg);font-weight:600}
fieldset label:has(input:checked) img{outline-color:var(--fg)}
fieldset label:has(input:focus-visible) img{outline-color:var(--ring)}
.actions{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-top:20px}
button{font:inherit;font-weight:600;padding:10px 18px;border:0;border-radius:8px;background:var(--btn);color:var(--btn-fg);cursor:pointer}
button:disabled{opacity:.4;cursor:default}
button:focus-visible{outline:3px solid var(--ring);outline-offset:2px}
`

export function pageHtml(card: CardData, assets: Assets, nonce: string): string {
  const script = assets.script.replace(/<\/script/gi, '<\\/script')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>skilldust</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<main>
<img id="card" alt="" width="1200" height="675">
<fieldset id="picker"><legend>Pick a card</legend></fieldset>
<div class="actions">
<button id="copy" type="button" disabled>Copy image</button>
<button id="download" type="button" disabled>Download</button>
<span id="status" role="status"></span>
</div>
</main>
<script type="application/json" id="payload">${scriptJson({ card, fonts: assets.fonts })}</script>
<script nonce="${nonce}">${script}</script>
</body>
</html>`
}

export type Preview = { url: string; close: () => Promise<void> }

/** Serves the page on 127.0.0.1 with a random port. Other hosts, paths and methods are refused. */
export async function serve(card: CardData, assets: Assets): Promise<Preview> {
  const nonce = randomBytes(16).toString('base64')
  const html = pageHtml(card, assets, nonce)
  let host = ''
  const server = createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    if (req.headers.host !== host) return void res.writeHead(403).end('Forbidden')
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, { Allow: 'GET, HEAD' }).end()
    if ((req.url ?? '/').split('?')[0] !== '/') return void res.writeHead(404).end('Not found')
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': csp(nonce),
      'Cross-Origin-Opener-Policy': 'same-origin',
    })
    res.end(req.method === 'HEAD' ? undefined : html)
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    url: `http://${host}/`,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()) }),
  }
}

/** Opens the URL in the default browser. Failure is fine: the URL is printed too. */
export function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', url]]
    : ['xdg-open', [url]]
  try {
    // Verbatim so cmd gets `start "" <url>` (an empty window title) rather than an escaped `\"\"`.
    const child = spawn(cmd, args as string[], { stdio: 'ignore', detached: true, windowsHide: true, windowsVerbatimArguments: true })
    child.on('error', () => {})
    child.unref()
  } catch {}
}
