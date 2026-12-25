# Prompts section

`/app/prompts` (sidebar → content → prompts, or type `prompts`) holds the full prompt library: 20 prompts for the weekly Sunday plan,
the Cloud and Kids brands, videos and images, the safety check, the Academy, eBooks and the automation build.

- The library lives in `packages/core/src/prompt-library.ts`.
- Each prompt shows what it is used for, fill-in fields for its `{{placeholders}}`, a copy button and an Edit button.
- "Save my version" stores your edit privately (a PromptTemplate with the same key); it then replaces the library text everywhere.
  "Reset to library" removes your version.
- "Download as document" saves the whole library, including your edits, as one Markdown file.

No database changes, no new settings. To undo: remove the `/app/prompts` folder and the sidebar entry.
