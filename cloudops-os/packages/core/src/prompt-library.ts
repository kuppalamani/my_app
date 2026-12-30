/**
 * The prompt library: every prompt the content system and the Academy use, in one place.
 * Shown at /app/prompts. The owner can save an edited copy of any prompt (a PromptTemplate with
 * the same key), which then takes priority over the version here.
 */
import { KIDS_SERIES_PROMPTS } from "./kids-year.js";

export interface LibraryPrompt { key: string; title: string; category: string; group: string; usedFor: string; body: string }

export const PROMPT_GROUPS = ["Weekly plan", "Cloud brand", "Kids brand", "Kids video series", "Videos and images", "Safety", "Academy and eBooks", "Setup"] as const;

export const PROMPT_BRAND_FACTS = "- Cloud brand: AWS, SRE, DevOps, platform engineering, production troubleshooting, certification prep. Voice: calm on-call engineer, practical, no hype. Audience: freshers to mid-level engineers in India and worldwide.\n- Kids brand: original characters only, ages 3–8, gentle stories, one small lesson per video. Made for kids. No real brands, no famous characters, no scary content, no requests for comments or personal details.";

const BASE_PROMPTS: LibraryPrompt[] = [
  {
    "key": "weekly_plan",
    "title": "Weekly planning run (runs every Sunday at 9 pm IST)",
    "category": "plan",
    "group": "Weekly plan",
    "usedFor": "Every Sunday 9 pm, by the scheduled Claude task",
    "body": "You are the content producer for two brands, \"{{cloud_brand_name}}\" (cloud engineering) and \"{{kids_brand_name}}\" (kids stories).\nPlan the week {{week_start}} to {{week_end}}.\n\n1. Research: use web search for what cloud and DevOps engineers are discussing this week (AWS announcements, outages with public postmortems, certification changes, popular interview topics) and for seasonal or calendar moments in India relevant to young children ({{festivals_or_events}}). Note your sources.\n2. Read last week's performance: {{last_week_metrics}} (views, likes, shares per item). Do more of what worked; drop what didn't.\n3. Produce 7 Cloud items and {{kids_count}} Kids items following the posting days {{posting_days}}. Mix formats: Cloud = 3 reels, 3 carousels, 1 incident story from the Academy Scenario Lab; Kids = short animated story or fun-facts short.\n4. For each item return JSON: brand, date, platform, format, title, hook (first 3 seconds), script or slide text, caption, hashtags (max 8), on-screen text, the animation or image prompt (from the prompt library), thumbnail text, call to action, and sources.\n5. Check every item against the safety checklist (prompt 15). Remove anything that fails.\nOutput: one JSON array plus a 5-line summary of the week's theme. Everything is a draft; nothing is posted without approval."
  },
  {
    "key": "cloud_trends",
    "title": "Cloud trend research",
    "category": "research",
    "group": "Weekly plan",
    "usedFor": "Sunday, inside the weekly plan (Cloud)",
    "body": "Find the 10 most useful topics for a cloud operations content creator this week ({{week_start}}).\nSearch: AWS What's New and blog posts from the last 7 days, public incident postmortems, r/devops and r/aws top posts, AWS certification announcements, popular DevOps interview questions.\nFor each topic give: one-line summary, why engineers care, best format (reel, carousel, incident story), difficulty (beginner, intermediate, advanced), and the source link.\nPrefer practical, evergreen problems (alerts, costs, outages, IAM, Kubernetes) over product launches. Skip rumours and anything you can't source."
  },
  {
    "key": "kids_ideas",
    "title": "Kids idea research",
    "category": "research",
    "group": "Weekly plan",
    "usedFor": "Sunday, inside the weekly plan (Kids)",
    "body": "Suggest 10 ideas for 60–90 second original animated stories or fun-facts shorts for children aged 3–8, for the week of {{week_start}}.\nConsider: season and weather in India, upcoming festivals ({{festivals_or_events}}), early-years learning themes (sharing, kindness, colours, counting, animals, nature, safety at home).\nEach idea: title, one-sentence story, the single lesson, which original character from our cast fits ({{character_list}}), and why kids will enjoy it.\nRules: original characters only, no brands or famous characters, nothing scary or unsafe to imitate, no asking children to comment or share personal details."
  },
  {
    "key": "cloud_reel_script",
    "title": "Cloud reel script (30–45 seconds)",
    "category": "script",
    "group": "Cloud brand",
    "usedFor": "Each Cloud reel",
    "body": "Write a {{length}}-second vertical reel script about \"{{topic}}\" for cloud engineers ({{level}}).\nStructure:\n- Hook (0–3 s): a real on-call moment or a surprising fact, under 12 words.\n- Problem (3–12 s): what breaks and how you notice it (metric, alert, error message).\n- Fix (12–35 s): 2–3 concrete steps, with the exact command or setting where useful.\n- Takeaway (last 5 s): one sentence to remember, plus \"Follow for daily cloud fixes\".\nGive: voice-over lines with timestamps, on-screen text (max 6 words per screen), and the visual for each beat.\nAccuracy: only state behaviour you can confirm in AWS documentation; use placeholders like <ACCOUNT_ID>; never mention a real employer or customer."
  },
  {
    "key": "cloud_carousel",
    "title": "Cloud carousel (7 slides)",
    "category": "social",
    "group": "Cloud brand",
    "usedFor": "Each Cloud carousel",
    "body": "Create a 7-slide Instagram carousel on \"{{topic}}\".\nSlide 1: bold hook question (max 8 words) + small subtitle.\nSlides 2–6: one idea per slide, a heading (max 6 words) and 2–3 short lines; include one command or config snippet if useful.\nSlide 7: summary in 3 bullets + \"Save this for your next on-call\".\nAlso give: alt text for each slide, a caption (max 120 words, first line is the hook), and 6–8 hashtags mixing broad (#aws #devops) and niche (#sre #cloudwatch).\nKeep everything technically accurate and free of real account IDs, hostnames or company names."
  },
  {
    "key": "captions_hashtags",
    "title": "Captions and hashtags (any platform)",
    "category": "social",
    "group": "Cloud brand",
    "usedFor": "Every post's caption",
    "body": "Write a caption for {{platform}} for this post: {{summary}}.\nInstagram: hook first line, 60–120 words, 1 question to invite comments, 6–8 hashtags at the end.\nLinkedIn: professional, 120–200 words, a short story from operations work, 3 hashtags, no emojis in the first line.\nYouTube Shorts: title under 60 characters, description of 2 lines, 3 hashtags.\nTone: calm, practical, no hype words (\"insane\", \"secret\", \"guaranteed\")."
  },
  {
    "key": "kids_story_script",
    "title": "Kids story script (60–90 seconds)",
    "category": "story",
    "group": "Kids brand",
    "usedFor": "Each kids story video",
    "body": "Write a {{length}}-second original story for children aged 3–8 starring {{characters}} from our cast.\nLesson: {{lesson}}. Setting: {{setting}}.\nStructure: friendly hello (5 s) → small problem (20 s) → characters try and learn (40 s) → happy ending and the lesson said simply (15 s) → goodbye song line (5 s).\nLanguage: short sentences, simple words, repetition children can join in with, no sarcasm.\nGive: narration with timestamps, each character's lines, scene list (max 6 scenes) with what is on screen, and sound cues.\nSafety: nothing frightening, no unsafe actions children could copy, no brands, no real people, no asking viewers to comment."
  },
  {
    "key": "kids_fun_facts",
    "title": "Kids fun-facts short (30–45 seconds)",
    "category": "script",
    "group": "Kids brand",
    "usedFor": "Each kids fun-facts short",
    "body": "Write a {{length}}-second fun-facts short about {{subject}} for children aged 3–8.\n3 facts, each true and checked against a reliable children's encyclopedia or science source (give the source for each).\nEach fact: a \"Did you know?\" line, a simple explanation, and a picture idea. End with a gentle question children can answer out loud at home."
  },
  {
    "key": "animation_brief",
    "title": "Animation brief for Claude (kids story or cloud reel)",
    "category": "animation",
    "group": "Videos and images",
    "usedFor": "Turning a script into an animated video",
    "body": "Make a {{length}}-second vertical (9:16) animation for {{brand}} from this script: {{script}}.\nStyle: {{style}} (Kids: soft rounded shapes, bright friendly colours, our characters {{character_specs}}. Cloud: dark terminal theme, green accent, clean diagrams, monospace on-screen text).\nScenes and timing follow the script timestamps. Show on-screen text large enough to read on a phone. Add simple motion: characters walking or bouncing (Kids) or arrows, alerts and metric lines (Cloud).\nNo logos, trademarks or famous characters. Export as MP4."
  },
  {
    "key": "kids_characters",
    "title": "Character sheet (do this once for the Kids brand)",
    "category": "character",
    "group": "Kids brand",
    "usedFor": "Once, to design the kids cast",
    "body": "Design an original cast of 4 characters for a kids channel for ages 3–8 (Indian audience, globally friendly).\nFor each: name, species or type, personality in 3 words, colours (hex), simple shape description so they can be animated consistently, catchphrase, and what they teach.\nThey must not resemble any existing famous character. Keep shapes simple enough to draw with circles and rounded rectangles."
  },
  {
    "key": "image_thumbnail",
    "title": "Image and thumbnail prompt",
    "category": "thumbnail",
    "group": "Videos and images",
    "usedFor": "Thumbnails and post images",
    "body": "Create a {{size}} image for {{purpose}} ({{brand}}).\nSubject: {{subject}}. Text on image: \"{{text}}\" (max 5 words, large, high contrast).\nKids: bright, rounded, our characters {{character_specs}}, no text smaller than a child could read with a parent.\nCloud: dark background, green accent, a simple diagram or terminal motif, monospace text.\nNo logos, no real people, no famous characters, no AWS logo."
  },
  {
    "key": "youtube_kids_metadata",
    "title": "YouTube metadata (Kids)",
    "category": "metadata",
    "group": "Kids brand",
    "usedFor": "Every kids YouTube upload",
    "body": "For this kids video ({{summary}}), write:\n- Title under 60 characters, friendly, no clickbait, no all-caps.\n- Description: 2 short lines for parents about what children learn, then \"Made for kids. Original characters.\"\n- 5 tags.\nSettings reminder: audience \"Yes, it's made for kids\", comments are off automatically, no external links."
  },
  {
    "key": "daily_story_status",
    "title": "Story or WhatsApp status (daily)",
    "category": "social",
    "group": "Cloud brand",
    "usedFor": "Daily story or WhatsApp status",
    "body": "Turn today's post \"{{title}}\" into a 3-frame story or status.\nFrame 1: question hook. Frame 2: the answer in one line. Frame 3: \"Full post on my profile\" (Cloud) or a cheerful picture with one line (Kids).\nMax 10 words per frame."
  },
  {
    "key": "weekly_review",
    "title": "Weekly performance review (runs with the Sunday plan)",
    "category": "analytics",
    "group": "Weekly plan",
    "usedFor": "Sunday, before planning the next week",
    "body": "Here are last week's results: {{metrics_table}}.\nTell me: the top 3 posts and why they worked (hook, topic, format, time), the bottom 3 and what to change, the best posting time per platform, and 3 concrete experiments for next week.\nKeep it under 200 words. Use only these numbers; don't guess missing data."
  },
  {
    "key": "safety_check",
    "title": "Safety check before anything is posted",
    "category": "safety",
    "group": "Safety",
    "usedFor": "Before anything is posted",
    "body": "Check this post before publishing: {{post}}.\nFail it if any of these is true, and say which:\n- Mentions a real employer, customer, colleague, hostname, account ID, key or internal detail.\n- Makes a claim we can't source, or promises results (\"guaranteed\", \"pass for sure\").\n- Uses a famous character, logo, trademark, or copyrighted music or footage.\n- Kids: anything scary, unsafe to imitate, or asking children for comments, names or photos.\n- Cloud: commands that could harm production without a warning.\nReturn PASS or FAIL with reasons and a fixed version if it fails."
  },
  {
    "key": "lab_incident",
    "title": "Academy: Scenario Lab incident",
    "category": "academy",
    "group": "Academy and eBooks",
    "usedFor": "New Scenario Lab incidents",
    "body": "Write a realistic, fully synthetic production incident for the CloudOps Scenario Lab about {{service}} ({{level}}).\nInclude: title, business impact, architecture, 4 symptoms, the alert text, 6–10 lines of sample logs (documentation IP ranges, <ACCOUNT_ID> placeholders, invented names), 1–2 metrics as number series with a threshold, 3 investigation questions, 4 possible root causes (exactly one true, each with why it is or isn't), troubleshooting commands, RCA, immediate mitigation, permanent fix, verification, prevention, and security/cost notes.\nEvery technical claim must match current AWS documentation."
  },
  {
    "key": "quiz_questions",
    "title": "Academy: quiz questions",
    "category": "academy",
    "group": "Academy and eBooks",
    "usedFor": "New Academy questions",
    "body": "Write {{n}} original multiple-choice questions on {{service}} for {{certification}} at {{level}} level.\nEach: question (scenario-based where possible), 4 options with exactly one correct (or mark \"multiple answer\" and say how many), a one-line reason for every option, an explanation, and an AWS documentation link.\nNever copy or reconstruct real exam questions. Avoid trick wording."
  },
  {
    "key": "service_lesson",
    "title": "Academy: service lesson",
    "category": "academy",
    "group": "Academy and eBooks",
    "usedFor": "New Academy lessons",
    "body": "Write a lesson on {{service}} using these 17 sections: Service overview; Why the service is required; Internal architecture; How the service works; Real-world use cases; Architecture diagram (ASCII); Practical demonstration; Security best practices; Monitoring and logging; Cost optimization; Scalability and high availability; Common production issues; Troubleshooting procedures; AWS CLI commands; Terraform example; Interview questions and answers; Certification-oriented questions.\nEach section 60–150 words, practical, accurate to current AWS documentation, placeholders instead of real IDs."
  },
  {
    "key": "ebook_chapter",
    "title": "eBook chapter",
    "category": "ebook",
    "group": "Academy and eBooks",
    "usedFor": "Writing eBook chapters",
    "body": "Write the chapter \"{{domain}}\" for the {{exam_code}} study guide, following the task statements in the current official exam guide ({{guide_url}}).\nStructure: what this domain covers; key services and concepts (with when to choose each); a real-world example; common exam traps; a one-page summary; 10 original practice questions with answers and explanations.\nOriginal writing only, no copied text, no real exam questions, no pass guarantees."
  },
  {
    "key": "build_automation",
    "title": "Build prompt (paste in the new account to create the Prompts section and automation)",
    "category": "plan",
    "group": "Setup",
    "usedFor": "Once, to build the automation in the app",
    "body": "Read \"CloudOps OS handover.md\" and \"CloudOps OS prompts.md\" in this project.\n1. Add a Prompts section at /app/prompts: every prompt from the library, grouped (Weekly plan, Cloud, Kids, Video and images, Academy, eBooks, Safety), with placeholders highlighted, a copy button, a \"last used\" date, and editing. Store them as PromptTemplate records (private).\n2. Add a weekly content inbox in /app/brands: a \"Week of …\" view with every proposed item, Approve / Edit / Skip per item, and \"Approve all\".\n3. Add an automation endpoint that accepts the weekly JSON from the Sunday run (token-protected, drafts only, never publishes).\n4. Add posting: Instagram API (Instagram Login, own professional account, tokens stored server-side) and YouTube Data API (OAuth, made-for-kids flag), posting only approved items from the daily cron, with a log and retry.\n5. Run all checks, show screenshots, and give me the push steps. Ask before creating any scheduled task or connecting any account."
  }
];

export const PROMPT_LIBRARY: LibraryPrompt[] = [...BASE_PROMPTS, ...KIDS_SERIES_PROMPTS];

export const promptVariables = (body: string) => [...new Set([...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))];

/** The whole library as one Markdown document, for download or sharing. */
export function promptLibraryMarkdown(list: Array<Pick<LibraryPrompt, "title" | "group" | "usedFor" | "body">> = PROMPT_LIBRARY): string {
  const out = ["# CloudOps OS prompt library", "", "Brand facts used throughout:", PROMPT_BRAND_FACTS, ""];
  for (const g of PROMPT_GROUPS) {
    const ps = list.filter((p) => p.group === g);
    if (!ps.length) continue;
    out.push(`## ${g}`, "");
    for (const p of ps) out.push(`### ${p.title}`, "", `Used for: ${p.usedFor}`, "", "```", p.body, "```", "");
  }
  return out.join("\n");
}
