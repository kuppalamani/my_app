/** Social studio rules shared by the API and the editor. Limits are each platform's published maximums. */
export const PLATFORM = {
  linkedin: { label: "LinkedIn", captionMax: 3000, hashtagMax: 30, hashtagTip: 5, url: "https://www.linkedin.com/feed/" },
  instagram: { label: "Instagram", captionMax: 2200, hashtagMax: 30, hashtagTip: 10, url: "https://www.instagram.com/" },
  instagram_reels: { label: "Instagram Reels", captionMax: 2200, hashtagMax: 30, hashtagTip: 10, url: "https://www.instagram.com/" },
  youtube: { label: "YouTube", captionMax: 5000, hashtagMax: 15, hashtagTip: 3, url: "https://studio.youtube.com/" },
  youtube_shorts: { label: "YouTube Shorts", captionMax: 5000, hashtagMax: 15, hashtagTip: 3, url: "https://studio.youtube.com/" },
} as const;
export type Platform = keyof typeof PLATFORM;

export const POST_STATUSES = ["idea", "draft", "review", "approved", "scheduled", "publishing", "published", "failed", "archived"] as const;

export const PILLARS: Record<string, string[]> = {
  cloud_devops: ["Cloud Operations tips", "AWS services", "Incident-response lessons", "SRE concepts", "Monitoring and observability", "DevOps tools", "Terraform lessons", "Docker lessons", "Kubernetes lessons", "FinOps recommendations", "Career-learning updates", "Project case studies", "Interview lessons", "Architecture diagrams"],
  lifestyle: ["Daily routine", "Learning journey", "Career development", "Work-life balance", "Productivity", "Personal achievements", "Travel and lifestyle", "Motivation"],
  devops_memes: ["On-call", "Production incidents", "AWS bills", "Deployment failures", "Kubernetes", "Docker", "Terraform", "Monitoring alerts", "Log investigations", "DNS", "IAM permissions", "Cache issues", "Database problems", "Scheduler failures", "Customer-support situations"],
  kids_brand: ["New episode", "Behind the scenes", "Character intro", "Learning moment", "Song or rhyme"],
};

/** Normalises "#AWS, devops  #SRE" into ["AWS", "devops", "SRE"]. */
export function parseHashtags(s: string): string[] {
  return [...new Set(s.split(/[\s,]+/).map((t) => t.replace(/^#+/, "").trim()).filter((t) => /^[\p{L}\p{N}_]{1,60}$/u.test(t)))];
}

export interface PostCheck { level: "error" | "warn"; message: string }
/** Problems with a post. Errors block saving; warnings are advice. */
export function checkPost(p: { platform?: string; caption?: string; hashtags?: string[]; status?: string; scheduledAt?: string; postType?: string; accountId?: string; publishedAt?: string }, now = new Date()): PostCheck[] {
  const out: PostCheck[] = [];
  const pl = PLATFORM[p.platform as Platform];
  if (!pl) return [{ level: "error", message: "Pick a platform." }];
  const cap = p.caption ?? "";
  const tags = p.hashtags ?? [];
  const full = cap.length + tags.reduce((a, t) => a + t.length + 2, 0);
  if (full > pl.captionMax) out.push({ level: "error", message: `${pl.label} allows ${pl.captionMax.toLocaleString("en-US")} characters; this is ${full.toLocaleString("en-US")} with hashtags.` });
  if (tags.length > pl.hashtagMax) out.push({ level: "error", message: `${pl.label} allows at most ${pl.hashtagMax} hashtags.` });
  else if (tags.length > pl.hashtagTip) out.push({ level: "warn", message: `${tags.length} hashtags. Around ${pl.hashtagTip} focused ones usually read better on ${pl.label}.` });
  const ready = ["review", "approved", "scheduled", "publishing", "published"].includes(p.status ?? "");
  if (ready && !cap.trim()) out.push({ level: "error", message: "Write the caption before moving past draft." });
  if (ready && !p.accountId) out.push({ level: "error", message: "Choose which account this goes to." });
  if (p.status === "scheduled") {
    if (!p.scheduledAt) out.push({ level: "error", message: "Pick a date and time to schedule it." });
    else if (new Date(p.scheduledAt) < now) out.push({ level: "warn", message: "The scheduled time is in the past." });
  }
  if (p.status === "published" && !p.publishedAt) out.push({ level: "error", message: "Published posts need the time they went out." });
  if (["image", "carousel", "reel", "short", "video", "meme"].includes(p.postType ?? "") && !["idea", "draft"].includes(p.status ?? "idea"))
    out.push({ level: "warn", message: "This post type needs media. Attach it on the platform when you publish." });
  return out;
}
