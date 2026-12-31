import { afterAll, describe, expect, test } from 'bun:test'
import { request } from 'node:http'
import { csp, pageHtml, type Preview, serve } from '../src/server.ts'
import type { CardData } from '../src/types.ts'

const card: CardData = {
  name: '</script><script>alert(1)</script>\u2028', level: 1, title: 'Tool mage', installed: 1, used: 0, topTools: [], untouched: { skills: 1, mcp: 0 },
}
const assets = { script: 'console.log("</script>")', fonts: { bricolage: 'data:font/woff2;base64,AA==', spline: 'data:font/woff2;base64,AA==', archivo: 'data:font/woff2;base64,AA==', familjen: 'data:font/woff2;base64,AA==', jersey: 'data:font/woff2;base64,AA==' } }

/** Raw request, so the Host header can be anything. */
function get(url: string, opts: { host?: string; method?: string; path?: string } = {}) {
  const u = new URL(url)
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = request({ host: u.hostname, port: u.port, path: opts.path ?? '/', method: opts.method ?? 'GET', headers: { host: opts.host ?? u.host } }, (res) => {
      let body = ''
      res.on('data', (c) => (body += c))
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body }))
    })
    req.on('error', reject)
    req.end()
  })
}

describe('page', () => {
  const html = pageHtml(card, assets, 'NONCE')
  test('data and script cannot close their <script> elements', () => {
    expect(html.match(/<\/script>/g)!.length).toBe(2)
    expect(html).not.toContain('\u2028')
  })
  test('the card data reads back unchanged', () => {
    const json = /<script type="application\/json" id="payload">(.*?)<\/script>/s.exec(html)![1]
    expect(JSON.parse(json).card).toEqual(card)
  })
  test('inline script and style carry the nonce', () => {
    expect(html).toContain('<script nonce="NONCE">')
    expect(html).toContain('<style nonce="NONCE">')
  })
})

describe('content security policy', () => {
  const policy = csp('N')
  test('allows no network access', () => {
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("connect-src 'none'")
    expect(policy).toContain("script-src 'nonce-N'")
    expect(policy).toContain('img-src blob: data:')
    expect(policy).toContain('font-src data:')
    expect(policy).not.toMatch(/https?:|\*|'self'|'unsafe-/)
  })
})

describe('server', () => {
  let preview: Preview
  afterAll(() => preview?.close())

  test('listens on 127.0.0.1 with a random port', async () => {
    preview = await serve(card, assets)
    expect(preview.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/)
  })
  test('serves the page with the CSP', async () => {
    const r = await get(preview.url)
    expect(r.status).toBe(200)
    expect(r.headers['content-security-policy']).toContain("default-src 'none'")
    expect(r.headers['x-content-type-options']).toBe('nosniff')
    expect(r.body).toContain('<img id="card"')
  })
  test('refuses other Host headers', async () => {
    for (const host of ['localhost', 'evil.example', `localhost:${new URL(preview.url).port}`, '127.0.0.1']) {
      expect((await get(preview.url, { host })).status).toBe(403)
    }
  })
  test('refuses other paths and methods', async () => {
    expect((await get(preview.url, { path: '/fonts/x.woff2' })).status).toBe(404)
    expect((await get(preview.url, { method: 'POST' })).status).toBe(405)
  })
})
