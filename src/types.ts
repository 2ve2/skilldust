export type Tool = {
  name: string
  kind: 'skill' | 'mcp'
  uses: number // in the last 30 days
  sessions: number // distinct sessions that used it, last 30 days
}

export type CardData = {
  name: string
  level: number
  title: string
  topTools: { name: string; sessions: number }[] // up to 3
  installed: number
  used: number
}

/** What an agent reader returns. */
export type Scan = {
  /** Installed tools, with their use in the window. */
  tools: Tool[]
  /** Tools seen in the logs that are not installed (built-in or removed). Never shown on a card. */
  notInstalled: Tool[]
  /** Number of log files read. Zero means there is no usable data. */
  logFiles: number
}
