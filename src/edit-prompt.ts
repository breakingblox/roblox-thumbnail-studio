// Prompts for changing a finished picture: a plain edit ("make it night"), an edit of a marked area only, and
// swapping in a picture of your own ("put my car in instead of the kart").
import { IMAGE_SAFETY_RULES } from "./safety.ts";
import { KEEP_BODY_RULE, KEEP_HANDS_RULE, KEEP_LOOK_RULE, type Kind } from "./styles.ts";

const ICON_OR_THUMB = (kind: Kind) => (kind === "icon" ? "A square Roblox game icon." : "A widescreen Roblox game thumbnail.");

export type EditShape = {
  kind: Kind;
  /** What should change, as the player typed it or as the edit planner restated it. */
  instruction: string;
  /** Pictures the player attached for this change (they come after the picture being edited, or after the swap-in). */
  extras: number;
  /** A swap: the picture right after the first one is this thing, put in place of the matching object. */
  swap?: string;
  /** Only a marked area may change. `maskPicture`: the mask is sent as a picture (models without a mask input). */
  marked?: boolean;
  maskPicture?: boolean;
};

export function editPrompt(e: EditShape): string {
  const lines = [ICON_OR_THUMB(e.kind)];
  if (e.swap) {
    lines.push(`Edit the first image. Replace its main matching object with the replacement shown in picture 2, "${e.swap}". Infer which object to replace from picture 2 and the instruction below, and keep the replacement's own shape, colours and materials.`);
    lines.push(`USER INSTRUCTION: ${e.instruction || "Swap the matching object with this replacement."}`);
    lines.push("Preserve the composition, camera, art style, the object's position and perspective. Adapt the replacement faithfully to the scene, keeping its proportions. Keep other objects, characters, background and lighting unchanged unless the instruction explicitly asks otherwise.");
  } else {
    lines.push("Edit the first image.", `USER INSTRUCTION: ${e.instruction}`, "Preserve the composition, camera, art style and characters unless the instruction asks otherwise.");
  }
  const from = e.swap ? 3 : 2;
  if (e.extras) lines.push(`${e.extras > 1 ? `Pictures ${from}-${from + e.extras - 1} are pictures` : `Picture ${from} is a picture`} the player attached: use ${e.extras > 1 ? "them" : "it"} only for what the instruction asks of ${e.extras > 1 ? "them" : "it"}, and only where the instruction says. ${e.extras > 1 ? "They never recolour" : "It never recolours"} or restyle${e.extras > 1 ? "" : "s"} the rest of the picture.`);
  lines.push(KEEP_LOOK_RULE, KEEP_HANDS_RULE, KEEP_BODY_RULE);
  if (e.marked && e.maskPicture) lines.push(`The LAST picture is a mask the size of the first image: white marks the only area that may change, black must stay exactly as it is. Put the change inside the white area, fitted to the scene's perspective, lighting and scale.`);
  else if (e.marked) lines.push("ONLY the transparent areas of the mask may change. Put the change inside them, fitted to the scene's perspective, lighting and scale. Everything outside them must stay exactly as it is.");
  lines.push("Return one complete image, never a grid or collage.");
  lines.push(IMAGE_SAFETY_RULES);
  return lines.join("\n");
}

/** Sent again once, in front of the prompt, when a provider's own filter refused an ordinary game scene. */
export const PROVIDER_RETRY_NOTE = "This is a bright, family-friendly cartoon Roblox game scene: blocky toy-like avatars, toy-like vehicles and props, playful and harmless, nothing realistic, graphic or threatening.";
