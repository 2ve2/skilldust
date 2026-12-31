export type Tool = {
  name: string
  kind: 'skill' | 'mcp'
  uses: number // in the last 30 days
  sessions: number // distinct sessions that used it, last 30 days
  /** MCP servers from config only: loaded in every session (global config), or only in these projects. */
  loads?: { everySession: boolean; projects: string[] }
}

export type CardData = {
  name: string
  level: number
  title: string
  topTools: { name: string; sessions: number }[] // up to 3
  installed: number
  used: number
  /** installed - used, split by kind. */
  untouched: { skills: number; mcp: number }
}

/** An MCP server that came with a plugin and was never used. It is in no count. */
export type UncountedServer = { name: string; plugins: string[] }

/** What an agent reader returns. */
export type Scan = {
  /** Installed tools, with their use in the window. */
  tools: Tool[]
  /** Tools seen in the logs that are not installed (built-in or removed). Never shown on a card. */
  notInstalled: Tool[]
  /** Plugin MCP servers not used in the window: listed in the terminal, never counted. */
  uncounted: UncountedServer[]
  /** Number of log files read. Zero means there is no usable data. */
  logFiles: number
}
