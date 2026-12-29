#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { homedir, userInfo } from 'node:os'
import { version } from '../package.json'
import { claudePaths, scanClaude, WINDOW_DAYS } from './agents/claude.ts'
import { helpText, parseArgs } from './args.ts'
import { loadAssets, openBrowser, serve } from './server.ts'
import { rankBySessions, rankByUses, toCardData, usedTools } from './stats.ts'
import type { Tool } from './types.ts'

function userName(): string {
  try {
    const n = execFileSync('git', ['config', 'user.name'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    if (n) return n
  } catch {}
  try { return userInfo().username } catch { return 'you' }
}

/** Names come from files on disk: drop control and bidi characters, keep them short. */
function clean(s: string, max = 48): string {
  const chars = Array.from(s.replace(/[\p{Cc}\p{Bidi_Control}]/gu, ''))
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('')
}

const tilde = (p: string) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p)

function table(title: string, tools: Tool[]): string[] {
  if (tools.length === 0) return [title, '  (none)']
  return [
    title,
    `  ${'sessions'.padStart(8)}  ${'uses'.padStart(6)}  kind   name`,
    ...tools.map((t) => `  ${String(t.sessions).padStart(8)}  ${String(t.uses).padStart(6)}  ${t.kind.padEnd(5)}  ${clean(t.name)}`),
  ]
}

async function main() {
  const command = parseArgs(process.argv.slice(2))
  if (command.kind === 'help') return void process.stdout.write(helpText(version))
  if (command.kind === 'version') return void console.log(version)
  if (command.kind === 'error') {
    console.error(`skilldust: ${command.message}`)
    console.error('Run "npx skilldust --help" for usage.')
    process.exit(2)
  }

  const paths = claudePaths()
  const scan = await scanClaude(paths)
  if (scan.logFiles === 0) {
    console.error(`skilldust: no Claude Code data found in ${tilde(paths.configDir)}.`)
    console.error('Use Claude Code at least once, or set CLAUDE_CONFIG_DIR if your config lives elsewhere.')
    process.exit(1)
  }

  const card = toCardData(scan.tools, clean(userName()))
  const used = usedTools(scan.tools)
  const out = [
    `skilldust: Claude Code, last ${WINDOW_DAYS} days (${scan.logFiles} log files)`,
    '',
    `  Installed  ${String(card.installed).padStart(4)}`,
    `  Used       ${String(card.used).padStart(4)}`,
    `  Untouched  ${String(card.installed - card.used).padStart(4)}   untouched in ${WINDOW_DAYS} days`,
    '',
    `  ${card.name}, ${card.title}, level ${card.level}`,
    `  Card top 3: ${card.topTools.map((t) => `${clean(t.name)} (${t.sessions})`).join(', ') || '(none)'}`,
    '',
    ...table('Top 10 by sessions', rankBySessions(used).slice(0, 10)),
    '',
    ...table('Top 10 by uses', rankByUses(used).slice(0, 10)),
    '',
    ...table('Seen in logs but not installed (not on the card)', rankBySessions(scan.notInstalled)),
  ]
  console.log(out.join('\n'))

  const preview = await serve(card, loadAssets(new URL('.', import.meta.url)))
  console.log(`\nYour card: ${preview.url}\nPress Ctrl+C to stop.`)
  openBrowser(preview.url)
  const stop = () => void preview.close().then(() => process.exit(0))
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

main().catch((e) => {
  console.error(`skilldust: ${e instanceof Error ? e.message : String(e)}`)
  process.exit(1)
})
