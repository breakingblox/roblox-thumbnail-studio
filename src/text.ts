// Text that belongs ON TOP of a thumbnail, never inside it.
//
// Generated pictures never contain text (the prompts forbid it): image models misspell words and draw them blurry.
// Titles, "+1", "x2" and prices are added afterwards in any editor, where they stay sharp. So text a player's idea
// carries ("+1 Escape the Tsunami", "x2 coins") is taken out of what the image model reads, and the studio tells the
// player which words to add.

/** The longest idea the studio reads. */
export const PROMPT_MAX = 2000;

/** "+1", "x2", "+100K", "2x": the plainest on-picture text in a player's words. Words alone are never taken (a game's
 *  name is not a request for text). */
const OVERLAY_TOKEN = /(?<![\w.])(?:[+＋]\s?\d[\d,.]*\s?[kmb%]?|[x×]\s?\d[\d,.]*|\d[\d,.]*\s?[x×])(?![\w.])/gi;

export const overlayTokens = (t: string): string[] =>
  [...new Set((t.match(OVERLAY_TOKEN) || []).map((m) => m.replace(/\s+/g, "").replace("＋", "+")))].slice(0, 3);

/** A planner's overlay as plain short text (one line, no markup). */
export const cleanOverlay = (t: string): string =>
  t.replace(/[\r\n*_`"“”<>]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, 40);

/** Words for the image model with that text taken out, so "+1" is never there to be drawn. */
export const noOverlay = (t: string): string =>
  t.replace(OVERLAY_TOKEN, " ").replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/,(?:\s*,)+/g, ",").trim();
