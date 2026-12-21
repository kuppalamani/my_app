/** Starter prompt templates for the Creator and Social studios. {{variable}} marks a fill-in. Editable in the app. */
const T = (key: string, title: string, category: string, body: string) => ({ key, title, category, body, variables: [...new Set([...body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]!))] });
export const seedPromptTemplates = [
  T("channel_name", "Channel name ideas", "channel", "Suggest 15 original names for a kids' YouTube channel about {{niche}} for ages {{age_group}}. Names must be easy to say, not use any existing brand or character name, and work as an Instagram handle. For each, give a one-line reason and check that it isn't a common existing channel name."),
  T("niche_selection", "Kids-content niche", "channel", "I want to start a kids' channel. My interests and skills: {{interests}}. Suggest 5 niches for ages {{age_group}} with: audience need, content pillars, how hard it is to produce weekly, and how crowded it is. Prefer educational, original ideas."),
  T("character_create", "Original character", "character", "Create an original character for a kids' show about {{niche}}. It must not resemble any existing franchise character in name, look or catchphrase. Give: name, species or type, age, one core trait, one flaw, a catchphrase, and why children aged {{age_group}} would relate to it."),
  T("character_personality", "Character personality", "character", "Write a personality profile for {{character_name}}: values, fears, how they talk, how they react when they make a mistake, and their friendships with {{other_characters}}. Keep it warm and suitable for ages {{age_group}}."),
  T("character_appearance", "Character appearance", "character", "Describe the look of {{character_name}} for an illustrator: shape language, colour palette (hex codes), outfit, proportions, and 3 poses. Style: {{visual_style}}. It must be clearly original, not similar to any famous character."),
  T("character_consistency", "Character consistency sheet", "character", "Create a consistency sheet for {{character_name}} so every image and episode matches: fixed features, colours, outfit, voice notes, words they always or never use. Base it on this bible: {{character_bible}}"),
  T("story_ideas", "Story ideas", "story", "Give 10 episode ideas for {{channel_name}} with characters {{characters}}. Each: title, one-line premise, the lesson, and a fun twist. Ages {{age_group}}, about {{minutes}} minutes each."),
  T("story_educational", "Educational story", "story", "Write an educational story that teaches {{topic}} to children aged {{age_group}} using {{characters}}. Explain the idea through what happens, not lectures. End with one question the child can answer."),
  T("story_moral", "Moral story", "story", "Write a short moral story about {{value}} with {{characters}}. Show the choice and its result; no preaching. Suitable for ages {{age_group}}."),
  T("story_comedy", "Comedy story", "story", "Write a gentle comedy episode with {{characters}} where {{situation}}. Physical and word humour children aged {{age_group}} enjoy; nobody is mocked or hurt."),
  T("script", "Script", "script", "Turn this outline into a {{minutes}}-minute script with scene headings, action lines and dialogue: {{outline}}. Short sentences, simple words for ages {{age_group}}, and one recurring catchphrase."),
  T("dialogue", "Dialogue polish", "script", "Rewrite this dialogue so each character sounds like their personality ({{character_notes}}) and lines are short enough to animate: {{dialogue}}"),
  T("storyboard", "Scene-by-scene storyboard", "storyboard", "Break this script into storyboard panels. For each: panel number, shot type, what we see, character expressions, camera movement and on-screen text. Script: {{script}}"),
  T("image_prompt", "Image-generation prompt", "image", "Write an image-generation prompt for this scene: {{scene}}. Style: {{visual_style}}. Characters (use the consistency sheet exactly): {{character_sheet}}. Avoid any resemblance to existing franchises or logos."),
  T("animation_direction", "Animation direction", "animation", "Give animation direction for this scene: {{scene}}. Timing, key poses, transitions, and where to hold for young viewers to follow."),
  T("voiceover", "Voiceover direction", "audio", "Write voiceover direction for {{character_name}} in this script: tone, pace, energy, pronunciation notes. Script: {{script}}"),
  T("music", "Background music brief", "audio", "Describe background music for a {{mood}} scene in a kids' show: tempo, instruments, length {{seconds}} seconds. It must be royalty-free or created for us; no well-known melodies."),
  T("sfx", "Sound effects list", "audio", "List the sound effects needed for this scene with timing cues: {{scene}}. Mark which are free to use and which need a licence."),
  T("thumbnail", "Thumbnail concept", "thumbnail", "Suggest 3 thumbnail concepts for the episode “{{title}}”: composition, character expressions, background, and up to 3 words of text. It must show something that actually happens in the video."),
  T("video_title", "Video titles", "metadata", "Write 10 YouTube titles for this episode, under 60 characters, honest and clear for parents: {{summary}}"),
  T("video_description", "Video description", "metadata", "Write a YouTube description for {{title}}: what children learn, characters, and a note for parents. No external links, no requests for personal information. Summary: {{summary}}"),
  T("hashtags", "Hashtags", "social", "Suggest {{count}} relevant hashtags for this post on {{platform}}, mixing broad and niche ones, no banned or misleading tags: {{caption}}"),
  T("shorts", "Short-form adaptation", "social", "Turn this episode into a 30 to 45 second vertical Short: hook in the first 2 seconds, 3 beats, ending loop. Episode: {{summary}}"),
  T("reel", "Instagram Reel adaptation", "social", "Adapt this content into an Instagram Reel for {{account}}: on-screen text per beat, caption under 150 words, and a call to action. Content: {{content}}"),
  T("performance", "Performance analysis", "analytics", "Here are stats for my last videos: {{stats}}. Explain what worked and what didn't (retention, click-through, watch time), with 3 specific changes for the next video."),
  T("next_videos", "Next video ideas", "analytics", "Based on my best videos ({{top_videos}}) and audience notes ({{comments_summary}}), recommend the next 5 videos with titles and why each should work."),
];

/** Starter social accounts. Handles are placeholders to edit. */
export const seedSocialAccounts = [
  { platform: "linkedin", handle: "LinkedIn profile", purpose: "cloud_devops" },
  { platform: "instagram", handle: "Lifestyle page", purpose: "lifestyle" },
  { platform: "instagram", handle: "DevOps memes page", purpose: "devops_memes" },
  { platform: "instagram", handle: "Kids brand page", purpose: "kids_brand" },
  { platform: "youtube", handle: "Kids YouTube channel", purpose: "kids_brand" },
];
