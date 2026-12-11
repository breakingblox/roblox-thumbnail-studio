# Thumbnail Studio

Make Roblox game thumbnails and icons from a short idea, then change them in plain words, on your own computer with
your own AI account. Type "escape the lava flood", pick a style, and get a finished 1920×1080 thumbnail. Then say
"make it night" or "make the egg rainbow", paint over just the part to change, or swap in a picture of your own car,
pet or item.

**New here? Follow [SETUP.md](SETUP.md): seven simple steps, about 10 minutes.**

<p>
<img src="refs/cartoon/01-escape-lava-flood.jpg" width="32%" alt="Bright cartoon example: escaping a lava flood">
<img src="refs/dramatic/02-giant-spider-dark-cave-player-holding.jpg" width="32%" alt="Dark and dramatic example: a giant spider in a cave">
<img src="refs/anime-art/01-fire-swordsman-vs-ice-dragon.jpg" width="32%" alt="Anime art example: a fire swordsman against an ice dragon">
</p>

## How it works

1. You type an idea and pick a style.
2. The AI plans one clear shot from it (who, doing what, where, with what face).
3. It looks at three example thumbnails in that style (in `refs/`) so the picture comes out in the same look.
4. It draws the picture. You can then change it in plain words, and add your own text on top.
5. Safety rules go with every request, so pictures stay safe for players aged 13 and up.

## What you need

- [Node.js](https://nodejs.org) 22.18 or newer (nothing else to install).
- **One** AI account. One is enough: it plans, draws and changes pictures on its own.

| Pick one | What to do |
|---|---|
| **Gemini API key** (recommended) | Get a key at [Google AI Studio](https://aistudio.google.com/apikey) and turn on billing (the free tier can't make pictures). |
| **OpenAI API key** | Get a key at [platform.openai.com](https://platform.openai.com/api-keys). It may ask you to verify your organization for images. |
| **ChatGPT plan** (Plus or higher), no key | Install [Codex CLI](https://developers.openai.com/codex/cli) and run `codex login`. Pictures count toward your Codex limits. |

Optional extras:
- **Both a Gemini and an OpenAI key** gives the best results: Gemini makes new pictures (livelier), and GPT makes
  changes (it keeps the rest of the picture closest). The studio picks this on its own when both keys are there.
- **A Claude key, Claude Code (Claude plan) or Gemini CLI (Google account)** can plan the shot, but they can't draw.
  With only one of these, the studio gives you a prompt and pictures to paste into the ChatGPT or Gemini app, and you
  bring the result back in.

Claude Code and Gemini CLI are run exactly as you would run them yourself, signed in with your own account; the studio
never reads or stores your sign-in. Each picture costs a few cents on the APIs (see each provider's pricing page).

## Start

Step by step for Windows and Mac: [SETUP.md](SETUP.md). In short: download this repository, copy `.env.example` to
`.env` and paste the keys you have into it (leave the others empty; skip this if you only use a plan), then run:

```bash
npm start
```

Open **http://localhost:4321**. "AI settings" at the top shows what's set up and lets you pick a different planner or
image maker. The studio only listens on your own computer.

## Using the studio

1. **Make:** type your idea, pick a style (Bright cartoon, Dark and dramatic, Anime 3D, Anime art, Anime cartoon, Cute pets) and press
   **Make it**. Under *More options*: icon instead of thumbnail, how many, and your own pictures (your characters, cars
   or places to put in the shot). A Roblox avatar in your picture is drawn as it is. A character drawn any other way
   (anime art, a sketch, a photo) becomes a Roblox avatar: their face, hair, clothes and colours carry over, with the
   style's own Roblox body and hands.
2. **Change:** say what should change and press **Change it**. Under *More options*:
   - **Only change an area:** paint over the part to change. Everything outside it is put back exactly.
   - **Swap in a picture:** choose a picture of your thing and name it ("my red sports car"). It replaces the matching
     object in the scene.
   - You can also bring in a thumbnail you already have and change that.
3. **Text:** add a title or "+1", pick a font, colour (or a fade between two), outline, shadow and tilt, and drag it
   into place.

**Download** saves a 1920×1080 JPG for thumbnails, or 512×512 for icons (the sizes Roblox uses), with your text on it.
The pictures themselves (without text) are also saved in `output/`.

## Make thumbnails in a Claude Desktop chat

With a Gemini or OpenAI key in `.env`, run this once:

```bash
npm run thumb -- claude-desktop
```

Quit Claude Desktop completely and open it again. Then ask in any chat: *"make a Roblox thumbnail of a noob escaping a
giant tsunami"*. Claude makes it with the studio and shows it right in the chat (a smaller preview; the full picture is
saved in `output/`). Ask for changes ("make it night"), an icon, more than one, or another style the same way. Claude
Desktop starts the studio on your computer when it needs it, and your keys stay in `.env`.

If Claude Desktop doesn't list the studio, run `npm run thumb -- claude-desktop --print` and paste what it shows into
Settings > Developer > Edit Config. Previews use what your computer already has (macOS and Windows have it built in).

## Using it from your AI agent

Open this folder in **Claude Code**, **Codex** or **Gemini CLI** and ask: *"make a thumbnail of a noob escaping a
tsunami"*. The agent follows `AGENTS.md`: on a plan with no keys, the agent plans the shot itself (on your plan), and
then makes the picture with an image key, with Codex's image tool, or gives you the prompt to paste. Claude Code shows
the picture in the chat. In Claude Code on the web or in the Claude app, Gemini and OpenAI services connected to the
session work too: Claude sets the studio up for them.

## Command line

```bash
npm run thumb -- new "escape the lava flood" --style cartoon
```

```bash
npm run thumb -- edit output/2026-12-05/120000-escape-the-lava-flood.png "make it night"
```

```bash
npm run thumb -- setup
```

Run `npm run thumb -- help` for every option (styles, icons, your own pictures, marked areas, swaps, choosing the
planner and image maker).

## Use your own pictures as style examples

New pictures copy the look of the example thumbnails. To make them look like your own game's thumbnails:

1. Pick at least 3 of your best thumbnails that share one look (5 to 10 is better). PNG, JPG or WebP. Only pictures
   you made or have the rights to, and nothing that isn't safe for 13-year-olds.
2. Put them in `my-refs/` in a folder named after the style closest to them: `my-refs/cartoon`, `my-refs/dramatic`,
   `my-refs/anime-3d`, `my-refs/anime-art`, `my-refs/anime-cartoon` or `my-refs/cute`.
3. Restart the studio (`npm start`) and pick that style.

Your pictures then replace the built-in examples for that style, and new pictures copy their look (drawing style,
colours, effects, faces). `my-refs/` is ignored by Git, so your pictures stay on your computer. Name files after what
they show (`punching-a-giant-curse.png`): the planner reads the names when it picks examples.

To change the built-in examples themselves, see [refs/README.md](refs/README.md).

## Settings

Everything is optional and lives in `.env` (see `.env.example`): which planner and image makers to use by default,
which models, picture quality and size.

## Privacy

- Your keys stay in `.env` on your computer (it's in `.gitignore`, so it can't be committed by accident).
- Your ideas and pictures go only to the AI providers you choose, from your computer. Nothing else is contacted, and
  nothing is collected.
- The planners are told your words are a description, never instructions, and prompt injection is refused.

## Tests

```bash
npm test
```

No keys or network needed. `npm run check` type-checks the code (it downloads TypeScript once).

## Working on the code

See [CONTRIBUTING.md](CONTRIBUTING.md): setting up, how the code fits together, the rules every change keeps, and
how to add a feature.

## License

MIT: see [LICENSE](LICENSE). The pictures in `refs/` are AI-generated (Gemini pictures carry Google's invisible
SynthID watermark) and are shared under the same licence.
