# skilldust

![A skilldust card that reads: I installed 46 tools. I use 9.](https://raw.githubusercontent.com/2ve2/skilldust/main/docs/receipt.png)

```sh
npx skilldust
```

You have installed skills and MCP servers in Claude Code. skilldust counts how many of them you actually used in the last 30 days and turns that into a card you can share.

It prints your numbers in the terminal, then opens a page on your own machine with three cards. Pick one, then copy it or download it as a PNG.

| Facts | Pixel |
| --- | --- |
| ![Facts card](https://raw.githubusercontent.com/2ve2/skilldust/main/docs/facts.png) | ![Pixel card](https://raw.githubusercontent.com/2ve2/skilldust/main/docs/pixel.png) |

Needs Node.js 20 or later. Stop it with Ctrl+C. `npx skilldust --help` lists the options.

## What it prints

Your numbers and top tools, then every tool untouched in the last 30 days, by kind:

```text
Untouched in 30 days: 68 skills, 1 MCP server

  Skills (68)
    android-widget-builder, anti-ai-writing:anti-ai-writing, ...

  MCP servers (1)
    blender  ~

  Not counted: plugin MCP servers never used (design, engineering, expo)
    asana, atlassian, datadog, ...
```

Next to each MCP server is where it loads: `every session` when it is in your global config, or the projects that list it (`~` is your home folder). MCP servers that came with a plugin and were never used are listed on their own line and left out of every number.

The tool names stay in the terminal. The Receipt and Facts cards show only the counts by kind, under the untouched number.

## What it reads

Only Claude Code's own files on your computer. It changes none of them.

- **Installed skills:** `~/.claude/skills`, skills synced from claude.ai, `.claude/skills` in your projects, and skills from installed plugins.
- **Installed MCP servers:** `~/.claude.json` and `.mcp.json` in your projects. claude.ai connectors and MCP servers that come with plugins count only once you have used them.
- **Use:** the session logs in `~/.claude/projects`. A skill is used when Claude calls it or when you type it as a `/command`. An MCP server is used when Claude calls one of its tools.

If `CLAUDE_CONFIG_DIR` is set, skilldust reads that folder instead of `~/.claude`.

From the logs it takes tool names, session ids, times and project folders. Your messages, code and tool inputs are never stored, printed or put on a card.

## Nothing leaves your machine

- skilldust makes no network requests. No account, no upload, no analytics.
- The card page is served on `127.0.0.1` only. Its Content-Security-Policy blocks all network access, so the page cannot send anything anywhere either.
- It never writes to your Claude Code folder. The only file you get is the PNG you choose to download.

## How the numbers work

- **Last 30 days:** Claude Code deletes session logs after 30 days by default, so older use is unknown. A tool with no use in that window is "untouched in 30 days", not "never used".
- **Installed:** distinct skills plus MCP servers. The same tool found in two places counts once.
- **Used:** installed tools with at least one use in the window.
- **Top tools:** ranked by how many sessions used them. One task can call an MCP server dozens of times but a skill once, so sessions compare them fairly.
- **Level:** the square root of those sessions added up, rounded down.
- **Title:** the kind of tool you used most, guessed from tool names, such as "Frontend mage".

Built-in skills and tools you have removed can show up in the logs. They are listed in the terminal and left off the card.

## License

The code is under the [MIT License](LICENSE). The bundled fonts (Bricolage Grotesque, Spline Sans Mono, Archivo, Familjen Grotesk and Jersey 15) are under the SIL Open Font License; their licence files are in [`fonts/`](fonts).
