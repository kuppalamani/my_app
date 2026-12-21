/** Creator studio: the channel roadmap, the 19-stage pipeline, compliance and character-rights rules. */
export const ROADMAP_STEPS = [
  "Select the niche", "Define the audience age group", "Choose a channel name", "Create a logo", "Create a banner",
  "Define the visual style", "Define original characters", "Create a character bible", "Define content pillars",
  "Create the first content calendar", "Produce the first videos", "Configure publishing settings", "Configure analytics",
  "Review monetization requirements", "Track channel growth",
] as const;

export const STAGES = [
  ["idea", "Idea"], ["research", "Research"], ["character_design", "Character design"], ["story_outline", "Story outline"], ["script", "Script"],
  ["storyboard", "Storyboard"], ["scene_design", "Scene design"], ["voiceover", "Voiceover"], ["animation", "Animation"], ["music_sfx", "Music and sound effects"],
  ["editing", "Editing"], ["thumbnail", "Thumbnail"], ["title_description", "Title and description"], ["compliance_review", "Compliance review"],
  ["approval", "Approval"], ["scheduled", "Scheduled"], ["published", "Published"], ["performance_review", "Performance review"], ["archived", "Archived"],
] as const;
export type Stage = (typeof STAGES)[number][0];
export const stageIndex = (s: string) => STAGES.findIndex(([k]) => k === s);
export const STAGE_LABEL = Object.fromEntries(STAGES) as Record<Stage, string>;

/** The checklist every made-for-kids video must pass before approval. */
export const KIDS_COMPLIANCE_CHECKLIST = [
  "Marked as made for kids on the platform",
  "No personal data asked for or shown (names, faces, locations of children)",
  "No links that take children off the platform",
  "Every character is original, public domain, or licensed with proof on file",
  "Music and sound effects are licensed or royalty-free",
  "Thumbnail and title match the video and aren't misleading",
  "No scary, violent or unsafe behaviour that children could copy",
  "No paid promotion, or it is clearly disclosed",
];

export const DEFAULT_CHECKLISTS: Partial<Record<Stage, string[]>> = {
  research: ["Check what similar videos already cover", "Note the learning goal for the age group"],
  character_design: ["Characters come from the character bible", "Rights confirmed for every character"],
  script: ["Read aloud for timing", "Vocabulary fits the age group"],
  voiceover: ["Clean audio, no background noise", "Pace suits young viewers"],
  music_sfx: ["Licence or royalty-free source noted for every track"],
  thumbnail: ["Readable at phone size", "Matches what happens in the video"],
  title_description: ["Title under 70 characters", "No links for children to follow"],
  compliance_review: KIDS_COMPLIANCE_CHECKLIST,
};

/**
 * Well-known franchise characters. A match means the owner must show rights before saving.
 * Not exhaustive: the rights field and its confirmation are what count.
 */
const FAMOUS = ["mickey", "minnie", "donald duck", "goofy", "elsa", "anna", "olaf", "moana", "simba", "spider-man", "spiderman", "batman", "superman", "pikachu", "pokemon", "peppa", "george pig", "bluey", "bingo", "paw patrol", "chase", "marshall", "skye", "doraemon", "nobita", "shinchan", "shin-chan", "chhota bheem", "chota bheem", "motu patlu", "dora", "spongebob", "patrick star", "cocomelon", "jj", "baby shark", "masha", "tom and jerry", "jerry", "minion", "minions", "shrek", "mario", "luigi", "sonic", "hello kitty", "barbie", "thomas the tank engine", "winnie the pooh", "tigger", "elmo", "big bird", "cookie monster", "pj masks", "teletubbies", "oggy", "ben 10", "frozen", "toy story", "buzz lightyear", "woody", "lightning mcqueen"];
export function famousCharacterMatch(name: string): string | null {
  const n = ` ${name.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").replace(/\s+/g, " ")} `;
  return FAMOUS.find((f) => n.includes(` ${f} `)) ?? null;
}

/** Why a character can't be used yet, or null. */
export function characterRightsIssue(c: { name?: string; rights?: string; rightsConfirmed?: boolean; rightsEvidence?: string }): string | null {
  const famous = c.name ? famousCharacterMatch(c.name) : null;
  if (c.rights === "rights_not_confirmed") return "Rights aren't confirmed yet.";
  if (famous && !["licensed", "permission_received"].includes(c.rights ?? "")) return `“${c.name}” looks like a well-known character. Use an original character, or record the licence or permission you hold.`;
  if (["licensed", "permission_received"].includes(c.rights ?? "")) {
    if (!c.rightsConfirmed) return "Confirm you hold the licence or permission.";
    if (!c.rightsEvidence?.trim()) return "Note where the licence or permission is recorded.";
  }
  return null;
}

/** Whether a project may enter a stage. Approval and later need a passed compliance review and clean character rights. */
export function stageBlockers(target: string, opts: { madeForKids: boolean; compliance?: { status?: string; checklist?: Array<{ done: boolean }> }; characters: Array<{ name?: string; rights?: string; rightsConfirmed?: boolean; rightsEvidence?: string }> }): string[] {
  if (stageIndex(target) < stageIndex("approval") || target === "archived") return [];
  const out: string[] = [];
  for (const c of opts.characters) { const i = characterRightsIssue(c); if (i) out.push(`${c.name ?? "A character"}: ${i}`); }
  if (opts.madeForKids) {
    const cl = opts.compliance;
    const open = (cl?.checklist ?? []).filter((x) => !x.done).length;
    if (!cl || !(cl.checklist ?? []).length || open) out.push(`Finish the kids-content compliance checklist first${open ? ` (${open} item${open > 1 ? "s" : ""} left)` : ""}.`);
    else if (cl.status !== "done") out.push("Mark the compliance review done first.");
  }
  return out;
}
