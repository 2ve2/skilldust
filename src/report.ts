// What the terminal shows. A pure function of the scan, so it can be tested without a server.
import { WINDOW_DAYS } from './agents/claude.ts'
import { rankBySessions, rankByUses, untouchedLine, unusedTools, usedTools } from './stats.ts'
import type { CardData, Scan, Tool } from './types.ts'

/** Names come from files on disk: drop control and bidi characters, keep them short. */
export function clean(s: string, max = 48): string {
  const chars = Array.from(s.replace(/[\p{Cc}\p{Bidi_Control}]/gu, ''))
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : chars.join('')
}

/** Items joined with ", ", wrapped to `width` columns, each line indented. */
export function wrap(items: string[], indent: string, width = 80): string[] {
  const lines: string[] = []
  let line = ''
  for (const [i, item] of items.entries()) {
    const piece = i < items.length - 1 ? `${item},` : item
    if (line && indent.length + line.length + 1 + piece.length > width) {
      lines.push(indent + line)
      line = piece
    } else {
      line = line ? `${line} ${piece}` : piece
    }
  }
  if (line) lines.push(indent + line)
  return lines
}

function table(title: string, tools: Tool[]): string[] {
  if (tools.length === 0) return [title, '  (none)']
  return [
    title,
    `  ${'sessions'.padStart(8)}  ${'uses'.padStart(6)}  kind   name`,
    ...tools.map((t) => `  ${String(t.sessions).padStart(8)}  ${String(t.uses).padStart(6)}  ${t.kind.padEnd(5)}  ${clean(t.name)}`),
  ]
}

/** Where an unused MCP server loads: every session (global config) or the projects that list it. */
const loadsWhere = (t: Tool) =>
  t.loads?.everySession ? 'every session' : t.loads?.projects.length ? t.loads.projects.map((p) => clean(p, 32)).join(', ') : '-'

const byName = (a: Tool, b: Tool) => a.name.localeCompare(b.name)

function untouchedSection(scan: Scan, card: CardData): string[] {
  const unused = unusedTools(scan.tools)
  const skills = unused.filter((t) => t.kind === 'skill').sort(byName)
  const servers = unused.filter((t) => t.kind === 'mcp').sort(byName)
  const out = [`Untouched in ${WINDOW_DAYS} days: ${untouchedLine(card.untouched)}`, '']

  out.push(skills.length ? `  Skills (${skills.length})` : '  Skills: none')
  out.push(...wrap(skills.map((t) => clean(t.name)), '    '))

  out.push('', servers.length ? `  MCP servers (${servers.length})` : '  MCP servers: none')
  const nameWidth = Math.max(0, ...servers.map((t) => clean(t.name).length))
  for (const t of servers) out.push(`    ${clean(t.name).padEnd(nameWidth)}  ${loadsWhere(t)}`)

  if (scan.uncounted.length) {
    const plugins = [...new Set(scan.uncounted.flatMap((s) => s.plugins))].sort().map((p) => clean(p))
    out.push('', `  Not counted: plugin MCP servers never used (${plugins.join(', ')})`)
    out.push(...wrap(scan.uncounted.map((s) => clean(s.name)), '    '))
  }
  return out
}

export function report(scan: Scan, card: CardData): string[] {
  const used = usedTools(scan.tools)
  return [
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
    '',
    ...untouchedSection(scan, card),
  ]
}
