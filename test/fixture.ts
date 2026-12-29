// Builds small fake Claude Code config folders and logs for tests.
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import type { ClaudePaths } from '../src/agents/claude.ts'

export const NOW = Date.parse('2026-12-29T12:00:00Z')
export const daysAgo = (d: number) => new Date(NOW - d * 86_400_000).toISOString()

export type Fixture = ReturnType<typeof fixture>

export function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'skilldust-test-'))
  const config = join(root, 'config')
  mkdirSync(config)
  const paths: ClaudePaths = { configDir: config, claudeJson: join(config, '.claude.json') }

  const write = (path: string, content: string) => {
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
    return path
  }
  const json = (path: string, value: unknown) => write(path, JSON.stringify(value))

  /** `<dir>/<folder>/SKILL.md`, with an optional frontmatter name. */
  const skill = (dir: string, folder: string, name?: string) =>
    write(join(dir, folder, 'SKILL.md'), name ? `---\nname: ${name}\ndescription: test\n---\n# body\n` : '# no frontmatter\n')

  const symlink = (target: string, path: string) => {
    mkdirSync(dirname(path), { recursive: true })
    symlinkSync(target, path)
  }

  /** Writes a session log from lines (objects or raw strings). */
  const log = (rel: string, lines: (object | string)[]) =>
    write(join(config, 'projects', rel), lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n')

  return { root, config, paths, write, json, skill, symlink, log }
}

type Call = { id: string; name: string; input?: object }

export const skillCall = (id: string, skill: string): Call => ({ id, name: 'Skill', input: { skill } })
export const mcpCall = (id: string, server: string, tool = 'do'): Call => ({ id, name: `mcp__${server}__${tool}`, input: {} })
export const bashCall = (id: string): Call => ({ id, name: 'Bash', input: { command: 'secret' } })

export const assistant = (sessionId: string, timestamp: string, calls: Call[], cwd?: string) => ({
  type: 'assistant', sessionId, timestamp, cwd, uuid: `a-${calls.map((c) => c.id).join('-')}`,
  message: { role: 'assistant', content: calls.map((c) => ({ type: 'tool_use', ...c })) },
})

/** The shape Claude Code writes when a user types /name. */
export const typed = (sessionId: string, timestamp: string, name: string, uuid: string) => ({
  type: 'user', sessionId, timestamp, uuid,
  message: { role: 'user', content: `<command-message>${name}</command-message>\n<command-name>/${name}</command-name>` },
})

/** A request blob that copies earlier tool_use blocks. */
export const blob = (sessionId: string, calls: Call[]) => ({
  type: 'api-request-blob', sessionId, hash: 'x',
  message: { content: calls.map((c) => ({ type: 'tool_use', ...c })) },
})
