#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import { homedir, userInfo } from 'node:os'
import { version } from '../package.json'
import { claudePaths, scanClaude } from './agents/claude.ts'
import { helpText, parseArgs } from './args.ts'
import { clean, report } from './report.ts'
import { loadAssets, openBrowser, serve } from './server.ts'
import { toCardData } from './stats.ts'

function userName(): string {
  try {
    const n = execFileSync('git', ['config', 'user.name'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    if (n) return n
  } catch {}
  try { return userInfo().username } catch { return 'you' }
}

const tilde = (p: string) => (p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p)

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
  console.log(report(scan, card).join('\n'))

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
