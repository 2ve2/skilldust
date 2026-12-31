// Everything that knows how Claude Code stores its config and logs.
// Reads only. Never prints or returns message text, tool inputs or file contents:
// only tool names and counts leave this module.
import { createReadStream, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Scan, Tool, UncountedServer } from '../types.ts'

export const WINDOW_DAYS = 30
const DAY_MS = 86_400_000
/** A Skill call this soon after a typed /command for the same skill is the same run. */
const COMMAND_MATCH_MS = 60_000

export type ClaudePaths = { configDir: string; claudeJson: string }

export function claudePaths(env: NodeJS.ProcessEnv = process.env, home = homedir()): ClaudePaths {
  const dir = env.CLAUDE_CONFIG_DIR
  if (dir) return { configDir: dir, claudeJson: join(dir, '.claude.json') }
  return { configDir: join(home, '.claude'), claudeJson: join(home, '.claude.json') }
}

/** How a server name is written inside `mcp__<server>__<tool>`. */
export const logName = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_')

// ---------- small safe file helpers ----------

const isFile = (p: string) => { try { return statSync(p).isFile() } catch { return false } }
const isDir = (p: string) => { try { return statSync(p).isDirectory() } catch { return false } }
const list = (p: string) => { try { return readdirSync(p) } catch { return [] } }
function readJson(p: string): any {
  try { return JSON.parse(readFileSync(p, 'utf8')) } catch { return undefined }
}
const objectKeys = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x) : [])

/** The `name` in a SKILL.md frontmatter, or the fallback. */
function skillName(file: string, fallback: string): string {
  let text: string
  try { text = readFileSync(file, 'utf8') } catch { return fallback }
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const line = fm && /^name:[ \t]*(.*?)[ \t]*$/m.exec(fm[1])
  const value = line?.[1].replace(/^(['"])(.*)\1$/, '$2').trim()
  return value || fallback
}

/** Skills in `<dir>/<name>/SKILL.md`. Folders may be symlinks. */
function skillsIn(dir: string, skip: string[] = []): string[] {
  const out: string[] = []
  for (const n of list(dir)) {
    if (n.startsWith('.') || skip.includes(n)) continue
    const file = join(dir, n, 'SKILL.md')
    if (isFile(file)) out.push(skillName(file, n))
  }
  return out
}

// ---------- what is installed ----------

type Entry = {
  name: string; kind: Tool['kind']; always: boolean; uses: number; sessions: Set<string>
  // Where an MCP server comes from: the global config, project folders, plugins.
  everySession: boolean; projects: Set<string>; plugins: Set<string>
  /** The name as a plugin spells it, which can differ in case from a merged connector's. */
  pluginLabel?: string
}

/** Where a tool was found, for MCP servers. */
type Origin = { global: true } | { project: string } | { plugin: string }

const newEntry = (name: string, kind: Tool['kind'], always: boolean): Entry =>
  ({ name, kind, always, uses: 0, sessions: new Set(), everySession: false, projects: new Set(), plugins: new Set() })

/** A project folder as people know it: its folder name, or ~ for the home folder. */
const projectName = (dir: string) => (dir === homedir() ? '~' : basename(dir) || dir)

/** Installed tools, merged by kind and lower-case name, plus the log spellings that point at each. */
class Registry {
  entries = new Map<string, Entry>()
  private aliases = new Map<string, Entry>()

  /** `always`: counts as installed even without use. Otherwise it is listed only when used. */
  add(kind: Tool['kind'], name: string, always: boolean, logNames: string[], origin?: Origin) {
    const key = `${kind}:${name.toLowerCase()}`
    let e = this.entries.get(key)
    if (!e) this.entries.set(key, (e = newEntry(name, kind, always)))
    else if (always) e.always = true
    if (origin && 'global' in origin) e.everySession = true
    if (origin && 'project' in origin) e.projects.add(projectName(origin.project))
    if (origin && 'plugin' in origin) {
      e.plugins.add(origin.plugin)
      e.pluginLabel ??= name
    }
    for (const a of logNames) if (!this.aliases.has(`${kind}:${a}`)) this.aliases.set(`${kind}:${a}`, e)
  }

  find(kind: Tool['kind'], logId: string) {
    return this.aliases.get(`${kind}:${logId}`)
  }
}

function pluginName(root: string, fallback: string): string {
  const n = readJson(join(root, '.claude-plugin', 'plugin.json'))?.name
  return typeof n === 'string' && n ? n : fallback
}

function addPlugin(reg: Registry, root: string, plugin: string) {
  for (const s of skillsIn(join(root, 'skills'))) reg.add('skill', `${plugin}:${s}`, true, [`${plugin}:${s}`])
  const rootSkill = join(root, 'SKILL.md')
  if (isFile(rootSkill)) {
    const s = skillName(rootSkill, plugin)
    reg.add('skill', `${plugin}:${s}`, true, [`${plugin}:${s}`])
  }
  const mcpJson = readJson(join(root, '.mcp.json'))
  const servers = new Set([
    ...objectKeys(mcpJson?.mcpServers ?? mcpJson),
    ...objectKeys(readJson(join(root, '.claude-plugin', 'plugin.json'))?.mcpServers),
  ])
  for (const s of servers) reg.add('mcp', s, false, [logName(`plugin_${plugin}_${s}`)], { plugin })
}

function addMcpServers(reg: Registry, servers: unknown, origin: Origin) {
  for (const s of objectKeys(servers)) reg.add('mcp', s, true, [logName(s)], origin)
}

function installed(paths: ClaudePaths, projectDirs: Set<string>): Registry {
  const reg = new Registry()
  const { configDir } = paths
  const claudeJson = readJson(paths.claudeJson) ?? {}
  const enabled = readJson(join(configDir, 'settings.json'))?.enabledPlugins ?? {}

  // Skills.
  for (const s of skillsIn(join(configDir, 'skills'), ['synced'])) reg.add('skill', s, true, [s])
  for (const org of list(join(configDir, 'skills', 'synced'))) {
    if (org.startsWith('.')) continue
    for (const s of skillsIn(join(configDir, 'skills', 'synced', org))) {
      reg.add('skill', s, true, [`anthropic-skills:${s}`, s])
    }
  }
  for (const p of objectKeys(claudeJson.projects)) projectDirs.add(p)
  for (const dir of projectDirs) {
    for (const s of skillsIn(join(dir, '.claude', 'skills'))) reg.add('skill', s, true, [s])
  }

  // MCP servers from config.
  addMcpServers(reg, claudeJson.mcpServers, { global: true })
  for (const p of objectKeys(claudeJson.projects)) addMcpServers(reg, claudeJson.projects[p]?.mcpServers, { project: p })
  for (const dir of projectDirs) addMcpServers(reg, readJson(join(dir, '.mcp.json'))?.mcpServers, { project: dir })

  // claude.ai connectors: listed only when used.
  const connectors = Array.isArray(claudeJson.claudeAiMcpEverConnected) ? claudeJson.claudeAiMcpEverConnected : []
  for (const c of connectors) {
    if (typeof c === 'string' && c) reg.add('mcp', c.replace(/^claude\.ai /, ''), false, [logName(c)])
  }

  // Plugins from marketplaces.
  const plugins = readJson(join(configDir, 'plugins', 'installed_plugins.json'))?.plugins ?? {}
  for (const id of objectKeys(plugins)) {
    if (enabled[id] === false) continue
    const installs = Array.isArray(plugins[id]) ? plugins[id] : []
    for (const i of installs) {
      if (typeof i?.installPath !== 'string' || !isDir(i.installPath)) continue
      addPlugin(reg, i.installPath, pluginName(i.installPath, id.split('@')[0]))
    }
  }

  // Plugins synced from claude.ai.
  const syncedRoot = join(configDir, 'plugins', 'synced')
  for (const org of list(syncedRoot)) {
    if (org.startsWith('.')) continue
    for (const p of list(join(syncedRoot, org))) {
      const root = join(syncedRoot, org, p)
      if (p.startsWith('.') || !isFile(join(root, '.claude-plugin', 'plugin.json'))) continue
      const name = pluginName(root, p)
      if (enabled[`${name}@synced`] === false) continue
      addPlugin(reg, root, name)
    }
  }
  return reg
}

// ---------- what was used ----------

type Event = { session: string; t: number; kind: Tool['kind']; id: string; typed: boolean }

function logFiles(dir: string): string[] {
  const out: string[] = []
  for (const n of list(dir)) {
    const p = join(dir, n)
    if (n.endsWith('.jsonl') && isFile(p)) out.push(p)
    else if (isDir(p)) out.push(...logFiles(p))
  }
  return out
}

const COMMAND = /<command-name>\/?([^<]*?)<\/command-name>/g

function texts(content: unknown): string[] {
  if (typeof content === 'string') return [content]
  if (!Array.isArray(content)) return []
  return content.flatMap((b) => (b?.type === 'text' && typeof b.text === 'string' ? [b.text] : []))
}

async function readLogs(files: string[], cutoff: number) {
  const events: Event[] = []
  const cwds = new Set<string>()
  const seenToolIds = new Set<string>()
  const seenUserLines = new Set<string>()

  for (const file of files) {
    const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity })
    try {
      for await (const line of lines) {
        const maybeTool = line.includes('"tool_use"')
        const maybeCommand = line.includes('<command-name>')
        if (!maybeTool && !maybeCommand) continue
        let o: any
        try { o = JSON.parse(line) } catch { continue }
        if (!o || typeof o !== 'object') continue
        if (typeof o.cwd === 'string') cwds.add(o.cwd)
        const t = Date.parse(o.timestamp)
        if (!Number.isFinite(t)) continue
        const session = typeof o.sessionId === 'string' ? o.sessionId : file
        const content = o.message?.content

        if (o.type === 'assistant' && Array.isArray(content)) {
          for (const b of content) {
            if (b?.type !== 'tool_use' || typeof b.name !== 'string') continue
            if (typeof b.id === 'string') {
              if (seenToolIds.has(b.id)) continue
              seenToolIds.add(b.id)
            }
            if (t < cutoff) continue
            if (b.name === 'Skill') {
              const s = b.input?.skill
              if (typeof s === 'string' && s) events.push({ session, t, kind: 'skill', id: s, typed: false })
            } else if (b.name.startsWith('mcp__')) {
              const server = b.name.slice(5).split('__')[0]
              if (server) events.push({ session, t, kind: 'mcp', id: server, typed: false })
            }
          }
        } else if (o.type === 'user' && maybeCommand) {
          if (typeof o.uuid === 'string') {
            if (seenUserLines.has(o.uuid)) continue
            seenUserLines.add(o.uuid)
          }
          if (t < cutoff) continue
          for (const text of texts(content)) {
            for (const m of text.matchAll(COMMAND)) {
              const id = m[1].trim()
              if (id) events.push({ session, t, kind: 'skill', id, typed: true })
            }
          }
        }
      }
    } catch {
      // Unreadable file: skip it.
    } finally {
      lines.close()
    }
  }
  return { events, cwds }
}

// ---------- putting it together ----------

export async function scanClaude(paths: ClaudePaths = claudePaths(), now = Date.now()): Promise<Scan> {
  const files = logFiles(join(paths.configDir, 'projects'))
  const { events, cwds } = await readLogs(files, now - WINDOW_DAYS * DAY_MS)
  const projectDirs = new Set([...cwds].filter(isDir))
  const reg = installed(paths, projectDirs)

  // A typed /command counts only when it names an installed skill (so /model, /clear are ignored),
  // and it absorbs the Skill call it triggered.
  type Resolved = Event & { entry?: Entry }
  const resolved: Resolved[] = events
    .map((e) => ({ ...e, entry: reg.find(e.kind, e.id) }))
    .filter((e) => !e.typed || e.entry)
    .sort((a, b) => a.t - b.t)
  const absorbed = new Set<Resolved>()
  for (const cmd of resolved) {
    if (!cmd.typed) continue
    const call = resolved.find(
      (e) => !e.typed && !absorbed.has(e) && e.entry === cmd.entry && e.session === cmd.session &&
        e.t >= cmd.t && e.t - cmd.t <= COMMAND_MATCH_MS,
    )
    if (call) absorbed.add(call)
  }

  const unknown = new Map<string, Entry>()
  for (const e of resolved) {
    if (absorbed.has(e)) continue
    let target = e.entry
    if (!target) {
      const key = `${e.kind}:${e.id}`
      target = unknown.get(key)
      if (!target) unknown.set(key, (target = newEntry(e.id, e.kind, false)))
    }
    target.uses++
    target.sessions.add(e.session)
  }

  const toTool = (e: Entry): Tool => {
    const tool: Tool = { name: e.name, kind: e.kind, uses: e.uses, sessions: e.sessions.size }
    if (e.kind === 'mcp' && e.always && (e.everySession || e.projects.size)) {
      tool.loads = { everySession: e.everySession, projects: [...e.projects].sort() }
    }
    return tool
  }
  const entries = [...reg.entries.values()]
  const uncounted: UncountedServer[] = entries
    .filter((e) => e.kind === 'mcp' && !e.always && e.uses === 0 && e.plugins.size > 0)
    .map((e) => ({ name: e.pluginLabel ?? e.name, plugins: [...e.plugins].sort() }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return {
    tools: entries.filter((e) => e.always || e.uses > 0).map(toTool),
    notInstalled: [...unknown.values()].map(toTool),
    uncounted,
    logFiles: files.length,
  }
}
