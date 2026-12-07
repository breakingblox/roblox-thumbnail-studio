# Style examples

Finished thumbnails, sorted by style. For every new picture, three from the chosen style are attached to the image
call so the model copies the look (rendering, light, outlines, colour), never the content. `manifest.json` lists
them.

| Folder | Style |
|---|---|
| `cartoon` | Bright cartoon: the bacon-hair hero with a smug grin next to one big thing, cyan sky, green baseplate, bold outlines |
| `dramatic` | Dark and dramatic: night-time horror and survival, firelight, cartoon monsters |
| `anime-3d` | Anime 3D: Roblox renders with auras, speed lines and power-ups |
| `anime-cartoon` | Anime cartoon: drawn anime look, the bacon-hair hero with glowing powers and a giant monster behind, sunny baseplate |
| `anime-art` | Anime art: painted key art with fire, lightning and smoke |
| `cute` | Cute pets: soft, glossy pets in a pastel world |

The 50 pictures here were made with this studio's own pipeline (planner, style examples, Gemini).

## Adding your own

1. Pick at least 3 of your best thumbnails that share one look. Only pictures you made or have the rights to, and
   nothing that isn't safe for 13-year-olds (the model copies what it sees).
2. Drop them into the style's folder (for example `refs/cartoon/`).
3. Restart the studio. They're used from then on.

Delete the pictures that came in a folder to use only yours. Name files after what they show
(`running-from-a-wave.jpg`): the planner reads the name when it picks examples.

### Optional: describe them in manifest.json

For more control, add an entry for a picture in `manifest.json` (or run
`node src/cli.ts add-ref my-thumbnail.png --style cartoon --layout chase --idea "running from a giant wave"`):

```json
{ "file": "cartoon/17-my-thumbnail.jpg", "style": "cartoon", "layout": "chase", "flags": ["house"], "idea": "running from a giant wave" }
```

- `layout`: `hero-left`, `center-object`, `versus`, `chase`, `reaction`, `pov`, `icon-face` or `icon-object`. The
  planner prefers examples whose layout matches the shot.
- `idea`: a few words on what it shows. The planner reads it when it picks examples.
- `flags` (optional):
  - `house`: the look every new picture in that style should have. When a style has three or more, examples come
    only from these. Every Bright cartoon example here is `house`.
  - `indoors`: the scene is inside a room, so it is picked for indoor shots.
  - `trees`: trees are part of the picture; it is offered only when the idea is about trees, wood or chopping
    (otherwise trees leak into every picture). Add a topic to `TOPICS` in `src/refs.ts` for any other subject that
    leaks.
  - `text`: big words or numbers in the picture.
  - `logo` or `licensed-character`: a game logo or a known character is in it. These are used only when a style has
    too few clean examples, and the prompt says to ignore the logo or character.
- `group` (optional): near-duplicates share a group name, and only one of a group is used at a time.
