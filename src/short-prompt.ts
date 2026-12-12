// The short image prompt: for Gemini's image model, and the prompt the studio gives you to paste into the ChatGPT or
// Gemini app on your own plan. Side by side on the same ideas, Gemini made fuller, livelier pictures from this short
// prompt than from the long rule-by-rule one (src/styles.ts imagePrompt), which made it lose the hero's face and
// shrink him. So: the idea, the planned scene in a few lines, what each attached picture is, the house rules, a few
// guard lines, and the content rules.
import { IMAGE_SAFETY_RULES } from "./safety.ts";
import { FACES, FACE_DECAL_RULE, FINGER_CLOSE, FINGER_FIST, FINGER_HAND, FIST, SAME_HANDS, WHOLE_ARMS, WHOLE_HAND, GROUND_RULE, INSIDE_RULE, INSIDE_VEHICLE, LAYOUTS, NAMED_THINGS, NO_LOGOS, RIDE_RULE, RIDING, SKIN_RULE, STRUCTURE_RULE, STYLE_FIXED_RULE, playerPictureLines, type Kind, type ShotBrief, type StylePack } from "./styles.ts";
import { noOverlay } from "./text.ts";

const sentence = (s: string) => noOverlay(s).replace(/[.\s]+$/, "");

/** Longer than this, an idea goes to the image model as the planner's one-line read of it. */
export const LONG_IDEA = 240;

/** The player's idea for the image model, without on-picture text: the planner's plain restatement when there is one. */
export function ideaFor(request: string, brief: ShotBrief | null): string {
  const overlay = brief?.overlay?.trim();
  const strip = (t: string) => noOverlay(overlay ? t.split(new RegExp(overlay.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi")).join(" ") : t);
  const planned = brief?.idea?.trim() ? strip(brief.idea.trim()) : "";
  if (planned) return planned;
  const idea = strip(request) || request.trim();
  // A long idea is often the player's own brief with its own art direction, which would beat the house style.
  if (brief && idea.length > LONG_IDEA && brief.read?.trim()) return noOverlay(brief.read.trim()) || idea;
  return idea;
}

/** The scene as the planner planned it, in a few plain lines. */
export function sceneLines(pack: StylePack, brief: ShotBrief | null, request = ""): string[] {
  if (!brief) return [];
  // Green on green: a creature made green on a green baseplate blends into the ground.
  const greenGround = /\bgreen\b[^.,;]*\b(baseplate|plate|ground|grass|field|hill|meadow)\b|\bgrass\b/i.test(brief.setting);
  const clash = greenGround && /\bgreen\b/i.test(`${brief.subject} ${brief.action}`) && !/\bgreen\b/i.test(request);
  const noGreen = (t: string) => (clash ? t.replace(/\b(?:bright |dark |light |lime |big |huge |giant )?green\b[ -]?/gi, (m) => m.replace(/green[ -]?/i, "")) : t);
  // The house style has one daytime sky: a "blue sky" comes out pale and grey unless it is called the cyan sky.
  const day = !/night|moon|star|sunset|sunrise|dusk|dawn|storm|space/i.test(`${brief.setting} ${request}`);
  const houseSky = (t: string) => (pack.staging && day ? t.replace(/\b(?:an? |the )?(?:(?:bright|clear|light|pale|deep|sunny|plain|cloudless|open|big|vivid)[ ,]+)*blue sk(?:y|ies)\b/gi, "the clear cyan sky") : t);
  const lines = [`Scene: ${sentence(noGreen(brief.subject))}, ${sentence(noGreen(brief.action))}. Setting: ${sentence(houseSky(brief.setting))}.${brief.extras ? ` Also: ${sentence(brief.extras)}.` : ""}${brief.read ? ` It must read at a glance as: ${sentence(brief.read)}.` : ""}`];
  if (clash) lines.push("The focal creature or thing is not green in this picture (the ground is green): give it a colour that stands out from the ground and the sky, such as orange, red or purple, with a second colour on its belly or back.");
  if (brief.must_show?.length) lines.push(`Must show: ${brief.must_show.map(sentence).join("; ")}.`);
  const faced = pack.decalFaces ? (brief.cast || []).filter((c) => !c.ref && c.face !== "none") : [];
  const faces = faced.flatMap((c) => { const f = FACES.find((x) => x.id === c.face); return f ? [`${sentence(c.who)}: ${f.look}`] : []; });
  if (faces.length) lines.push(`Faces (flat Roblox face decals, exactly these and no other expression): ${faces.join("; ")}.`);
  return lines;
}

// ---- The house style (Bright cartoon), rule by rule: each is something the target pictures do every time. ----

export const HOUSE_LOOK = "LOOK: a clean Roblox GFX render, as in the style pictures: smooth plastic characters and props in bright, even daylight with soft 3D shading, and the shading alone shows where one part meets another. The story's subjects (the main character, a second character, the focal creature or prop) are always sharp, fully lit and in full colour, even when one of them stands behind another; only the scenery behind them is slightly out of focus and lower in contrast. Under each subject standing on the ground lies a small, faint, soft shadow right beneath it; no long or dark cast shadows.";
export const LIGHT_RULE = "LIGHT: bright and flat, as if lit from the camera. Every character is bright and vibrant, as in the style pictures: fully lit in full colour, never greyed or dulled by shadow. Every face is fully and evenly lit: white skin is almost pure white right across the face, with at most a faint soft shade along one edge; never a shadow across a face, under the hair or a hat brim, or down one side of the head, and never a colour cast from the scene on skin (no blue, green or orange tint). Danger or bad weather never darkens anyone: with a tornado, a storm, a giant wave, a monster or its shadow right behind them, the characters are lit exactly as in every other picture, faces bright white and hair and clothes in their full, true colours. The whole picture is bright with strong, clean colours, but never glowing: no bloom, haze, lens glare or light rays, no glow round the characters or the screens, and white surfaces keep their soft shading and never blow out to flat white. A lamp, headlight or light that is part of an object is still lit: a bright, clean disc or panel in its own colour, with no halo. Indoors is as bright as outdoors: light walls, a pale floor and bright even light; never a dim or dark room, moody, orange or coloured lighting, or glowing screens as the only light, whatever the place: its props say where it is, not its light.";
export const OUTLINE_RULE = "OUTLINE: a pure black stroke runs round the OUTSIDE of each of the story's subjects (the main character with what he wears, a second character, the focal creature or prop even when it stands behind him, a held object, flying chips), tracing its whole silhouette as one shape, like a stroke added to a cut-out. One thickness all round: thin but clear, about half a percent of the picture's width, a little thinner on a smaller or farther subject. Nothing inside a silhouette is outlined (not where an arm crosses the body, not round clothes, hair strands, block edges or a prop's parts): inside, colour and 3D shading do the work. The scenery is never outlined: not the sky, clouds, ground, or distant trees, buildings and fences. A printed face decal's lines are the only drawn lines.";
export const ROBLOX_BUILD_RULE = "ROBLOX GFX MODELS: a 3D render of a Roblox game, never a drawing or a cartoon illustration. Every prop, vehicle, building, animal and creature is a clean, simple 3D model with the real thing's own shape, in smooth plastic with flat colours: a horse has a horse's rounded body, neck, head and legs; a car one smooth, curved body on round wheels; an aircraft or a UFO is one smooth hull; a tree a round trunk under a full, rounded crown. Never build a thing out of blocks, bricks, slabs, wedges, cylinders or balls stuck together: only what is really made of blocks looks like blocks (toy building blocks, a brick wall, a crate). Something people know by sight looks like itself at a glance: its real shape, colour and the features it is known by. Few details, all large: no rivets, bolts, engravings, cracks, hatching or metal and concrete textures; only the focal prop may show its one natural material detail (a wooden axe head's grain, a ball's seams). Floors are studded plates or plain surfaces. Every other person is a Roblox avatar with the hero's blocky body and a simple flat face. No symbols on objects (a money bag is a plain sack).";
export const CONTACT_RULE = "CONTACT: a hand, foot or body touching something rests on its surface, gripping it or pressing against it, and never sinks into it or passes through it; the thing keeps its whole shape around the touch.";
export const HERO_RULE = "THE BACON-HAIR BOY: deep red-brown hair with dark grooves, as in the style pictures, never bright orange; white skin on head, forearms and hands, never tan; a near-black short-sleeved jacket over a bright blue t-shirt with a black motorcycle print; dark green jeans with fine denim grain; white shoes with a black top. A scene's costume replaces them, its helmet or hat over the hair, face open. His face is always in view, head turned to the camera whatever his body does, seen nearly straight on (at most a slight turn), and reads large: about a third of his height.";
export const SKY_RULE = "SKY, outdoors by day: the same clear cyan in every picture, strongest at the top (#02F0FD) and fading to a very pale cyan toward the horizon. Clouds are flat, soft shapes in two pale tones in a low band along the horizon, never puffy 3D clouds overhead; most of the sky is empty. A \"blue sky\" in the idea or the scene is this cyan sky, never a paler or greyer blue. A night idea: a clear moonlit blue, still bright.";
export const GROUND_COLOUR_RULE = "GROUND: outdoors, one bright green studded Roblox baseplate (#08DC0C, the same green in every picture): small, even, low-contrast square studs in straight rows shrinking to the horizon, always crisp, never grass blades or dirt on it. Grass, sand, water, roads and floors have no studs. Another colour or another ground only when the scene names it.";
export const EFFECTS_RULE = "EFFECTS: only in an action shot, only these: one or two white swoosh arcs along a swing or kick, a few short white speed lines, motion blur on the one fast object, a few chunky chips or tufts flying from the impact, at most a few tiny white sparkles right at it. A startled character may have a few short white lines radiating round them. A calm scene has none. Never glows, auras, impact stars, sweat drops or floating icons.";
export const HOUSE_CLEAN_RULE = "KEEP IT CLEAN: big readable shapes. Behind the action at most one or two simple things that say where it is (a goal on a pitch, a fence), far off and small; no filler trees, rocks, bushes or cacti, never a crowd, a forest, a cluttered room or piles of small props. Avoid realistic people, gritty or dark grading, painterly or 2D illustration, pixel textures and things built from blocks, slabs or many tiny cubes.";
export const REAL_COLOURS_RULE = "COLOUR: the picture as a whole is as vivid as the style pictures: a pure cyan sky, a pure green baseplate, strong contrast, never a pale, washed-out or muddy picture. A thing with a colour of its own in real life keeps it, or the colour the scene gives it: a fighter jet is grey, a road grey, a vault steel grey, a tree trunk brown, a taxi yellow, a fire engine red. Never recolour such a thing, or add coloured stripes and panels to it, only to make the picture brighter; a grey thing is a clean, light, well-lit grey, and a black thing stays black, with soft highlights that show its shape.";
export const CONTRAST_RULE = "CONTRAST: each of the story's subjects stands out from the ground it is on and the sky behind it, in colour and in brightness. A creature, monster or made-up thing has no fixed colour, so it takes one far from its surroundings: on the green baseplate or on grass never green (a dinosaur there is orange, red, purple or blue), against the sky never cyan or pale blue, on sand never tan. When the scene itself names a colour that matches the ground, keep it but make it a clearly darker or lighter shade than the ground. Each big creature, vehicle and prop also reads as solid, never one flat colour all over: a second colour marks its belly, back, panels or trim, and gentle shading shows its form, a little lighter on top and a little darker underneath. That is for those things only and stays soft: the Roblox characters and their faces are lit as LIGHT says, bright and even, and nothing gets a strong light from one side, dark shadowed sides or long cast shadows.";
export const RIDER_RULE = "The one exception: a character the scene puts in or on a vehicle or a mount (flying, driving, riding, sailing it) is drawn there, at its controls or in its saddle, never standing or running beside it. Then the camera is close on them: upper body and face big in the picture, the vehicle or mount around and below them, in motion where it belongs, cut off by the frame where it must be.";
/** Nothing in a new picture may look taken from a style picture: every thumbnail has its own props and places. */
export const NEW_DESIGNS_RULE = "NEW DESIGNS: the style pictures show how to render, never what to draw. Every prop, building, vehicle, creature and place in this picture is a new design of its own. Where the scene needs something a style picture also shows (a vault, a boat, a tree, a pile of cash, a room), draw a clearly different one, with its own shape, parts, colours and angle, never a copy or a near-copy of theirs. The layout and the camera are this shot's own too.";
const CAST_ONLY = "Only the characters the idea and the scene name: no extra people, no crowd, no second copy of the main character. Each has two arms and two hands; a hand holds at most one thing.";
export const PLAIN_HANDS_RULE = `HANDS: a Roblox avatar's hand has no fingers and no thumb: it is one small, thick, rounded shape about as wide as the forearm, in the skin colour, the same on both arms. ${SAME_HANDS} ${WHOLE_HAND} ${FIST} It never points, waves or makes a finger gesture: where the idea says pointing or waving, the whole arm does it and the hand stays that closed, rounded shape. ${WHOLE_ARMS}`;
/** The anime styles' hands: chunky fingers, as their examples draw them. */
export const FINGER_HANDS_RULE = `HANDS: every Roblox character has ${FINGER_HAND}. ${SAME_HANDS} ${FINGER_CLOSE} ${FINGER_FIST} It never points, waves or makes a finger gesture: where the idea says pointing or waving, the whole arm does it. ${WHOLE_ARMS}`;
/** One hand for the whole picture: the style's own. */
const handsFor = (pack: StylePack) => (pack.fingers ? FINGER_HANDS_RULE : PLAIN_HANDS_RULE);
const HURT = "Someone hurt or scared shows it in the face and the pose only: never cuts, scratches, bruises, blood or wounds.";
export const HURT_BONES = "Someone hurt or scared shows it in the face and the pose. The broken bones the idea asks for show the cartoon X-ray way the CONTENT RULES describe (clean white cartoon bones inside a whole, smooth limb or body, a clear crack or snap, small impact stars), big enough to read at a glance: never cuts, scratches, bruises, blood or wounds.";
/** A finished short prompt with its hurt line swapped for the broken-bones one. */
export const withBonesLook = (prompt: string): string => prompt.replace(/^Someone hurt or scared shows it[^\n]*$/m, () => HURT_BONES);
const NO_TEXT = 'TEXT: none at all. No words, letters, numbers, arrows, UI or watermarks, and no "!" or "?" marks floating by a character, even when the idea mentions a number, a price or a word (text is added later in an editor). Shop fronts, signs and labels are blank.';
const STYLE_WORDS = /\b(?:art ?style|style|comic|halftone|painterly|painted|watercolou?r|illustrat\w*|realistic|photo\w*|render\w*|shading|shaded|textures?|outlines?|lighting|palette|anime|manga|pixel|low[- ]?poly|cel[- ]?shad\w*|2d|3d)\b/i;
const LABELLED = /\b(?:bottles?|jars?|potions?|vials?|flasks?|cans?|tins?|packets?|boxes|crates?|barrels?|sacks?|bags?|machines?|signs?|posters?|banners?|books?|cards?|labels?|medicine|pills?|cures?|serums?)\b/i;

function stagingLine(kind: Kind, brief: ShotBrief | null): string {
  if (kind === "icon") return `STAGING: ${brief && LAYOUTS[brief.layout] ? `${LAYOUTS[brief.layout].icon} ` : ""}One subject, close, filling the square. One clear focal point, readable at about 250 px wide.`;
  const layout = brief ? LAYOUTS[brief.layout] : undefined;
  const big = !brief || !["center-object", "icon-object", "icon-face"].includes(brief.layout);
  const own = brief?.composition?.trim().replace(/[.\s]+$/, "");
  if (own) return `STAGING: ${layout ? `${layout.thumbnail} ` : ""}The player's own composition, which wins over any size or placement above: ${own}. Everything in it is cleanly silhouetted. ${RIDER_RULE} One clear focal point, readable at about 250 px wide.`;
  return `STAGING: ${layout ? `${layout.thumbnail} ` : ""}${big ? "The main visible character is big and close: about 85 to 100% of the picture's height, and may be cut off at the feet or thighs by the frame. Beside them, the focal thing keeps its real size unless the idea makes it giant. Both are cleanly silhouetted. " : ""}${RIDER_RULE} One clear focal point, readable at about 250 px wide.`;
}
function cameraLine(brief: ShotBrief | null): string {
  return `CAMERA: ${brief?.layout === "pov" ? "first person, as STAGING says." : "eye level, a medium shot through a mildly wide lens, close to the main character."} Outdoors the horizon is a flat line about 60% of the way down the picture, so the ground fills the bottom 40%.`;
}

/** What is attached, in order: the player's own pictures, then the style examples. */
export type ShortAttached = { player: number; style: number };

function pictureLines(pack: StylePack, brief: ShotBrief | null, a: ShortAttached): string[] {
  const lines = a.player ? playerPictureLines(a.player, brief?.references ?? [], !!pack.bodies) : [];
  const from = a.player + 1, to = a.player + a.style;
  if (a.style) lines.push(`${a.style > 1 ? `Pictures ${from}-${to} are finished thumbnails` : `Picture ${from} is a finished thumbnail`} in the target art style (${pack.label}). Match their rendering, outlines, colours, lighting and level of detail, not their content: copy none of their characters, creatures, props, text or logos.`, NEW_DESIGNS_RULE);
  return lines;
}

function rules(kind: Kind, pack: StylePack, brief: ShotBrief | null): string[] {
  const bottom = kind === "icon" ? "" : " Keep the bottom 15% free of important detail.";
  const hero = !!brief && (brief.avatars === "boy" || brief.avatars === "both" || (brief.cast || []).some((c) => /bacon/i.test(c.who)));
  if (pack.staging) {
    const lines = [HOUSE_LOOK, LIGHT_RULE, OUTLINE_RULE, ROBLOX_BUILD_RULE];
    if (hero) lines.push(HERO_RULE);
    lines.push(stagingLine(kind, brief));
    if (kind !== "icon") lines.push(cameraLine(brief));
    lines.push(SKY_RULE, GROUND_COLOUR_RULE, EFFECTS_RULE, `FACES: ${pack.faces}`, FACE_DECAL_RULE);
    if (pack.bodies) lines.push(`BODIES: ${pack.bodies}`, handsFor(pack));
    lines.push(SKIN_RULE, STRUCTURE_RULE, CONTACT_RULE, CAST_ONLY, HURT, `${HOUSE_CLEAN_RULE}${bottom}`, REAL_COLOURS_RULE, CONTRAST_RULE, NO_TEXT, NO_LOGOS);
    return lines;
  }
  const lines = [pack.look ? `LOOK, as in the style pictures: ${pack.look}` : `LOOK: ${pack.summary} ${pack.render}`, stagingLine(kind, brief), `FACES: ${pack.faces}`, ...(pack.decalFaces ? [FACE_DECAL_RULE] : [])];
  if (pack.bodies) lines.push(`BODIES: ${pack.bodies}`, handsFor(pack));
  lines.push(SKIN_RULE, GROUND_RULE, STRUCTURE_RULE, CAST_ONLY, HURT);
  lines.push(`KEEP IT CLEAN: big readable shapes, and effects only for action (a swoosh, a few flying bits), no bursts or floating icons. Avoid: ${pack.avoid}${bottom}`);
  lines.push("COLOUR: as rich and saturated as the style pictures, with strong contrast. Never pale or washed-out.", NO_TEXT, NO_LOGOS);
  return lines;
}

function asNeeded(request: string, brief: ShotBrief | null): string[] {
  const planned = brief ? [brief.subject, brief.action, brief.setting, brief.extras, ...(brief.must_show || [])].join(" ") : request;
  const scene = `${planned} ${brief?.camera ?? ""}`;
  return [...(STYLE_WORDS.test(request) ? [STYLE_FIXED_RULE] : []), ...(LABELLED.test(planned) ? [NAMED_THINGS] : []), ...(INSIDE_VEHICLE(scene) ? [INSIDE_RULE] : RIDING(scene) ? [RIDE_RULE] : [])];
}

/** The whole short prompt. */
export function shortPrompt(kind: Kind, pack: StylePack, request: string, brief: ShotBrief | null, a: ShortAttached): string {
  const lines = [kind === "icon" ? "A square Roblox game icon, 1:1: one close subject that fills the square." : "A Roblox game thumbnail, 16:9.", `Idea: ${ideaFor(request, brief)}`, ...sceneLines(pack, brief, request)];
  return [...lines, ...pictureLines(pack, brief, a), ...rules(kind, pack, brief), ...asNeeded(request, brief), IMAGE_SAFETY_RULES].join("\n");
}
