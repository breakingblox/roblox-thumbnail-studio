# Working on Thumbnail Studio

How to set up, how the code fits together, the rules that don't bend, and how to add a feature.

## Set up

1. Install [Node.js](https://nodejs.org) 22.18 or newer. There is nothing else to install: the studio has no
   dependencies.
2. Get the code: `git clone https://github.com/breakingblox/roblox-thumbnail-studio`, then open a terminal in it.
3. `cp .env.example .env` and put **your own** keys in it (a Gemini key is enough). Never commit `.env`, and never
   paste a key into a chat, an issue or a commit.
4. Check everything works:

   ```bash
   npm test
   ```

   ```bash
   npm run check
   ```

   ```bash
   npm start
   ```

   `npm test` needs no keys or network. `npm run check` type-checks (it downloads TypeScript into `.typecheck/` once).
   `npm start` opens the web studio at http://localhost:4321.
5. Before your first commit, keep your email out of the public history: on GitHub, Settings > Emails, turn on **Keep
   my email addresses private** and **Block command line pushes that expose my email**, then set the no-reply address
   that page shows: `git config user.email "<your no-reply address>"`.

## How it fits together

A new picture goes: idea, then the input screen, then the planner, then the image prompt with three style examples,
then the image maker, then `output/`.

| File | What it does |
|---|---|
| `src/studio.ts` | The core every entry point uses: `create()` (new picture), `edit()` (change one), `setup()` (what's ready), saving to `output/` |
| `src/safety.ts` | The input screen and the content rules at the end of every prompt (safe for players aged 13+) |
| `src/planner.ts` | The planner's instructions, its JSON schema and the fixes applied to its plan |
| `src/styles.ts` | The six styles, layouts, faces, hands and the long prompt for OpenAI's image model |
| `src/short-prompt.ts` | The short prompt for Gemini and for the copy-into-the-app hand-off |
| `src/edit-prompt.ts` | Prompts for changing a picture, a marked area, or swapping in your own thing |
| `src/refs.ts`, `refs/` | The style examples and how they're picked (see `refs/README.md`) |
| `src/providers.ts` | Calls to Gemini, OpenAI and Claude with the user's keys |
| `src/cli-brains.ts` | Planning through Claude Code, Codex or Gemini CLI on the user's own plan |
| `src/text.ts` | Keeps on-picture words (titles, "+1") out of the image prompt |
| `src/finish.ts` | The house colour finish the web studio applies to Gemini pictures |
| `src/proxy.ts` | Uses `HTTPS_PROXY` when one is set (work networks, Claude cloud sessions) |
| `src/preview.ts` | A smaller copy of a picture for chat apps |

The ways in, each a thin layer over `studio.ts`:

| Entry point | File |
|---|---|
| Command line (`npm run thumb -- ...`) | `src/cli.ts` |
| Web studio (`npm start`) | `src/server.ts` (routes under `/api/`) and `public/` (`index.html`, `app.js`, `app.css`) |
| Text tab: text, stickers, pictures | `public/editor.js` (the panel, dragging, undo) and `public/layers.js` (drawing, fonts, gradients, the sticker list); pictures in `public/stickers/`, fonts with their licences in `public/fonts/` |
| Claude Desktop chat | `src/mcp.ts` (a connector; `npm run thumb -- claude-desktop` installs it) |
| AI agents (Claude Code, Codex, Gemini CLI) | `AGENTS.md`, which `CLAUDE.md` and `GEMINI.md` point to |

## Rules that don't bend

- **Safe for players aged 13 and up.** Never remove, weaken or work around the content rules (`src/safety.ts`, the
  rules at the end of every prompt) or the input screen. If something is refused, offer a safe version instead.
- **No text in pictures.** Image models misspell words, so titles and prices are added on top afterwards.
- **No dependencies.** Use only what comes with Node.
- **Types only.** Node runs the TypeScript files directly by stripping the types, so use only syntax that can be
  erased: no `enum`, no `namespace`, and no constructor parameter properties (`constructor(readonly x: number)`).
  `npm run check` catches these.
- **Keys stay in `.env`.** Never commit `.env`, `output/` or `my-refs/` (git ignores them already).
- **The connector's output is the protocol.** In `src/mcp.ts`, never write to stdout: `console.log` already goes to
  stderr there.
- **Tests run with no keys and no network.**

## Adding a feature

1. Put the logic in `src/studio.ts`, or in a new file under `src/` if it is its own job.
2. Make it reachable where people need it:
   - Command line: a command or option in `src/cli.ts` (add it to `HELP` too).
   - Web studio: a route in `src/server.ts` and the button or field in `public/`.
   - Claude Desktop chat: a tool in the `TOOLS` list in `src/mcp.ts`, with its handler in `callTool`.
   - AI agents: a line in `AGENTS.md` if they should use it.
3. Add tests in `tests/` (`node:test`, no keys or network).
4. Tell users how to use it in `README.md`.
5. If you changed a prompt, also make a few real pictures and look at them: tests can't judge a picture. Check faces,
   hands, lighting and that no words were drawn in. Each picture costs a few cents on your key.

## Sharing your work

1. Start a branch from the latest `main`:

   ```bash
   git switch main
   ```

   ```bash
   git pull
   ```

   ```bash
   git switch -c my-feature
   ```

2. Commit as you go. Before you push, run `npm test` and `npm run check`.
3. Push the branch with `git push -u origin my-feature`, open a pull request into `main` on GitHub, and let the other
   person look at it before it's merged.

## Using an AI agent to code

Claude Code, Codex and Gemini CLI read `AGENTS.md` (through `CLAUDE.md` and `GEMINI.md`). It explains how to make
thumbnails and points them to this file when they change the code.
