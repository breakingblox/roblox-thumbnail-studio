// Style packs, shot briefs and the long image prompt.
//
// Each style pack is a concrete spec the image model can follow, instead of one adjective-heavy sentence. The ids
// match the folders in refs/ (finished thumbnails attached as style examples; see src/refs.ts). Thumbnails and icons
// use the same packs and examples.
//
// imagePrompt() is the long, rule-by-rule prompt used with OpenAI's image models. The short prompt for Gemini and for
// copying into a chat app is in src/short-prompt.ts. Both end with the content rules (src/safety.ts).
import { IMAGE_SAFETY_RULES } from "./safety.ts";
import { cleanOverlay, noOverlay, overlayTokens } from "./text.ts";

export type StyleId = "cartoon" | "dramatic" | "anime-3d" | "anime-art" | "anime-cartoon" | "cute";
export type Kind = "thumbnail" | "icon";

export type StylePack = {
  id: StyleId;
  label: string;
  /** One line the planner reads to understand the look. */
  summary: string;
  render: string;
  lighting: string;
  camera: string;
  palette: string;
  characters: string;
  background: string;
  /** How faces are drawn. Roblox styles use flat face decals, not sculpted 3D faces. */
  faces: string;
  /** How Roblox bodies are drawn, or "" when the style doesn't draw Roblox bodies (Cute pets). */
  bodies: string;
  /** The style prints flat Roblox face decals, so characters wear one of FACES. */
  decalFaces?: boolean;
  /** The style's examples draw the Roblox hand with a few chunky fingers (the anime styles): told "no fingers", a fist
   *  came out as a smooth lump with a crease, or with fingers anyway. The house styles draw it smooth, with none. */
  fingers?: boolean;
  /** A horror or survival style: its players are afraid of what they face. */
  fear?: boolean;
  /** The only face decals this style uses (all of FACES when unset). Any other face a plan picks is swapped. */
  faceIds?: FaceId[];
  /** How a title is drawn when the request asks for one. */
  title: string;
  avoid: string;
  /** Layouts that suit this style, best first. */
  layouts: LayoutId[];
  /** The house look in a few concrete lines, sent WITH the examples (the full spec is only sent without them). */
  look?: string;
  /** How this style stages a shot, for the planner. Only the house style (Bright cartoon) has one. */
  staging?: string;
};

export type LayoutId = "hero-left" | "center-object" | "versus" | "chase" | "reaction" | "pov" | "icon-face" | "icon-object";

export const LAYOUTS: Record<LayoutId, { name: string; thumbnail: string; icon: string }> = {
  "hero-left": {
    name: "Hero and threat",
    thumbnail: "Main character large in the left third, facing right toward the threat or prize filling the right side. Clear diagonal from character to target.",
    icon: "Main character's head and shoulders fill most of the frame, turned slightly toward the prize or threat peeking in from one corner.",
  },
  "center-object": {
    name: "Big centre object",
    thumbnail: "One huge object (egg, pet, item, building) in the centre, slightly below middle, with small characters around it reacting. Radial glow or rays behind it.",
    icon: "The object fills about 70% of the square, centred, with a glow behind it and one small character reacting at the edge.",
  },
  versus: {
    name: "Versus split",
    thumbnail: "Two sides facing each other (noob vs pro, before vs after, team vs team) split by a diagonal or a clash in the middle. Each side has its own colour.",
    icon: "Two faces or objects side by side, split diagonally, each with its own colour.",
  },
  chase: {
    name: "Chase",
    thumbnail: "Character running or driving toward the camera in the foreground, the threat close behind and larger, motion lines and debris showing speed.",
    icon: "Character's panicked face in the foreground, the threat looming large behind.",
  },
  reaction: {
    name: "Big reaction",
    thumbnail: "A character close to the camera with an exaggerated reaction (shock, joy, fear) taking up a third of the frame, the reason for it clearly visible beside them.",
    icon: "A close-up of a face with an exaggerated reaction, the reason for it small at the edge.",
  },
  pov: {
    name: "First person",
    thumbnail: "First-person view: the camera is the player. Their own Roblox arms come in large from the lower right, pointing into the scene, their Roblox avatar hands holding the item if they hold one (weapon, tool) or doing the action. The target they face fills the centre, close and big. No full player body in view.",
    icon: "First-person view: the player's Roblox avatar hand, holding the item if there is one, large in one lower corner, the target filling the rest of the square.",
  },
  "icon-face": {
    name: "Character close-up",
    thumbnail: "A character close-up with a strong expression, filling half the frame, the game's world behind.",
    icon: "One character's face and shoulders filling the square, strong expression, simple bright background.",
  },
  "icon-object": {
    name: "Single object",
    thumbnail: "One iconic object large in the frame on a simple background.",
    icon: "One iconic object filling the square on a simple bright background with a soft glow.",
  },
};

// Skin tone: generic players are the classic white Roblox skin, but a character based on a real person keeps that
// person's skin tone, and coloured light only tints the edges.
export const SKIN_RULE = "SKIN: Generic players have classic white Roblox skin. A character based on a real person, or given a skin tone, has that real skin tone evenly on the whole head, face and hands (a Black person has brown skin, never a white face under dark hair), not the examples' skin colour. Coloured light (fire, neon, rim light, spotlights) only tints the edges: the face and body keep that skin tone.";

// Hands. Words for the hand's shape get exaggerated by image models ("a C" came back as wrench claws, "block" as
// cubes), and a list of shapes to avoid makes those shapes more likely. So the shape is only ever "small, thick,
// rounded"; hands close together merge, so the two hands keep clear space between them; and a pointing or presenting
// pose grows a finger, so a gesture is the whole arm.
const HANDS_SHAPE = "the Roblox avatar hand as the style examples draw it: small, thick and rounded, smooth plastic about as wide as the forearm (barely wider) and about half as wide as the head, the same shape and size on both hands of every character, in the character's skin colour. Holding something, it wraps round the handle. Resting on something flat (a keyboard, a table, a button), it lies there as one rounded shape. A gesture toward something is the whole arm stretched out with this hand at its end. A character's two hands stay apart, each with clear space round it; when the scene truly needs them together (clapping), each is still one whole, separate hand, and they only touch";
/** Edits of a finished picture: its characters' hands stay as they are. */
export const KEEP_HANDS_RULE = "HANDS: keep every character's hand shapes and poses exactly as they are in the first image (a character that gets a new finish has it on its hands too, same shape). If a hand must be drawn again, draw it like the other hands in the first image: the same small, thick, rounded Roblox avatar hand, the same size, wrapped round the handle of anything it holds.";
/** Edits: what the instruction doesn't change keeps its look ("pink potions" must not turn the whole room pink). */
export const KEEP_LOOK_RULE = "LOOK: everything the instruction does not change stays exactly as it is in the first image: the same rendering, the same light and the same colours. Never add glow, bloom, haze, sparkles, light rays or a colour tint over the picture. A colour change applies only to the things the instruction names (\"pink potions\": the potion bottles turn pink; the walls, the floor, the shelves and the characters' clothes keep their colours).";
/** Edits: a character the instruction moves or re-poses keeps their body, drawn whole in the new pose. */
export const KEEP_BODY_RULE = "BODIES: every character keeps the body they have in the first image: the same head, torso, arms and legs at the same sizes next to one another, with the same clothes, hair and face. When the instruction moves a character or changes their pose (lying down, lying under something, sitting, kneeling, crawling, climbing), draw them again as one whole, connected figure in the new pose, never by moving or reusing pieces of the old drawing: the head on the torso, two arms joined at the top corners of the torso, each ending in its own hand, and two legs joined side by side at its bottom, each limb as long and as thick as in the first image (a leg about half as wide as the torso), and the whole figure at the scale of the scene around them. Parts nearer the camera are only a little bigger than the rest. Lying on their back, the torso and legs lie flat along what is under them in one straight line, the head raised just enough to show the face, and the arms reach up from the shoulders to what they work on.";

const GLOVES = /\b(gloves?|gauntlets?|boxing|boxer|mittens?)\b/i;

/** Hand-gesture words ("presenting the meal", "waving") come out as open cartoon palms; the arm's position says the
 *  same without them. */
export function deGesture(t: string): string {
  return t
    .replace(/\b(presenting|showcasing)\b/gi, "showing off")
    .replace(/\b(welcoming|inviting)\b/gi, "friendly")
    .replace(/\bwaving( hello| at [\w ]+?)?\b/gi, "with one arm raised")
    .replace(/\b(pointing|gesturing|beckoning)( at| to| toward| towards)?\b/gi, "reaching toward")
    .replace(/,? ?(palms?|open hands?|fingers?) (up|out|open|spread)\b/gi, "");
}

/** The classic noob is the R6 body: plain block arms, which the general body rule would otherwise slim down. */
export const NOOB_BODY_RULE = " The classic noob is the exception: he is the classic R6 body. Each of his arms is one straight block with no elbow and no hand, half as wide as his torso and as long as his torso is tall, joined at a top corner of the torso; each leg is one straight block with no knee.";

const HAND_PRESENT = "Every arm in view ends in its hand, a separate shape from the forearm.";
/** A waving George W. Bush came out with a sculpted hand and thumb on his raised arm and a plain block on the lowered
 *  one: "the same on both hands" wasn't enough once the two arms did different things. */
export const SAME_HANDS = "A character's two hands are the same model whatever each arm is doing: a raised, waving or pointing arm ends exactly as the lowered or resting one does, never an open hand, a thumb or fingers on one arm and a plain block on the other.";
/** First person digging through a pile of hard drives came out with white gloved hands with fingers: with no one in
 *  the cast, the camera's own hands weren't read as avatar hands, and "sift through" read as finger work. Once that
 *  was fixed, the same idea still grew knuckled glove hands: a hand that big and close gets detailed, so it is told to
 *  stay as plain as it is at a distance (naming the knuckles to avoid made more of them). */
export const WHOLE_HAND = "Digging, grabbing, sifting, scooping, pushing and carrying are done with that whole rounded hand, never with fingers. In first person the player's own two hands are exactly these Roblox hands too: close to the camera a hand is only bigger, never more detailed, the same smooth, plain piece it is at a distance.";
/** An anime character from the player's own picture, punching at the camera, came out with a giant fist: human fingers
 *  copied from the picture in some, a lumpy block with a crease down it in others, and a back arm that stopped short at
 *  the sleeve. So the fist is named as the style's own hand, closed, and both arms are whole. */
const FIST_SIZE = "Thrown toward the camera it is only a little bigger than the other hand and never bigger than the head, and the other arm ends in the same hand.";
export const FIST = `A punch or a clenched fist is this same hand, closed: the same smooth, rounded piece, turned to face what it hits. ${FIST_SIZE}`;
/** The anime styles' hand, as their examples draw it. */
export const FINGER_HAND = "the blocky Roblox hand the style examples draw: thick and chunky, about as wide as the forearm, in the character's skin colour, with a few simple, chunky fingers drawn the way the examples draw them, the same on both hands of every character";
export const FINGER_FIST = `A punch or a clenched fist is that hand closed, drawn the way the style examples draw fists: the chunky fingers curled in and the thumb across them, one clean fist. ${FIST_SIZE}`;
export const FINGER_CLOSE = "In first person the player's own two hands are these same hands: close to the camera a hand is only bigger, never more detailed.";
export const WHOLE_ARMS = "Every arm in view is whole and as long as the other: upper arm, elbow, forearm and hand. An arm bent, raised or pulled back (the arm cocked back for a punch) still shows its forearm and its hand past the sleeve, never a short stub that stops at the sleeve or the elbow.";
/** `player`: how many of the player's pictures show characters (they keep their own hands). `sheet`: a character
 *  sheet is attached, whose hand is the hand. */
export function handsRule(player: number, gloves = false, noob = false, sheet = false, fingers = false): string {
  const own = player ? " A character the player's own pictures show as a Roblox avatar keeps the hands shown there." : "";
  const glove = gloves ? " Gloves the scene calls for go over this hand, glove-sized, never bigger than the head." : "";
  const blocky = noob ? " The classic noob is the exception: he has no hands, his arms are plain blocks that end flat, and what he holds sits against the end of his arm." : "";
  if (sheet) return `HANDS: every Roblox character has the Roblox avatar hand the CHARACTER SHEET shows, the same shape and size: smooth plastic in the character's skin colour, the same on both hands. ${SAME_HANDS} ${WHOLE_HAND} ${FIST} ${HAND_PRESENT} ${WHOLE_ARMS} A hand that holds something has the handle in it; a character's two hands stay apart.${blocky}${glove}${own}`;
  if (fingers) return `HANDS: every Roblox character has ${FINGER_HAND}. ${SAME_HANDS} ${FINGER_CLOSE} ${FINGER_FIST} ${HAND_PRESENT} ${WHOLE_ARMS} A hand that holds something wraps round its handle; a character's two hands stay apart.${blocky}${glove}${own}`;
  return `HANDS: every Roblox character has the Roblox avatar hand the style examples show: small, thick and rounded, smooth plastic about as wide as the forearm, the same on both hands, in the character's skin colour. ${SAME_HANDS} ${WHOLE_HAND} ${FIST} ${HAND_PRESENT} ${WHOLE_ARMS} A hand that holds something wraps round its handle; a character's two hands stay apart.${blocky}${glove}${own}`;
}
export const HANDS_SHAPE_TEXT = HANDS_SHAPE;

/** When the cast is the idea's own characters (no starter avatar): only they are drawn, never the examples' hero. */
export const ONLY_CAST_RULE = "ONLY THESE CHARACTERS: the Roblox characters in the picture are exactly the ones SCENE and CAST name. Never add the bacon-hair boy, the red-haired girl, a noob or any other player from the style examples.";
/** Face decals are a Roblox avatar's face, not every face: animals and creatures keep their own cartoon faces. */
/** The decal stays a flat, undistorted print on a tilted or turned head. A web-swinging hero tilted on a rope came out
 *  with the smug grin slid and stretched across his face: eyes uneven, the grin running diagonally, stray creases. */
export const FACE_DECAL_RULE = "FACE PRINT: a face decal is printed flat on the front of the head and turns and tilts with it as one piece: both eyes level with each other and the same size, the mouth centred under them, its lines clean, never stretched, skewed, warped, melted or slid toward one side, and no extra creases or lines, however the head is tilted or turned. The head keeps its rounded-block shape.";
export const CREATURE_FACES_RULE = "ANIMALS AND CREATURES: face decals are only for Roblox avatars. Animals, dinosaurs, pets and non-humanoid monsters keep their own cartoon faces as in the examples: sculpted eyes with pupils, their own snout or jaws, never drawn decal brows or mouths.";

// Ground. Image models are weak at regular patterns: studs come out in mixed sizes, in broken perspective, and
// scattered over grass. A baseplate is one clean studded plate; every other ground has no studs at all.
export const ON_BASEPLATE = /baseplate|\bstud(s|ded)?\b|\bplain green (ground|floor|plate)\b/i;
export const GROUND_RULE = "GROUND: A Roblox baseplate is one smooth plastic plate in a single flat colour (usually bright green) covered edge to edge by an even grid of identical small, low-contrast square studs with soft bevelled edges, in the plate's own colour: same size, same spacing, in straight rows that shrink evenly with perspective toward the horizon. Never grass blades, dirt, noise or blotches on it, and never studs mixed with grass. Grass, sand, water, roads and floors have no studs at all. Only use a baseplate when the scene is set on one. Its studs are never smoothed away, blurred out or left as tiny detail to drop: a softly blurred background, \"little fine detail\" and \"avoid tiny details\" never apply to them.";

// Logos are never drawn. Naming a team or brand makes image models paint its real emblems, so only colours stay.
export const NO_LOGOS = "LOGOS: none, ever. No real logos, emblems, badges, sponsor patches, team or car-maker symbols or trademarks on clothing, helmets, vehicles, flags or signs. For a named team or brand, use only its colours as plain panels and stripes.";

/** Every object whole and coherent; each character holds things the way they are used. */
export const STRUCTURE_RULE = "STRUCTURE: every object is one whole, physically coherent thing with the right number of parts, connected even where something covers it: a guitar has one body, one neck and one headstock; a sword one blade and one hilt; a car four wheels. Never duplicate, float or detach parts, and never add parts to fill space. Each character holds things the way they are used (a guitar: one hand on the neck, the other strumming over the body; a gun by its grip; a sword by its hilt) and every hand has a clear purpose. Each character owns their own objects: where two objects cross or clash, keep both complete and separate, never merged, and never place similar parts where they could be read as one object's extra part.";

// Head and arms, shared by every style that draws Roblox bodies. Without them heads become bricks and arms break
// apart close to the camera. The R15 arm is slim: about a third of the torso's width.
const ROBLOX_HEAD = "the classic Roblox head (a rounded block, slightly wider than tall, never a sharp cube or Minecraft-style head, never a tall brick, bald heads included)";
const ROBLOX_LIMBS = "exactly two slim jointed arms, each joined at a top corner of the torso and about a third of the torso's width: a short upper arm and a forearm meeting at the elbow, the upper arm never bulky, puffed up or wider than the forearm, never thick R6 arm blocks half the torso's width; and two block legs; hands stay in proportion, never bigger than the head, even close to the camera";
const ROBLOX_BODIES = `Roblox avatar bodies: ${ROBLOX_HEAD}, rectangular torso, ${ROBLOX_LIMBS}, the hands from the HANDS rule, proportions as described here (the examples set the style, not the arm thickness). Skin follows the SKIN rule below. Zombies, humanoid monsters and bosses are Roblox avatars too, with the same build in their own colours (zombies: classic Roblox zombie green skin, torn clothes); bosses are just bigger and bulkier. No human anatomy, no extra joints, no pixel textures, and no muscles unless the scene asks for a muscular or shirtless character (then only the smooth, sculpted chest the content rules describe).`;

export const STYLE_PACKS: Record<StyleId, StylePack> = {
  // The house look: the bacon-hair hero with the smug grin next to ONE focal object (at its real size unless the idea
  // makes it giant), bold outlines, flat clean plastic, a plain sky-and-baseplate world, or a clean, simple room when
  // the idea belongs indoors.
  cartoon: {
    id: "cartoon",
    label: "Bright cartoon",
    summary: "Clean, bright Roblox GFX like a top simulator thumbnail: the bacon-hair hero with a smug grin next to the one thing the idea is about, in a plain, bright setting (a studded baseplate under a cyan sky, or a moonlit blue one for a night idea, or a clean, simple room when the idea happens indoors), bold outlines, almost no clutter.",
    render: "Clean 3D Roblox GFX render: smooth plastic avatars and props in flat colours with soft shading, a bold dark outline around every character and main object, and very little texture or fine detail (a baseplate's studs are the one exception: always crisp and clearly drawn).",
    lighting: "Bright, even light (sunny daylight outdoors; a night idea is a clear moonlit blue night with warm lamp or spotlight glow, still bright) with soft shadows and a gentle rim light. Clean and saturated, no murky dark corners. Danger or bad weather never darkens the characters: with a tornado, a storm, a giant wave or a monster right behind them, they are lit exactly as in every other picture, faces bright white and hair and clothes in their full, true colours.",
    camera: "Low angle with a wide lens. The hero is big in the foreground, often cropped by the frame edge; the second subject (object, monster, prize, rival) is big in the frame on the other side, close to the camera, at its real size unless the idea makes it giant.",
    palette: "Outdoors, a cyan sky with a few soft, puffy white clouds (moonlit blue at night) over a bright green studded baseplate; indoors, clean walls and floor in light, soft colours. One hot accent (red, gold or rainbow) on the prize.",
    characters: "Classic Roblox avatars, usually the bacon-hair starter avatar (swoopy bright orange-brown hair, black jacket, blue t-shirt, dark pants) wearing the smug grin face decal, in dynamic, readable poses.",
    background: "Where the idea happens, kept plain. Indoors (a nurse: a hospital ward; a chef: a kitchen; a classroom, an office, a vault): a bright, clean room with plain walls and floor. Otherwise a plain Roblox world: cyan sky, soft clouds (moonlit blue at night), a bright green baseplate. Behind the action only the one or two things that say where it is (a hospital bed; a prison's fence and guard tower), never filler trees, bushes, rocks or buildings: they pull the eye off the focal point. Where there is action, one or two white motion swooshes or speed lines and a few chunky flying bits.",
    faces: "Flat 2D Roblox face decals printed on the head, like the classic catalog faces: simple black line-drawn eyes and brows and one simple drawn mouth. The hero's usual face is the smug grin decal: half-closed eyes with small pupils, raised curved eyebrows and a wide, toothy white grin. Other expressions read through the decal (shocked open mouth, crying with streaming blue tears, angry brows). No nose, no sculpted lips or cheeks, no realistic or glossy eyes, no wrinkles, no extra sweat drops.",
    bodies: ROBLOX_BODIES,
    decalFaces: true,
    title: "Chunky rounded bold letters, white or rainbow/gold gradient, with a thick black outline and a drop shadow.",
    avoid: "Realistic people, gritty or dark grading, painterly or 2D illustration, Minecraft-style pixel textures, things built from blocks or tiny cubes, wood grain and fine surface detail, busy settings (forests, crowds, piles of small props), background trees or rocks, tiny details.",
    layouts: ["hero-left", "center-object", "chase", "versus", "reaction", "pov", "icon-object"],
    look: "Smooth plastic in flat colours with soft shading and a bold dark outline around every character and main object. Bright, even light. A plain background for the SCENE's setting, softly blurred: outdoors, a cyan sky with a few soft puffy clouds (at night a clear moonlit blue, still bright) over the SCENE's ground (a bright green baseplate when it names none); indoors, a bright, clean room with plain walls and floor. Behind the action only what says where it is (a prison: fence, guard tower), no filler trees or rocks. Props: big, smooth, shaped like the real thing, never built from blocks; no wood grain.",
    staging: "One hero and ONE focal object, creature or second character, both big in the frame, close and cleanly silhouetted. Everything keeps its real size next to the hero (a golf ball is golf-ball size, a car car-sized) unless the idea makes it giant (a giant football, a towering boss): it reads big by being close to the camera. A group the idea names (troops fighting a goblin, knights against a dragon) is the hero together: three or four of them, all attacking the one enemy, never a crowd and never with a player added. The bacon-hair boy wears the smug grin in every shot unless the player asks for another feeling; anyone else wears the face the moment needs (fear, pain or sadness, or a kind smile for someone caring for another: a nurse, a vet, a babysitter). The setting is where the story happens, kept plain. When that is indoors (a doctor's check-up: a hospital room; a chef: a kitchen; a teacher: a classroom; an office, a shop, a vault), it is a bright, clean room with plain walls and floor and the one or two big props that say where it is (a hospital bed and a curtain; an oven and a counter), never an indoor story moved outside onto a baseplate. When the story happens outside (a hurt player on the road with an ambulance parked behind, a race, a sport) or the idea has no place of its own, it is the plain world: cyan sky with soft clouds (moonlit blue at night) over a bright green studded baseplate (or simple grass, sand, water or a road). Either way, behind the action only the one or two things that say where it is (a prison yard: its fence and a guard tower), never filler trees, bushes, rocks or buildings (they pull the eye off the focal point), a forest, a crowd, a cluttered room or a pile of small props. A night idea stays night: moonlit blue, still bright and readable. Only an action shot gets effects: one white swoosh arc or a few speed lines and a few chunky flying bits; a calm scene (someone working, caring or posing) gets none. Outdoors, most of the sky stays empty.",
  },
  // Horror reads as a scene from a film, not a cartoon gag: faces are restrained and lit by the scene. The catalog's
  // "scared" decal (huge round white eyes, a big red wobbly mouth) looked pasted on in the dark and too cartoony, so
  // this style doesn't use it.
  dramatic: {
    id: "dramatic",
    label: "Dark and dramatic",
    summary: "Night-time Roblox horror and survival: moonlit forests, firelight, a looming cartoon monster and players on edge.",
    render: "Roblox 3D render at night: fog, glowing eyes, campfire or torch glow. Monsters are big and menacing but cartoonish (huge round eyes, long limbs).",
    lighting: "Dark blue night with one warm light source (campfire, torch, flashlight, muzzle flash) or a cold glow, plus a rim light so faces still read. Characters are lit by that same light: warm on the side facing the fire, cool and shadowed on the other.",
    camera: "The monster looms large and close; players are smaller below it, tense and wary, or seen over the shoulder.",
    palette: "Deep navy and dark green, warm orange firelight, one glowing accent.",
    characters: "Roblox avatars on edge (hiding, backing away, holding up a light, running) or bravely armed with axes, spears or guns.",
    fear: true,
    background: "Dark forest, wooden fort walls, bear traps, tents, logs, dark interiors.",
    faces: "Flat 2D Roblox face decals printed on the head, small and simple: solid black eyes, brows that carry the tension, one thin drawn mouth. Restrained expressions, like a still from a horror film: wide watchful eyes under pinched brows, a tight or barely open mouth, gritted teeth when fighting back. The face takes the scene's light like the rest of the head (firelight on one side, cool shadow on the other), never a flat bright white. Never the cartoon scared face: no huge round white eyes, no big open red mouth, no tears, sweat drops or gaping. No nose, no sculpted lips or cheeks, no realistic or glossy eyes.",
    bodies: ROBLOX_BODIES,
    decalFaces: true,
    faceIds: ["tense", "determined", "angry", "shocked", "smirk", "smile"],
    title: "Bold white letters with a red accent and a dark outline.",
    avoid: "Bright daylight, cheerful blue sky, so little light that faces can't be read, cartoon fright faces (huge round eyes, big open red mouths, tears, sweat drops).",
    layouts: ["reaction", "center-object", "hero-left", "chase", "pov"],
  },
  "anime-3d": {
    id: "anime-3d",
    label: "Anime 3D",
    summary: "Roblox 3D render of anime-style fighters with manga energy: auras, speed lines, power-up effects, rolls and stats.",
    render: "Roblox 3D render of avatars styled as anime fighters (spiky hair, masks, robes) with heavy effects: glowing auras, energy, sparks, manga speed lines.",
    lighting: "Bright, with intense coloured energy glows around the hero.",
    camera: "First-person hand holding an item (dice, weapon) in the foreground with the character behind, or a dynamic action pose mid-strike.",
    palette: "Saturated; blue and white radial speed-line backgrounds, a signature aura colour.",
    characters: "Original Roblox anime heroes with determined or fierce faces. Never a recognisable character from an existing anime.",
    background: "Manga speed-line burst, a simple arena, stadium or beach.",
    faces: "Anime-style faces on Roblox heads: big expressive anime eyes and simple mouths, drawn flat, as in the examples. No realistic features.",
    bodies: `Roblox avatar bodies under the anime styling: ${ROBLOX_HEAD} under the hair, a rectangular torso, ${ROBLOX_LIMBS}, and the hands from the HANDS rule.`,
    fingers: true,
    title: "Rainbow or white letters with a thick black outline.",
    avoid: "A painted 2D look, realistic humans, copying existing anime characters.",
    layouts: ["center-object", "hero-left", "versus", "chase", "pov"],
  },
  "anime-art": {
    id: "anime-art",
    label: "Anime art",
    summary: "Painted anime key art: detailed digital painting of heroes and monsters clashing in fire, lightning and smoke.",
    render: "Painted anime key-art illustration: detailed digital painting with dramatic shading; Roblox characters drawn as anime heroes. Heavy fire, lightning, smoke and debris. Not a 3D render.",
    lighting: "Intense backlight, fire or energy glow, deep shadows.",
    camera: "A close, diagonal clash: two forces colliding, or the hero bursting toward the viewer.",
    palette: "Dark base with fire orange, lightning purple or cyan, and gold highlights.",
    characters: "Original anime-styled heroes and monsters with intense expressions. Never a recognisable existing character.",
    background: "Smoke, embers, energy explosions, temples, moonlit or stormy skies.",
    faces: "Painted anime faces as in the examples: sharp anime eyes, clean line work, intense but stylised.",
    bodies: `Roblox avatar bodies painted in anime style (the examples set the painting style, not the arm thickness): ${ROBLOX_HEAD}, a rectangular torso, ${ROBLOX_LIMBS}, and the hands from the HANDS rule.`,
    fingers: true,
    title: "Ornate, glossy logo-style lettering with a bevel and glow.",
    avoid: "A 3D plastic look, flat colours, copying existing anime characters or game logos.",
    layouts: ["versus", "hero-left", "center-object"],
  },
  // Drawn anime-cartoon: the Roblox world and the bacon-hair hero of the house style, drawn like anime key frames,
  // with powers glowing round the hero and a giant monster behind him. For anime power and simulator games.
  "anime-cartoon": {
    id: "anime-cartoon",
    label: "Anime cartoon",
    summary: "Bright, drawn anime-cartoon Roblox thumbnails: the bacon-hair hero with a big expressive anime face and glowing powers, a giant monster looming behind him, on a sunny Roblox baseplate.",
    render: "A clean drawn digital illustration, not a 3D render: bold dark outlines, cel shading with soft gradients, blocky Roblox avatars with anime faces, glossy glowing energy effects.",
    lighting: "Bright daylight outdoors; the powers cast strong coloured light (red, purple, electric blue) on the hero and what is near them.",
    camera: "Close and dynamic: the hero big in the foreground (often his face and a glowing fist close to the camera), a huge creature towering behind or beside him.",
    palette: "Cyan sky with soft white clouds over a grey studded baseplate (grey, not green); saturated red, purple and electric-blue energy; warm peach skin.",
    characters: "The bacon-hair boy (swoopy brown hair, black jacket, blue t-shirt) with an anime face, and original sorcerers, curses and monsters. Never a recognisable character from an existing anime, and never their exact signature looks (a famous hairstyle, mask, blindfold or face markings).",
    background: "Mostly the plain Roblox world: cyan sky, soft clouds, a grey studded baseplate stretching away. For a close-up, a burst of dark energy or a split with a coloured slash.",
    faces: "Anime faces drawn on the Roblox head: big expressive eyes with pupils and highlights, bold brows, an open shouting mouth with teeth, a confident smirk or a wide shocked stare. Warm peach skin, never grey or plastic white.",
    bodies: `Roblox avatar bodies, drawn: ${ROBLOX_HEAD} under the hair, a rectangular torso, ${ROBLOX_LIMBS}, and the hands from the HANDS rule.`,
    fingers: true,
    title: "Chunky white or yellow letters with a thick black outline and a drop shadow.",
    avoid: "A 3D plastic render, realistic people, dull or murky colours, gore, copying existing anime characters or their signature looks.",
    layouts: ["hero-left", "reaction", "center-object", "versus", "pov"],
    look: "A drawn anime-cartoon illustration as in the examples: bold outlines, cel shading, a bright cyan sky over a grey (not green) studded baseplate, vivid glowing energy round the hero's fists or body, anime faces on blocky Roblox heads.",
  },
  cute: {
    id: "cute",
    label: "Cute pets",
    summary: "Soft, glossy, rounded pets with big shiny eyes in a colourful, friendly world.",
    render: "Soft, glossy, rounded 3D render of adorable pets with big shiny eyes; toy-like, smooth and squishy. Not blocky.",
    lighting: "Soft bright light, pastel glow, bubbles and sparkles.",
    camera: "Close and friendly, pets large in frame, sometimes a player's hand reaching in.",
    palette: "Pastel and candy colours, warm and cheerful.",
    characters: "Cute pets with expressive faces (happy, sick, surprised), sometimes in little outfits.",
    background: "Colourful soft-focus town, nursery, park or underwater scene.",
    faces: "Big shiny cartoon eyes and tiny simple mouths, soft and friendly.",
    bodies: "",
    title: "Rounded, bold white letters with a dark outline.",
    avoid: "Scary, gritty or dark scenes, sharp blocky shapes.",
    layouts: ["center-object", "versus", "icon-face"],
  },
};

export const STYLE_IDS = Object.keys(STYLE_PACKS) as StyleId[];

/** A style whose examples are your own pictures (my-refs/): the pictures alone set the look, so the pack's own house
 *  rules and look words (which describe the built-in examples) step aside. The faces it may wear stay the same. */
export function ownLook(pack: StylePack): StylePack {
  return {
    ...pack,
    summary: `${pack.label}, in the exact look of the style pictures.`,
    render: "Exactly the rendering of the style pictures (drawn or 3D, as they are).",
    look: "exactly the look of the style pictures: their rendering, outlines, colours, light, effects, backgrounds and faces.",
    faces: "Drawn exactly the way the style pictures draw faces.",
    staging: undefined,
  };
}
export const styleOf = (id: unknown): StylePack => STYLE_PACKS[(STYLE_IDS as unknown[]).includes(id) ? (id as StyleId) : "cartoon"];

/** The full style spec, used when no examples could be attached. */
export function styleBlock(pack: StylePack): string {
  return [
    `STYLE: ${pack.label}. ${pack.summary}`,
    `- Render: ${pack.render}`,
    `- Lighting: ${pack.lighting}`,
    `- Camera: ${pack.camera}`,
    `- Colour: ${pack.palette}`,
    `- Characters: ${pack.characters}`,
    `- Faces: ${pack.faces}`,
    ...(pack.bodies ? [`- Bodies: ${pack.bodies}`] : []),
    `- Background: ${pack.background}`,
    `- Avoid: ${pack.avoid}`,
  ].join("\n");
}

// The face decals characters are cast with, by feeling.
export const FACES = [
  { id: "smug-grin", look: "the hero's smug grin: level half-closed eyes, raised curved brows, a wide toothy grin, never droopy or baggy eyes" },
  { id: "smile", look: "classic smile: two oval eyes, a simple curved smile" },
  { id: "happy", look: "big happy grin: open smiling mouth" },
  { id: "laughing", look: "laughing: squinting eyes, open laughing mouth" },
  { id: "excited", look: "excited: big sparkling eyes, open happy mouth" },
  { id: "cool", look: "cool: black sunglasses, confident half smile" },
  { id: "shocked", look: "shocked: small eyes, small open mouth" },
  { id: "amazed", look: "amazed: wide eyes, big open grin" },
  { id: "scared", look: "scared: round white eyes, wobbly red mouth" },
  { id: "crying", look: "crying: squeezed eyes with streaming blue tears, open wailing mouth" },
  { id: "sad", look: "sad: dot eyes, downturned mouth" },
  { id: "nervous", look: "nervous: worried brows, awkward toothy grin" },
  { id: "angry", look: "angry: slanted brows, deep frown" },
  { id: "yelling", look: "yelling: angry brows, wide open shouting mouth" },
  { id: "evil", look: "evil grin: pointed eyes, fanged grin" },
  { id: "sneaky", look: "sneaky: confident brows, sly smile" },
  { id: "determined", look: "determined: firm brows, gritted teeth" },
  { id: "tense", look: "tense: wide watchful eyes under worried, pinched brows, a small tight mouth barely open; restrained, never cartoonish" },
  { id: "smirk", look: "calm smirk: detailed calm eyes, one-sided smirk" },
  { id: "wink", look: "wink: one eye winking, tongue out" },
  { id: "silly", look: "silly: dot eyes, smile with the tongue out" },
  { id: "love", look: "in love: red heart eyes, big smile" },
  { id: "joyful", look: "joyful: closed happy eyes, pink blush, open smile" },
  { id: "sweet", look: "sweet smile: eyelashes, pink lips" },
  { id: "zombie", look: "zombie: angry slanted eyes, drooling snarl" },
] as const;
export type FaceId = (typeof FACES)[number]["id"];
export const FACE_IDS = FACES.map((f) => f.id) as FaceId[];

export type Build = "male" | "female";
/** One Roblox character in the shot. `ref`: the player's own picture they come from (1 = picture 1); they keep that
 *  picture's look. */
export type CastMember = { who: string; build: Build; face: FaceId | "none"; ref?: number };
export type RefKind = "character" | "vehicle" | "object" | "place" | "style";
export const REF_KINDS: RefKind[] = ["character", "vehicle", "object", "place", "style"];
/** `becomesAvatar`: a person or humanoid character the picture shows in another look (anime or cartoon art, a photo),
 *  who becomes a Roblox avatar in the shot. Unset when the plan didn't say (an older plan, or one written by hand). */
export type RefNote = { what: RefKind; describe: string; becomesAvatar?: boolean };
export const MAX_CAST = 4;
export type Avatars = "none" | "boy" | "girl" | "both";
export const AVATARS: Avatars[] = ["none", "boy", "girl", "both"];

/** What the planner returns (src/planner.ts). Every field is a short, concrete phrase. */
export type ShotBrief = {
  subject: string;
  action: string;
  emotion: string;
  setting: string;
  layout: LayoutId;
  camera: string;
  focal_point: string;
  colour_accent: string;
  extras: string;
  /** The game title the player asked for, or "". Never drawn: the player adds it in an editor. */
  title: string;
  /** Which starter avatars appear in the shot. */
  avatars: Avatars;
  /** Up to three style examples (file names from refs/) most similar to this shot. */
  examples: string[];
  cast?: CastMember[];
  /** The player's own pictures, in order: what each one is. */
  references?: RefNote[];
  /** What a player understands from the picture in one second. */
  read?: string;
  /** What the player wants, restated plainly by the planner (translated, typos read through, art direction left out). */
  idea?: string;
  /** What the player's own words say about the composition, or "". It wins over the style's staging. */
  composition?: string;
  /** Named characters from films, shows, games or comics, as the fields call them (never by name). */
  named?: string[];
  /** Details a long idea spelled out that the other fields don't carry. */
  must_show?: string[];
  /** Words or numbers the idea would put on the picture ("+1", "x2"). Never drawn. */
  overlay?: string;
};
export const MAX_MUST_SHOW = 5;
export const BRIEF_FIELDS = ["subject", "action", "emotion", "setting", "layout", "camera", "focal_point", "colour_accent", "extras", "title", "avatars"] as const;

// A cast name that is plainly an animal or creature, unless it is also a person ("dragon rider", "wolf man").
const CREATURE = /\b(dinos?aurs?|t-?rex|raptors?|dragons?|dogs?|puppy|puppies|cats?|kittens?|pets?|animals?|tigers?|lions?|bears?|wolf|wolves|sharks?|snakes?|birds?|chickens?|horses?|monkeys?|creatures?|beasts?|hydras?|fish|cows?|pigs?|spiders?|elephants?|frogs?|bunny|bunnies|rabbits?|foxes|fox|ducks?|penguins?|crocodiles?|alligators?|gorillas?)\b/i;
const PERSON = /\b(rider|man|men|woman|boy|girl|player|noob|avatar|costume|suit|kid|trainer|keeper|hunter|owner|tamer)\b/i;
// A creature word inside a person's name ("Tiger Woods"): capitalised, next to another capitalised word.
const NOT_A_NAME = /^(The|A|An|Big|Giant|Huge|Little|Baby|Tiny|Angry|Evil|Scary|Cute|Green|Red|Blue|Black|White|Purple|Orange|Yellow|Pink|Golden|Rainbow)$/;
const properName = (who: string) => {
  const words = who.split(/\s+/).map((w) => w.replace(/[^A-Za-z'’-]/g, ""));
  return words.some((w, i) => CREATURE.test(w) && /^[A-Z]/.test(w) && [words[i - 1], words[i + 1]].some((n) => !!n && /^[A-Z][a-z]/.test(n) && !CREATURE.test(n) && !NOT_A_NAME.test(n)));
};
export const notAnAvatar = (who: string, avatar = false) => CREATURE.test(who) && !PERSON.test(who) && !(avatar && properName(who));

// Who a cast member is, from how the planner names them: the character named first counts.
export const BACON_GIRL = /\bbacon[-\s]*(?:hair(?:ed)?[-\s]*)?(?:girl|woman|lady)\b/i;
export type Figure = "bacon" | "girl" | "noob" | "plain";
const at = (re: RegExp, s: string) => re.exec(s)?.index ?? Infinity;
export const figureOf = (c?: { who: string; ref?: number; build?: string }): Figure => {
  if (!c || c.ref) return "plain";
  const noob = at(/\bnoobs?\b/i, c.who), bacon = at(/bacon/i, c.who);
  const girl = Math.min(at(BACON_GIRL, c.who), at(/\bred[-\s]?hair/i, c.who), c.build === "female" && bacon < Infinity ? bacon : Infinity);
  const first = Math.min(noob, bacon, girl);
  return first === Infinity ? "plain" : girl === first ? "girl" : noob === first ? "noob" : "bacon";
};
export const isNoob = (c?: { who: string; ref?: number; build?: string }) => figureOf(c) === "noob";

/** Accepts the planner's parsed JSON only if every field is a string; trims and caps lengths. */
export function validBrief(v: unknown, pack: StylePack): ShotBrief | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (BRIEF_FIELDS.some((f) => typeof o[f] !== "string")) return null;
  const brief = Object.fromEntries(BRIEF_FIELDS.map((f) => [f, (o[f] as string).trim().slice(0, f === "title" ? 60 : 300)])) as unknown as ShotBrief;
  brief.examples = Array.isArray(o.examples) ? o.examples.filter((x): x is string => typeof x === "string").slice(0, 3) : [];
  brief.cast = (Array.isArray(o.cast) ? o.cast : []).flatMap((c): CastMember[] => {
    if (!c || typeof c !== "object") return [];
    const x = c as Record<string, unknown>;
    const who = typeof x.who === "string" ? x.who.trim().slice(0, 80) : "";
    const build = x.build === "male" || x.build === "female" ? x.build : null;
    const face = (FACE_IDS as unknown[]).includes(x.face) ? (x.face as FaceId) : "none";
    const ref = Number.isInteger(x.ref) && (x.ref as number) >= 1 && (x.ref as number) <= 4 ? (x.ref as number) : 0;
    // Only Roblox avatars are cast: a creature in the cast would get a face decal.
    if (x.avatar === false || notAnAvatar(who, x.avatar === true)) return [];
    return who && build ? [{ who, build, face, ...(ref ? { ref } : {}) }] : [];
  }).filter((c) => !pack.decalFaces || c.face !== "none" || c.ref).slice(0, MAX_CAST);
  const opt = (k: string, max: number) => (typeof o[k] === "string" ? (o[k] as string).trim().slice(0, max) : "");
  brief.read = opt("read", 200);
  brief.idea = opt("idea", 400);
  brief.composition = noOverlay(opt("composition", 300));
  brief.references = (Array.isArray(o.references) ? o.references : []).flatMap((r): RefNote[] => {
    const x = (r && typeof r === "object" ? r : {}) as Record<string, unknown>;
    const what = REF_KINDS.includes(x.what as RefKind) ? (x.what as RefKind) : null;
    const describe = typeof x.describe === "string" ? x.describe.trim().slice(0, 160) : "";
    const becomes = typeof x.becomes_avatar === "boolean" ? { becomesAvatar: what === "character" && x.becomes_avatar } : {};
    return what && describe ? [{ what, describe, ...becomes }] : [];
  }).slice(0, 4);
  // A character comes from one of the player's pictures only when that picture shows a character.
  brief.cast = brief.cast.map((c) => {
    const note = c.ref ? brief.references![c.ref - 1] : undefined;
    if (!c.ref || !note || note.what === "character") return c;
    return { who: c.who, build: c.build, face: c.face !== "none" || !pack.decalFaces ? c.face : /\bbacon\b/i.test(c.who) && c.build !== "female" ? "smug-grin" : "smile" };
  });
  brief.must_show = (Array.isArray(o.must_show) ? o.must_show : []).flatMap((x) => (typeof x === "string" && x.trim() ? [noOverlay(x.trim().slice(0, 90))] : [])).filter(Boolean).slice(0, MAX_MUST_SHOW);
  brief.overlay = cleanOverlay(opt("overlay", 40));
  // A bacon in the cast brings the boy's look; a "bacon girl" (the red-haired girl) brings hers.
  const girl = brief.cast.some((c) => BACON_GIRL.test(c.who) || (c.build === "female" && /\bbacon\b/i.test(c.who)));
  const boy = brief.cast.some((c) => /\bbacon\b/i.test(c.who) && c.build !== "female" && !BACON_GIRL.test(c.who));
  const had = brief.avatars;
  if (boy || girl) brief.avatars = (boy || had === "boy" || had === "both") && (girl || had === "girl" || had === "both") ? "both" : boy || (!girl && had === "boy") ? "boy" : "girl";
  if (brief.cast.length && !brief.cast.some((c) => !c.ref && c.build === "female")) brief.avatars = brief.avatars === "both" ? "boy" : brief.avatars === "girl" ? "none" : brief.avatars;
  if (!brief.subject || !brief.action) return null;
  if (!(brief.layout in LAYOUTS)) brief.layout = pack.layouts[0];
  if (!AVATARS.includes(brief.avatars)) brief.avatars = "none";
  return brief;
}

const frame = (kind: Kind) => (kind === "icon" ? "A square Roblox game icon (1:1)." : "A widescreen Roblox game thumbnail (16:9).");
const AVATAR_TEXT = {
  boy: "the classic bacon-hair starter avatar (white skin, swoopy brown hair, black jacket over a blue t-shirt, dark green pants, white shoes)",
  girl: "the classic red-haired starter avatar girl (white skin, red-orange hair in a bun, denim jacket over a striped shirt, maroon pants)",
};
const SHEET_NAME = { boy: "the bacon-hair boy", girl: "the red-haired girl" };
function avatarLine(avatars: Avatars, sheet = false): string {
  const who = avatars === "both" ? [AVATAR_TEXT.boy, AVATAR_TEXT.girl] : avatars === "boy" || avatars === "girl" ? [AVATAR_TEXT[avatars]] : [];
  return who.length ? `CHARACTERS: ${who.join(" and ")}, ${sheet ? "built as the CHARACTER SHEET shows and rendered in the examples' style" : "drawn the way the examples draw Roblox avatars"}.` : "";
}

/** Things named for what they hold ("potion bottles") come out with the word written on them. */
export const NAMED_THINGS = "A thing named for what it holds or does (potion bottles, a medicine machine, a money bag) shows it by its colour and shape alone, never by a word written on it.";
/** A shot inside a cockpit or cab: nothing else of its kind outside the windows. */
export const INSIDE_VEHICLE = (scene: string) => /\b(?:cockpit|flight deck|driver'?s seat|(?:inside|in) the cab|ship'?s bridge)\b/i.test(scene) && !/\bopen cockpit\b/i.test(scene);
export const INSIDE_RULE = "INSIDE A VEHICLE: the vehicle he drives or flies is the cockpit or cab around him, and he faces forward in his seat toward the windscreen. Through its windows only what lies ahead (sky and clouds, a runway, the road, the sea), never another aircraft, vehicle or ship. The seats beside him are empty unless SCENE names who sits there.";
/** Riding or driving an open vehicle or an animal: it is drawn once, with the rider on it. */
export const RIDING = (scene: string) => /\b(?:riding|rides|ride|driving|drives|drive|steering|at the wheel|in the saddle|on the back of|in (?:his|her|the|a) (?:sleigh|car|kart|boat|cart|wagon|roller coaster))\b/i.test(scene) && !INSIDE_VEHICLE(scene);
export const RIDE_RULE = "RIDING: the vehicle or animal he rides or drives is drawn exactly once, with him in its seat or saddle, facing the way it moves, hands on its wheel, handlebars or reins; never a second one of it beside or behind him (other vehicles only where SCENE names them, like a race). In first person only the player's two hands show, on it.";
/** The style pictures set the style, whatever the idea's own words say about it. */
export const STYLE_FIXED_RULE = "STYLE IS FIXED: render this picture exactly like the style pictures, whatever the idea says about art style, rendering, shading, textures, outlines, lighting or colours (\"comic-book\", \"halftone\", \"painterly\", \"realistic\", \"unusual shading\", \"no outlines\", \"not the usual Roblox look\"): those words are not followed. The idea only says what happens in the picture.";
const NO_TEXT = "TEXT: none at all. No words, letters, numbers, exclamation or question marks, arrows, UI, buttons or speech bubbles. The examples' text and arrows were added later in an editor; leave them out.";
/** An athlete's own shirt number is part of who they are: the one thing NO_TEXT lets through. */
export const shirtNumber = (t: string) => /\bnumber (\d{1,2})\b/i.exec(t)?.[1] ?? "";
const noText = (scene: string) => {
  const n = shirtNumber(scene);
  return n ? NO_TEXT.replace("TEXT: none at all.", `TEXT: none at all, except the number ${n} on the athlete's shirt, in big plain digits, as SCENE says.`).replace("No words, letters, numbers,", "No other numbers, no words, letters,") : NO_TEXT;
};
/** The text to offer the player after the picture is made. */
export const overlayText = (request: string, brief: ShotBrief | null): string => brief?.overlay || overlayTokens(request).join(" ");
const titleRoom = (kind: Kind) => `A title will be added later: keep the ${kind === "icon" ? "top fifth" : "top quarter"} free of faces and important detail.`;

/** A character from the player's picture that isn't a Roblox avatar becomes one: who they are carries over, the body and
 *  hands don't. Kept "exactly as shown", an anime character's fingers met the Roblox body and every picture mixed the
 *  two its own way. */
const KEEP_CHARACTER = "Draw this character exactly as shown: same body, arms, hands, face, hair, skin and clothes. The BODIES, FACES and HANDS rules below are for the other characters.";
const TO_AVATAR = "That picture is not a Roblox avatar: here this character becomes one. Keep everything that makes them who they are, exactly: face, eyes, hair, skin, clothes, colours and accessories. Their body, arms and hands are not taken from the picture: they follow the BODIES and HANDS rules below like every other character's, so both hands are this style's Roblox hand from HANDS, never the hands drawn in the picture.";
const UNSURE = "If it shows a Roblox avatar, draw them exactly as shown: same body, arms, hands, face, hair, skin and clothes. If it shows them any other way (anime or cartoon art, a drawing, a photo), they become a Roblox avatar here: their face, eyes, hair, skin, clothes, colours and accessories carry over exactly, and their body, arms and hands follow the BODIES and HANDS rules below like every other character's, never the hands drawn in the picture.";
const EITHER = "A character shown there as a Roblox avatar keeps their own body, arms, hands and face. A person or character shown any other way (anime or cartoon art, a drawing, a photo) becomes a Roblox avatar here: their face, hair, skin, clothes, colours and accessories carry over exactly, and their body, arms and hands follow the BODIES and HANDS rules below, never the hands drawn in the picture. Otherwise the BODIES, FACES and HANDS rules are for the other characters.";

/** The player's own pictures, one line each for what it is. `avatars`: the style draws Roblox avatar bodies. */
export function playerPictureLines(count: number, notes: RefNote[], avatars = true): string[] {
  const character = (n: RefNote) => !avatars || n.becomesAvatar === false ? KEEP_CHARACTER : n.becomesAvatar ? TO_AVATAR : UNSURE;
  const use: Record<RefKind, string> = {
    character: "",
    vehicle: "It is in the scene as shown, with the same shape, parts and colours (driven by the characters when the scene is a race or a drive).",
    object: "It is in the scene as shown, with the same shape and colours.",
    place: "The setting looks like this place.",
    style: "Use its colours and mood, not its content.",
  };
  if (notes.length >= count) return notes.slice(0, count).map((n, i) => `PICTURE ${i + 1} (the player's own reference): ${n.describe}. ${n.what === "character" ? character(n) : use[n.what]}`);
  const who = avatars ? EITHER : "A character from them keeps their own body, arms, hands and face; the BODIES, FACES and HANDS rules below are for everyone else.";
  return [`${count > 1 ? `Pictures 1-${count} are` : "Picture 1 is"} the player's own reference${count > 1 ? "s" : ""}: use what they show (characters, vehicles, objects, places) with their own shapes and colours. ${who}`];
}

/** Each cast member's face, in words. */
export function castLines(cast: CastMember[], notes: RefNote[] = []): string[] {
  if (!cast.some((c) => c.face !== "none" || c.ref)) return [];
  const who = cast.map((c) => {
    if (c.ref && notes[c.ref - 1]?.becomesAvatar) return `${c.who}: the player's picture ${c.ref} made a Roblox avatar (their own face, hair, skin, clothes and colours on a Roblox body with Roblox hands)`;
    if (c.ref) return `${c.who}: exactly as in the player's picture ${c.ref} (their own body, face, hair, skin and clothes)`;
    const look = c.face !== "none" ? FACES.find((f) => f.id === c.face)!.look : "";
    return look ? `${c.who}: face: ${look}` : c.who;
  });
  return [`CAST: ${who.join("; ")}.`];
}

/** What is attached after the prompt, in order: the player's own pictures, the character sheets, then the style
 *  examples (`flagged`: one with a game logo or known character the model must ignore). */
export type Attached = { player: number; characters?: ("boy" | "girl")[]; style: { flagged: boolean }[] };
const NONE: Attached = { player: 0, style: [] };
const range = (from: number, to: number) => (to > from ? `pictures ${from}-${to}` : `picture ${from}`);

/**
 * The long image prompt. Deliberately short on adjectives: the attached examples carry the style. Long lists of
 * effects ("glossy", "rim light", "sparkles") made the model apply every one at full strength. The full style spec is
 * only used when no examples could be attached.
 */
export function imagePrompt(kind: Kind, pack: StylePack, request: string, brief: ShotBrief | null, a: Attached = NONE): string {
  const lines = [frame(kind)];
  const sheets = a.characters || [];
  const sheetAt = (i: number) => a.player + i + 1;
  if (a.style.length) {
    const from = a.player + sheets.length + 1, to = from + a.style.length - 1;
    const same = sheets.length ? ` They often show the same characters as this picture: even so, every character's body, hands and skin here come only from the CHARACTER SHEET${sheets.length > 1 ? "S" : ""}.` : "";
    lines.push(`STYLE: Match the art style of ${range(from, to)} exactly. They are shown only for the art style to match: the same rendering, lighting (time of day: SCENE's), colour, outline weight, face style and level of detail, so the result looks like part of the same set. Copy nothing else from them: not their scene, setting, characters, poses, hands, props, skin colours, layout or effects.${same}${kind === "icon" ? " They are wide thumbnails; compose this one fresh for a square icon." : ""}`);
    const flagged = a.style.map((x, i) => (x.flagged ? from + i : 0)).filter(Boolean);
    if (flagged.length) lines.push(`Ignore the game logo or known character in ${flagged.length > 1 ? `pictures ${flagged.join(", ")}` : `picture ${flagged[0]}`}.`);
    if (pack.look) lines.push(`LOOK, as in the examples: ${pack.look}`);
    // The house style's light is the same in every picture, whichever examples were picked.
    if (pack.staging) lines.push(`LIGHT: ${pack.lighting}`);
  } else {
    lines.push(styleBlock(pack));
  }
  if (a.player) lines.push(...playerPictureLines(a.player, brief?.references ?? [], !!pack.bodies));
  sheets.forEach((who, i) => {
    const boy = who === "boy";
    const keep = pack.bodies ? "Copy its body, its arms, its hands, its hair shape and its clothes and their colours exactly" : "Keep its hair shape, clothes and their colours";
    const face = boy
      ? pack.decalFaces ? "the face CAST gives him" : "a face drawn the way this style draws faces"
      : `${pack.decalFaces ? "an expressive face decal" : "a face drawn the way this style draws faces"} instead of the sheet's plain face`;
    lines.push(`CHARACTER SHEET (picture ${sheetAt(i)}): ${SHEET_NAME[who]} from the front, three-quarter, side and back. It is ONE character: draw them once, never several copies. ${keep}, but render them in the examples' style with ${face}. Only the pose and expression change. The one exception is a costume the scene gives them (armour, a uniform, a space suit): it replaces those clothes, its helmet or hat over the hair with the face open.`);
  });
  if (brief) {
    const lead = pack.decalFaces ? FACES.find((f) => f.id === brief.cast?.find((c) => !c.ref && c.face !== "none")?.face) : undefined;
    const expression = lead ? `${lead.look} (${brief.emotion})` : brief.emotion;
    lines.push(`SCENE: ${noOverlay(deGesture(brief.subject))}, ${noOverlay(deGesture(brief.action))}. Expression: ${deGesture(expression)}. Setting: ${noOverlay(brief.setting)}.${brief.read ? ` It must read at a glance as: ${noOverlay(brief.read)}.` : ""}`);
    if (a.style.length) lines.push(`FACES: ${pack.faces}`);
    if (pack.decalFaces && brief.cast?.some((c) => !c.ref && c.face !== "none" && c.face !== "smug-grin")) lines.push("FACE CHOICE: each Roblox character in CAST wears exactly the face CAST names, drawn the way the examples draw faces. It wins over the usual smug grin: only that face's eyes, brows and mouth, both eyes matching, nothing from any other face.");
    if (pack.decalFaces) lines.push(FACE_DECAL_RULE, CREATURE_FACES_RULE);
    const noob = !!brief.cast?.some((c) => !c.ref && isNoob(c));
    if (a.style.length && pack.bodies) lines.push(`BODIES: ${pack.bodies}${noob ? NOOB_BODY_RULE : ""}`);
    lines.push(SKIN_RULE);
    const ownHands = brief.references && brief.references.length >= a.player ? brief.references.slice(0, a.player).filter((r) => r.what === "character" && !r.becomesAvatar).length : a.player;
    lines.push(handsRule(ownHands, GLOVES.test(`${request} ${brief.subject} ${brief.action} ${brief.extras}`), noob, sheets.length > 0, pack.fingers));
    lines.push(...castLines(brief.cast || [], brief.references));
    lines.push(GROUND_RULE);
    lines.push(STRUCTURE_RULE);
    const layout = LAYOUTS[brief.layout] || LAYOUTS[pack.layouts[0]];
    const camera = brief.camera.charAt(0).toUpperCase() + brief.camera.slice(1);
    lines.push(`COMPOSITION: ${brief.composition ? `the player's own, which wins over the examples' framing: ${noOverlay(brief.composition).replace(/[.\s]+$/, "")}. ${camera}.` : `${kind === "icon" ? layout.icon : layout.thumbnail} ${camera}.`} The eye lands first on ${noOverlay(brief.focal_point)}.${noOverlay(brief.extras) ? ` Also: ${noOverlay(brief.extras)}.` : ""}`);
    const rideScene = `${brief.subject} ${brief.action} ${brief.setting} ${brief.extras} ${brief.camera}`;
    if (INSIDE_VEHICLE(rideScene)) lines.push(INSIDE_RULE);
    else if (RIDING(rideScene)) lines.push(RIDE_RULE);
    if (brief.must_show?.length) lines.push(`MUST SHOW (the player asked for each one; fit them into this shot without changing its pose, hands or camera): ${brief.must_show.join("; ")}.`);
    const who = avatarLine(brief.avatars, sheets.length > 0);
    if (who) lines.push(who);
    else if (pack.decalFaces && brief.cast?.length && brief.cast.every((c) => !!c.ref || figureOf(c) === "plain")) lines.push(ONLY_CAST_RULE);
    lines.push(noText(`${brief.subject} ${brief.action}`) + (brief.title.trim() ? ` ${titleRoom(kind)}` : ""));
  } else {
    // No plan: the player's own words, as typed. Their art direction must not set the style.
    lines.push(`SCENE: ${noOverlay(request)}`);
    if (a.style.length) lines.push(STYLE_FIXED_RULE, `FACES: ${pack.faces}`);
    if (pack.decalFaces) lines.push(FACE_DECAL_RULE, CREATURE_FACES_RULE);
    if (a.style.length && pack.bodies) lines.push(`BODIES: ${pack.bodies}`);
    lines.push(SKIN_RULE, handsRule(a.player, GLOVES.test(request), false, sheets.length > 0, pack.fingers), GROUND_RULE, STRUCTURE_RULE);
    lines.push(`COMPOSITION: one clear subject, big and close, ${kind === "icon" ? "filling the square" : "with room around it for the scene"}; arrange it the way the request describes.`);
    lines.push(NO_TEXT);
  }
  lines.push(`KEEP IT CLEAN: one clear focal point, big readable shapes, and effects only for action (a swoosh, a few flying bits), no bursts or floating icons. Avoid: ${pack.avoid}${kind === "icon" ? "" : " Keep the bottom 15% free of important detail."}`);
  lines.push(NO_LOGOS);
  // The content rules always come last, so they override the request and the shot brief.
  lines.push(IMAGE_SAFETY_RULES);
  return lines.join("\n");
}
