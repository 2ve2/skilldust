import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { claudePaths, scanClaude } from '../src/agents/claude.ts'
import type { Scan } from '../src/types.ts'
import { assistant, bashCall, blob, daysAgo, fixture, mcpCall, NOW, skillCall, typed } from './fixture.ts'

const find = (s: Scan, name: string) => s.tools.find((t) => t.name === name)
const names = (s: Scan) => s.tools.map((t) => `${t.kind}:${t.name}`).sort()

describe('config paths', () => {
  test('default: ~/.claude and ~/.claude.json', () => {
    expect(claudePaths({}, '/h')).toEqual({ configDir: '/h/.claude', claudeJson: '/h/.claude.json' })
  })
  test('CLAUDE_CONFIG_DIR: .claude.json lives inside it', () => {
    expect(claudePaths({ CLAUDE_CONFIG_DIR: '/c' }, '/h')).toEqual({ configDir: '/c', claudeJson: '/c/.claude.json' })
  })
})

describe('empty or missing data', () => {
  test('empty config folder', async () => {
    const f = fixture()
    const s = await scanClaude(f.paths, NOW)
    expect(s).toEqual({ tools: [], notInstalled: [], uncounted: [], logFiles: 0 })
  })
  test('missing config folder', async () => {
    const f = fixture()
    const s = await scanClaude({ configDir: join(f.root, 'nope'), claudeJson: join(f.root, 'nope.json') }, NOW)
    expect(s.logFiles).toBe(0)
  })
})

describe('usage counting', () => {
  test('counts uses and distinct sessions, including subagent logs', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'pr')
    f.json(f.paths.claudeJson, { mcpServers: { 'chrome-devtools': { type: 'stdio' } } })
    f.log('-p/s1.jsonl', [
      assistant('s1', daysAgo(1), [skillCall('t1', 'pr'), mcpCall('t2', 'chrome-devtools'), bashCall('t3')]),
      assistant('s1', daysAgo(1), [mcpCall('t4', 'chrome-devtools')]),
    ])
    f.log('-p/s1/subagents/agent-a.jsonl', [assistant('s1', daysAgo(1), [skillCall('t5', 'pr')])])
    f.log('-p/s2.jsonl', [assistant('s2', daysAgo(2), [skillCall('t6', 'pr')])])
    const s = await scanClaude(f.paths, NOW)
    expect(s.logFiles).toBe(3)
    expect(find(s, 'pr')).toEqual({ name: 'pr', kind: 'skill', uses: 3, sessions: 2 })
    expect(find(s, 'chrome-devtools')).toEqual({ name: 'chrome-devtools', kind: 'mcp', uses: 2, sessions: 1, loads: { everySession: true, projects: [] } })
    expect(s.notInstalled).toEqual([])
  })

  test('each tool_use id counts once: request blobs and resumed sessions', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'pr')
    const call = skillCall('same-id', 'pr')
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [call]), blob('s1', [call])])
    f.log('-p/s1-resumed.jsonl', [assistant('s1', daysAgo(1), [call])])
    expect(find(await scanClaude(f.paths, NOW), 'pr')?.uses).toBe(1)
  })

  test('broken and odd lines are skipped', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'pr')
    f.log('-p/s1.jsonl', [
      '{"type":"assistant","message":{"content":[{"type":"tool_use"',
      'not json "tool_use"',
      '"tool_use"',
      'null',
      { type: 'assistant', sessionId: 's1', message: { content: [{ type: 'tool_use', id: 'x', name: 'Skill', input: { skill: 'pr' } }] } },
      { type: 'assistant', sessionId: 's1', timestamp: daysAgo(1), message: { content: 'tool_use' } },
      assistant('s1', daysAgo(1), [skillCall('ok', 'pr')]),
    ])
    expect(find(await scanClaude(f.paths, NOW), 'pr')?.uses).toBe(1)
  })

  test('use older than 30 days is not counted, but the tool stays installed', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'pr')
    f.skill(join(f.config, 'skills'), 'tdd')
    f.log('-p/s1.jsonl', [
      assistant('s1', daysAgo(40), [skillCall('old', 'pr'), skillCall('old2', 'tdd')]),
      assistant('s1', daysAgo(29), [skillCall('new', 'pr')]),
    ])
    const s = await scanClaude(f.paths, NOW)
    expect(find(s, 'pr')?.uses).toBe(1)
    expect(find(s, 'tdd')).toEqual({ name: 'tdd', kind: 'skill', uses: 0, sessions: 0 })
  })

  test('tools seen in logs but not installed are listed apart', async () => {
    const f = fixture()
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [skillCall('a', 'dataviz'), mcpCall('b', 'claude-vscode')])])
    const s = await scanClaude(f.paths, NOW)
    expect(s.tools).toEqual([])
    expect(s.notInstalled.map((t) => `${t.kind}:${t.name}`).sort()).toEqual(['mcp:claude-vscode', 'skill:dataviz'])
  })
})

describe('typed /commands', () => {
  test('counts installed skills only and ignores built-in commands', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'grilling')
    f.log('-p/s1.jsonl', [
      typed('s1', daysAgo(1), 'grilling', 'u1'),
      typed('s1', daysAgo(1), 'model', 'u2'),
      typed('s1', daysAgo(1), 'grilling', 'u1'), // same line repeated by a resume
    ])
    const s = await scanClaude(f.paths, NOW)
    expect(find(s, 'grilling')?.uses).toBe(1)
    expect(s.notInstalled).toEqual([])
  })

  test('a Skill call right after the command is the same run', async () => {
    const f = fixture()
    f.skill(join(f.config, 'skills'), 'pr')
    const t0 = Date.parse(daysAgo(1))
    const at = (s: number) => new Date(t0 + s * 1000).toISOString()
    f.log('-p/s1.jsonl', [
      typed('s1', at(0), 'pr', 'u1'),
      assistant('s1', at(5), [skillCall('c1', 'pr')]), // same run
      assistant('s1', at(600), [skillCall('c2', 'pr')]), // later, separate run
    ])
    f.log('-p/s2.jsonl', [assistant('s2', at(5), [skillCall('c3', 'pr')])]) // other session
    const s = await scanClaude(f.paths, NOW)
    expect(find(s, 'pr')).toEqual({ name: 'pr', kind: 'skill', uses: 3, sessions: 2 })
  })
})

describe('installed skills', () => {
  test('symlinked folders, frontmatter names, and the synced folder', async () => {
    const f = fixture()
    const elsewhere = join(f.root, 'agents-skills')
    f.skill(elsewhere, 'linked', 'linked')
    f.symlink(join(elsewhere, 'linked'), join(f.config, 'skills', 'linked'))
    f.skill(join(f.config, 'skills'), 'folder-name', 'real-name')
    f.symlink(join(f.root, 'missing'), join(f.config, 'skills', 'broken-link'))
    f.skill(join(f.config, 'skills', 'synced', 'org_user'), 'pdf', 'pdf')
    f.write(join(f.config, 'skills', 'synced', 'org_user', 'manifest.json'), '{}')
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [skillCall('a', 'linked'), skillCall('b', 'anthropic-skills:pdf')])])
    const s = await scanClaude(f.paths, NOW)
    expect(names(s)).toEqual(['skill:linked', 'skill:pdf', 'skill:real-name'])
    expect(find(s, 'linked')?.uses).toBe(1)
    expect(find(s, 'pdf')?.uses).toBe(1)
  })

  test('plugin skills, root skills, disabled and synced plugins', async () => {
    const f = fixture()
    const expo = join(f.root, 'cache', 'expo', '1.0.0')
    f.json(join(expo, '.claude-plugin', 'plugin.json'), { name: 'expo' })
    f.skill(join(expo, 'skills'), 'expo-ui', 'expo-ui')
    const off = join(f.root, 'cache', 'off', '1.0.0')
    f.skill(join(off, 'skills'), 'hidden', 'hidden')
    f.json(join(f.config, 'plugins', 'installed_plugins.json'), {
      version: 2,
      plugins: {
        'expo@market': [{ scope: 'user', installPath: expo }],
        'off@market': [{ scope: 'user', installPath: off }],
        'gone@market': [{ scope: 'user', installPath: join(f.root, 'gone') }],
      },
    })
    f.json(join(f.config, 'settings.json'), { enabledPlugins: { 'expo@market': true, 'off@market': false, 'quiet@synced': false } })
    const synced = join(f.config, 'plugins', 'synced', 'org_user')
    f.json(join(synced, 'manifest.json'), { plugins: [] })
    f.json(join(synced, 'uuid-1~g2', '.claude-plugin', 'plugin.json'), { name: 'design' })
    f.skill(join(synced, 'uuid-1~g2', 'skills'), 'critique', 'design-critique')
    f.json(join(synced, 'uuid-2', '.claude-plugin', 'plugin.json'), { name: 'launch-skill' })
    f.skill(synced, 'uuid-2', 'launch')
    f.json(join(synced, 'uuid-3', '.claude-plugin', 'plugin.json'), { name: 'quiet' })
    f.skill(join(synced, 'uuid-3', 'skills'), 'muted', 'muted')
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [skillCall('a', 'expo:expo-ui'), skillCall('b', 'design:design-critique')])])
    const s = await scanClaude(f.paths, NOW)
    expect(names(s)).toEqual(['skill:design:design-critique', 'skill:expo:expo-ui', 'skill:launch-skill:launch'])
    expect(find(s, 'expo:expo-ui')?.uses).toBe(1)
    expect(find(s, 'design:design-critique')?.uses).toBe(1)
  })

  test('project skills from log cwd and .claude.json projects, counted once', async () => {
    const f = fixture()
    const a = join(f.root, 'proj-a')
    const b = join(f.root, 'proj-b')
    f.skill(join(a, '.claude', 'skills'), 'local', 'local')
    f.skill(join(b, '.claude', 'skills'), 'shared', 'shared')
    f.skill(join(f.config, 'skills'), 'shared', 'shared')
    f.json(f.paths.claudeJson, { projects: { [b]: {}, [join(f.root, 'deleted')]: {} } })
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [skillCall('a', 'local')], a)])
    const s = await scanClaude(f.paths, NOW)
    expect(names(s)).toEqual(['skill:local', 'skill:shared'])
    expect(find(s, 'local')?.uses).toBe(1)
  })
})

describe('installed MCP servers', () => {
  test('config servers always count; connectors and plugin servers only when used', async () => {
    const f = fixture()
    const proj = join(f.root, 'proj')
    f.json(join(proj, '.mcp.json'), { mcpServers: { blender: {} } })
    f.json(f.paths.claudeJson, {
      mcpServers: { 'chrome-devtools': {} },
      projects: { [proj]: { mcpServers: { kaggle: {} } } },
      claudeAiMcpEverConnected: ['claude.ai Google Drive', 'claude.ai Slack', 'claude.ai Gmail'],
    })
    const eng = join(f.root, 'cache', 'engineering')
    f.json(join(eng, '.claude-plugin', 'plugin.json'), { name: 'engineering' })
    f.json(join(eng, '.mcp.json'), { mcpServers: { slack: {}, 'google calendar': {}, datadog: {}, linear: {} } })
    f.json(join(f.config, 'plugins', 'installed_plugins.json'), { plugins: { 'engineering@m': [{ installPath: eng }] } })
    f.log('-p/s1.jsonl', [
      assistant('s1', daysAgo(1), [
        mcpCall('a', 'claude_ai_Google_Drive'),
        mcpCall('b', 'claude_ai_Slack'),
        mcpCall('c', 'plugin_engineering_slack'),
        mcpCall('d', 'plugin_engineering_google_calendar'),
      ]),
    ], )
    const s = await scanClaude(f.paths, NOW)
    expect(names(s)).toEqual([
      'mcp:Google Drive', 'mcp:Slack', 'mcp:blender', 'mcp:chrome-devtools', 'mcp:google calendar', 'mcp:kaggle',
    ])
    expect(find(s, 'Slack')).toEqual({ name: 'Slack', kind: 'mcp', uses: 2, sessions: 1 })
    expect(find(s, 'blender')?.uses).toBe(0)
  })
})

describe('where MCP servers come from', () => {
  test('global config loads in every session; project servers name their project', async () => {
    const f = fixture()
    const proj = join(f.root, 'diabetic')
    const other = join(f.root, 'site')
    f.json(join(other, '.mcp.json'), { mcpServers: { pg: {} } })
    f.json(f.paths.claudeJson, {
      mcpServers: { 'chrome-devtools': {}, shared: {} },
      projects: { [proj]: { mcpServers: { kaggle: {}, shared: {} } }, [other]: {} },
    })
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [bashCall('x')])])
    const s = await scanClaude(f.paths, NOW)
    const loads = Object.fromEntries(s.tools.map((t) => [t.name, t.loads]))
    expect(loads).toEqual({
      'chrome-devtools': { everySession: true, projects: [] },
      shared: { everySession: true, projects: ['diabetic'] },
      kaggle: { everySession: false, projects: ['diabetic'] },
      pg: { everySession: false, projects: ['site'] },
    })
  })

  test('unused plugin servers are listed apart and counted nowhere', async () => {
    const f = fixture()
    const eng = join(f.root, 'cache', 'engineering')
    f.json(join(eng, '.claude-plugin', 'plugin.json'), { name: 'engineering' })
    f.json(join(eng, '.mcp.json'), { mcpServers: { slack: {}, linear: {}, datadog: {}, kaggle: {} } })
    const des = join(f.root, 'cache', 'design')
    f.json(join(des, '.claude-plugin', 'plugin.json'), { name: 'design' })
    f.json(join(des, '.mcp.json'), { mcpServers: { slack: {}, figma: {} } })
    f.json(join(f.config, 'plugins', 'installed_plugins.json'), {
      plugins: { 'engineering@m': [{ installPath: eng }], 'design@m': [{ installPath: des }] },
    })
    f.json(f.paths.claudeJson, {
      mcpServers: { kaggle: {} }, // also declared by a plugin: a config server, counted
      claudeAiMcpEverConnected: ['claude.ai Figma', 'claude.ai Gmail'], // connectors, unused
    })
    f.log('-p/s1.jsonl', [assistant('s1', daysAgo(1), [mcpCall('a', 'plugin_engineering_linear')])])
    const s = await scanClaude(f.paths, NOW)
    expect(names(s)).toEqual(['mcp:kaggle', 'mcp:linear'])
    expect(s.uncounted).toEqual([
      { name: 'datadog', plugins: ['engineering'] },
      { name: 'figma', plugins: ['design'] },
      { name: 'slack', plugins: ['design', 'engineering'] },
    ])
    expect(s.tools.find((t) => t.name === 'linear')?.loads).toBeUndefined()
  })
})
