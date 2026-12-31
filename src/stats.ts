import type { CardData, Tool } from './types.ts'

const byName = (a: Tool, b: Tool) => a.name.localeCompare(b.name)

/** Most sessions first, then most uses. */
export const rankBySessions = (tools: Tool[]) =>
  [...tools].sort((a, b) => b.sessions - a.sessions || b.uses - a.uses || byName(a, b))

/** Most uses first, then most sessions. */
export const rankByUses = (tools: Tool[]) =>
  [...tools].sort((a, b) => b.uses - a.uses || b.sessions - a.sessions || byName(a, b))

export const usedTools = (tools: Tool[]) => tools.filter((t) => t.uses > 0)

/** floor(sqrt(sum of sessions)), at least 1. */
export const level = (tools: Tool[]) =>
  Math.max(1, Math.floor(Math.sqrt(tools.reduce((n, t) => n + t.sessions, 0))))

/** Kinds of tool, matched against the words of a tool name. The first matching kind wins. */
const KINDS: [title: string, words: string[]][] = [
  ['Mobile', ['expo', 'android', 'ios', 'iphone', 'mobile', 'swift', 'swiftui', 'kotlin', 'flutter', 'native']],
  ['Frontend', ['frontend', 'design', 'ui', 'ux', 'css', 'style', 'styling', 'tailwind', 'shadcn', 'figma', 'banner',
    'impeccable', 'react', 'html', 'web', 'browser', 'chrome', 'devtools', 'playwright', 'puppeteer', 'accessibility', 'a11y']],
  ['Data', ['data', 'dataviz', 'kaggle', 'sql', 'postgres', 'sqlite', 'db', 'database', 'notebook', 'jupyter', 'pandas',
    'analytics', 'xlsx', 'excel', 'csv']],
  ['Review', ['pr', 'review', 'git', 'github', 'gitlab', 'merge', 'conflicts', 'lint']],
  ['Debug', ['debug', 'debugging', 'bug', 'bugs', 'diagnosing', 'tdd', 'test', 'testing', 'tests']],
  ['Ops', ['deploy', 'docker', 'kubernetes', 'k8s', 'ci', 'aws', 'gcp', 'azure', 'nix', 'terraform', 'infra', 'ops',
    'datadog', 'pagerduty', 'sentry']],
  ['Writing', ['writing', 'writer', 'docs', 'doc', 'docx', 'pdf', 'pptx', 'notion', 'research', 'copy', 'readme',
    'documentation', 'blog']],
]

export function kindOf(name: string): string | undefined {
  const words = new Set(name.toLowerCase().split(/[^a-z0-9]+/))
  return KINDS.find(([, ws]) => ws.some((w) => words.has(w)))?.[0]
}

/** "<Kind> mage" for the kind with the most sessions; "Tool mage" when nothing matches. */
export function title(tools: Tool[]): string {
  const weight = new Map<string, number>()
  for (const t of tools) {
    const k = kindOf(t.name)
    if (k && t.sessions > 0) weight.set(k, (weight.get(k) ?? 0) + t.sessions)
  }
  let best: string | undefined
  for (const [k] of KINDS) if ((weight.get(k) ?? 0) > (best ? weight.get(best)! : 0)) best = k
  return `${best ?? 'Tool'} mage`
}

export const unusedTools = (tools: Tool[]) => tools.filter((t) => t.uses === 0)

/** "1 skill", "3 skills", "no skills". */
export const countOf = (n: number, one: string, many: string) => (n === 0 ? `no ${many}` : `${n} ${n === 1 ? one : many}`)

/** The untouched tools by kind, as one line: "52 skills, 15 MCP servers". */
export const untouchedLine = (u: CardData['untouched']) =>
  `${countOf(u.skills, 'skill', 'skills')}, ${countOf(u.mcp, 'MCP server', 'MCP servers')}`

export function toCardData(tools: Tool[], name: string): CardData {
  const unused = unusedTools(tools)
  return {
    name,
    level: level(tools),
    title: title(tools),
    topTools: rankBySessions(usedTools(tools)).slice(0, 3).map((t) => ({ name: t.name, sessions: t.sessions })),
    installed: tools.length,
    used: usedTools(tools).length,
    untouched: {
      skills: unused.filter((t) => t.kind === 'skill').length,
      mcp: unused.filter((t) => t.kind === 'mcp').length,
    },
  }
}
