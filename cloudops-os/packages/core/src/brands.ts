/**
 * Two content brands that never mix: a kids entertainment brand and a cloud engineering brand.
 * Each content item belongs to exactly one, and its platforms and categories must come from
 * that brand's own lists.
 */
export const BRANDS = ["kids", "cloud"] as const;
export type BrandName = (typeof BRANDS)[number];

export const CONTENT_STAGES = ["idea", "research", "script", "video", "editing", "review", "scheduled", "published", "analysis"] as const;
export type ContentStageKey = (typeof CONTENT_STAGES)[number];
export const CONTENT_STAGE_LABEL: Record<ContentStageKey, string> = {
  idea: "Idea", research: "Research", script: "Script", video: "Video generation", editing: "Editing",
  review: "Review", scheduled: "Scheduled", published: "Published", analysis: "Performance analysis",
};

export const BRAND_PLATFORMS: Record<BrandName, readonly string[]> = {
  kids: ["instagram", "instagram_reels", "youtube", "youtube_shorts"],
  cloud: ["instagram", "instagram_reels", "youtube", "youtube_shorts", "website", "academy"],
};
export const PLATFORM_LABEL: Record<string, string> = {
  instagram: "Instagram post", instagram_reels: "Instagram reel", youtube: "YouTube video", youtube_shorts: "YouTube Short",
  website: "Website", academy: "Cloud Academy",
};

export const BRAND_CATEGORIES: Record<BrandName, readonly string[]> = {
  kids: ["animated_story", "educational", "moral_story", "fun_facts", "learning_activity", "entertainment", "short_video"],
  cloud: ["aws", "cloud_ops", "sre", "devops", "platform_engineering", "infrastructure", "terraform", "docker", "kubernetes", "ci_cd", "observability", "agentic_ai", "troubleshooting", "certification", "interview"],
};
export const CATEGORY_LABEL: Record<string, string> = {
  animated_story: "Animated story", educational: "Educational", moral_story: "Moral story", fun_facts: "Fun facts",
  learning_activity: "Learning activity", entertainment: "Entertainment", short_video: "Short video",
  aws: "AWS", cloud_ops: "Cloud operations", sre: "SRE", devops: "DevOps", platform_engineering: "Platform engineering",
  infrastructure: "Infrastructure", terraform: "Terraform", docker: "Docker", kubernetes: "Kubernetes", ci_cd: "CI/CD",
  observability: "Observability", agentic_ai: "Agentic AI", troubleshooting: "Production troubleshooting",
  certification: "Certification prep", interview: "Interview scenarios",
};

export interface ContentItemLike {
  brand?: string; platform?: string; category?: string; stage?: string;
  publishedUrl?: string; publishDate?: string; visibility?: string;
}

/** Problems that stop a save. Empty when the item is consistent. */
export function contentItemIssues(r: ContentItemLike): string[] {
  const out: string[] = [];
  const brand = r.brand as BrandName | undefined;
  if (!brand || !BRANDS.includes(brand)) return ["Pick the brand: Kids or Cloud."];
  if (r.platform && !BRAND_PLATFORMS[brand].includes(r.platform))
    out.push(`${PLATFORM_LABEL[r.platform] ?? r.platform} isn't a ${brand === "kids" ? "Kids" : "Cloud"} brand platform.`);
  if (r.category && !BRAND_CATEGORIES[brand].includes(r.category))
    out.push(`"${CATEGORY_LABEL[r.category] ?? r.category}" belongs to the other brand. Kids and Cloud content stay separate.`);
  if ((r.stage === "published" || r.stage === "analysis") && !r.publishedUrl)
    out.push("Add the published link before moving it to Published.");
  if (r.stage === "scheduled" && !r.publishDate) out.push("Pick a publishing date before scheduling.");
  if (r.visibility && r.visibility !== "private" && (!r.publishedUrl || !["published", "analysis"].includes(r.stage ?? "")))
    out.push("Only published content (with its link) can appear on the public brand page.");
  return out;
}

/** The checklist for creating and linking each brand's accounts. Nothing is created for you. */
export const BRAND_SETUP: Record<BrandName, Array<{ key: string; label: string; help: string }>> = {
  kids: [
    { key: "yt_channel", label: "Create the Kids YouTube channel", help: "YouTube Studio → Create a channel. Use a brand account, not your personal one." },
    { key: "yt_audience", label: "Set the channel as made for kids", help: "YouTube Studio → Settings → Channel → Advanced → Audience: Yes, it's made for kids." },
    { key: "ig_account", label: "Create the Kids Instagram account", help: "A separate account from your personal and Cloud ones." },
    { key: "ig_pro", label: "Switch Instagram to a professional account", help: "Settings → Account type and tools → Switch to professional account (Creator)." },
    { key: "links", label: "Add the YouTube and Instagram links here", help: "Paste both profile links in Brand settings so the /kids page shows them." },
    { key: "bio", label: "Put cloudops-os.vercel.app/kids in the bios", help: "Instagram bio and YouTube channel links. The kids page is never tracked." },
  ],
  cloud: [
    { key: "ig_account", label: "Create the Cloud Engineering Instagram account", help: "Separate from the Kids account." },
    { key: "ig_pro", label: "Switch it to a professional account", help: "Settings → Account type and tools → Switch to professional account." },
    { key: "yt_channel", label: "Create the Cloud YouTube channel (later phase)", help: "Optional for now; add the link when it exists." },
    { key: "links", label: "Add your profile links here", help: "Instagram, YouTube and LinkedIn in Brand settings." },
    { key: "bio", label: "Put cloudops-os.vercel.app/cloud?src=ig in the bio", help: "So the dashboard can count visitors from Instagram." },
    { key: "first_posts", label: "Take 5 posts through the pipeline", help: "Idea → Published, with links, to fill the /cloud page." },
  ],
};
