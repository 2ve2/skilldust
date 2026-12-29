# skilldust

`npx skilldust` reads Claude Code's config and session logs, counts which installed skills and MCP servers were used in the last 30 days, and serves a local page that draws share cards (Receipt, Facts, Pixel) as SVG and exports PNG.

## Layout

- `src/agents/claude.ts`: everything that knows Claude Code's files. A future Codex or Cursor reader gets its own file returning the same `Scan` (`src/types.ts`).
- `src/stats.ts`: tools → `CardData` (ranking, level, title).
- `src/cards/`: one file per card, shared drawing in `svg.ts`, the list in `index.ts`. Cards are pure functions of `CardData` plus a text `measure`, so tests pass a fake measure.
- `src/page/main.ts`: browser bundle; draws each card once, the preview and the PNG come from that same SVG.
- `src/server.ts`: the local page and its server.
- `designs/`: the reference cards. `fonts/`: bundled WOFF2 + OFL, rebuilt by `scripts/fonts.sh`.

## Commands

Run everything inside `nix develop` (direnv loads it). `bun run dev` builds first because the page script is a separate bundle; `bun src/cli.ts` alone fails at the preview step.

## Rules

- **Private logs.** Session logs hold private code and secrets. When inspecting them, print only key names, tool names and counts.
- **Read-only, offline.** The tool never writes under the Claude config folder and makes no network requests. The page keeps its nonce CSP with `connect-src 'none'` and the server refuses any other `Host`.
- **Plain Node 20+, zero runtime dependencies.** Bun is for development only; the published `dist/` must run on `node`.
- **Escape every name** that reaches SVG or HTML (`escapeXml`, `scriptJson`), and shorten it with `fit` so it never overflows.
- **Pixel-match the designs.** Compare a card with its `designs/*.html` rendered in Chrome, not only with the PNG. Text uses `baseline()` (Chrome's line math, calibrated to 0px), and CSS boxes go through `rect()`, which snaps to whole pixels.
- **Fonts** come only from `scripts/fonts.sh` at its pinned google/fonts commit. Axes are pinned to what Google Fonts serves by default (`opsz=14`, `wdth=100`).
- **Git:** branch per change, small conventional commits (a hook enforces the format), a PR with the `pr` skill's template, merge after the owner approves. Publishing to npm is done by the owner by hand.
