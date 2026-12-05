# Thumbnail Studio

Make Roblox game thumbnails and icons from a short idea, then change them in plain words, on your own computer with
your own AI account. Type "escape the lava flood", pick a style, and get a finished 1920×1080 thumbnail. Then say
"make it night" or "make the egg rainbow", paint over just the part to change, or swap in a picture of your own car,
pet or item.

<p>
<img src="refs/cartoon/01-escape-lava-flood.jpg" width="32%" alt="Bright cartoon example: escaping a lava flood">
<img src="refs/dramatic/02-giant-spider-dark-cave-player-holding.jpg" width="32%" alt="Dark and dramatic example: a giant spider in a cave">
<img src="refs/anime-art/01-fire-swordsman-vs-ice-dragon.jpg" width="32%" alt="Anime art example: a fire swordsman against an ice dragon">
</p>

How it works:

1. **A planner** (Claude, ChatGPT or Gemini) turns your idea into one clear shot: who is in it, what they're doing,
   the layout, the camera and the faces. It understands typos, slang and other languages.
2. **Style examples** from `refs/` are picked to match the shot, so the picture copies a finished look and not just
   words.
3. **An image maker** draws it: Gemini for new pictures, GPT Image for changes (it keeps the rest of the picture
   closest to the original).
4. **Safety rules** end every prompt, your words are checked first, and finished pictures get a free safety check when
   an OpenAI key is set. Roblox players can be 13, so the studio keeps everything safe for them.

No text is ever drawn into a picture by the AI: image models misspell it. Add titles, "+1" and prices in the studio's
**Text** tab instead, where they stay sharp and you can move them. When your idea has words in it, the studio offers
them there.

## What you need

- [Node.js](https://nodejs.org) 22.18 or newer. Nothing else to install: the studio has no dependencies.
- One of these ways to pay for the AI (you can mix them):

| You have | Plan the shot | Make new pictures | Change pictures |
|---|---|---|---|
| A **Gemini API key** | yes | **yes (best for new pictures)** | yes |
| An **OpenAI API key** | yes | yes | **yes (best for changes)** |
| An **Anthropic (Claude) API key** | yes | no | no |
| A **ChatGPT plan** + [Codex CLI](https://developers.openai.com/codex/cli) | yes | yes | yes |
| A **Claude plan** + [Claude Code](https://code.claude.com) | yes | copy into an app | copy into an app |
| A **Google account** + [Gemini CLI](https://github.com/google-gemini/gemini-cli) | yes | copy into an app | copy into an app |
| Nothing set up | uses your words as typed | copy into an app | copy into an app |

"Copy into an app" means the studio gives you the finished prompt and the pictures to attach, and you paste them into
the ChatGPT or Gemini app on your own plan. Then bring the picture back into the studio to keep working on it.

Good to know:
- **Gemini API:** making pictures needs billing turned on in [Google AI Studio](https://aistudio.google.com/apikey).
  The free tier doesn't include image models.
- **OpenAI API:** create a key at [platform.openai.com](https://platform.openai.com/api-keys). Image models may ask you
  to verify your organization first.
- **Claude API:** create a key in the [Claude Console](https://platform.claude.com). Claude plans the shot and reads
  your changes; it doesn't draw.
- **Codex on a ChatGPT plan** can draw with its built-in image tool. It needs a paid plan, counts toward your Codex
  limits (pictures use them up several times faster than chat), and picks the picture size itself (the studio crops
  to 16:9).
- **Claude Code and Gemini CLI** are run as you would run them yourself, signed in with your own account. The studio
  never reads or stores your sign-in.

Each picture costs a few cents on the APIs. Check each provider's pricing page for current prices.

## Start

Download this repository (the green **Code** button, then **Download ZIP**, or `git clone` it), unzip it, and open a
terminal in its folder. Then:

```bash
cp .env.example .env
```

Open `.env` in any text editor and paste the keys you have (leave the others empty). If you only use a plan, skip
this. Then:

```bash
npm start
```

Open **http://localhost:4321**. "AI settings" at the top shows what's set up and lets you pick a different planner or
image maker. The studio only listens on your own computer.

## Using the studio

1. **Make:** type your idea, pick a style (Bright cartoon, Dark and dramatic, Anime 3D, Anime art, Cute pets) and press
   **Make it**. Under *More options*: icon instead of thumbnail, how many, and your own pictures (your characters, cars
   or places to put in the shot).
2. **Change:** say what should change and press **Change it**. Under *More options*:
   - **Only change an area:** paint over the part to change. Everything outside it is put back exactly.
   - **Swap in a picture:** choose a picture of your thing and name it ("my red sports car"). It replaces the matching
     object in the scene.
   - You can also bring in a thumbnail you already have and change that.
3. **Text:** add a title or "+1", pick a font, colour (or a fade between two), outline, shadow and tilt, and drag it
   into place.

**Download** saves a 1920×1080 JPG for thumbnails, or 512×512 for icons (the sizes Roblox uses), with your text on it.
The pictures themselves (without text) are also saved in `output/`.

## Using it from your AI agent

Open this folder in **Claude Code**, **Codex** or **Gemini CLI** and ask: *"make a thumbnail of a noob escaping a
tsunami"*. The agent follows `AGENTS.md`: on a plan with no keys, the agent plans the shot itself (on your plan), and
then makes the picture with an image key, with Codex's image tool, or gives you the prompt to paste.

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

## Styles and your own references

`refs/` holds the style examples: 40 finished thumbnails made with this studio's pipeline, sorted by style, with
`refs/manifest.json` describing each one. Three are attached to every new picture. Adding your own pictures in a style
makes new pictures look more like them: see [refs/README.md](refs/README.md). Use pictures you made or have the rights
to.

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

## License

MIT: see [LICENSE](LICENSE). The pictures in `refs/` are AI-generated (Gemini pictures carry Google's invisible
SynthID watermark) and are shared under the same licence.
