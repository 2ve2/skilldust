// Command-line options. Decided before anything is read, so --help and --version touch no files.

export type Command = { kind: 'run' } | { kind: 'help' } | { kind: 'version' } | { kind: 'error'; message: string }

export function parseArgs(argv: string[]): Command {
  if (argv.length === 0) return { kind: 'run' }
  const [first] = argv
  if (argv.length === 1 && (first === '--help' || first === '-h')) return { kind: 'help' }
  if (argv.length === 1 && (first === '--version' || first === '-v')) return { kind: 'version' }
  const known = ['--help', '-h', '--version', '-v']
  const unknown = argv.find((a) => !known.includes(a))
  return { kind: 'error', message: unknown ? `unknown option: ${unknown}` : 'use one option at a time' }
}

export const helpText = (version: string) => `skilldust ${version}
See which Claude Code skills and MCP servers you really use, and share it as a card.

Usage
  npx skilldust            print your numbers, then open a page with your cards
  npx skilldust --help     show this help (-h)
  npx skilldust --version  show the version (-v)

It reads your Claude Code config and the session logs of the last 30 days,
from ~/.claude, or from CLAUDE_CONFIG_DIR when that is set.

Nothing leaves your machine: no network requests, and nothing is written to
your Claude Code folder. The card page runs on 127.0.0.1; press Ctrl+C to stop it.
`
