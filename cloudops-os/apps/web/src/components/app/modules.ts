export interface ModuleDef { href: string; label: string; group: "Today" | "Career" | "Growth" | "Create" | "Operate"; phase: number; built: boolean; summary: string }

/** Single source of truth for navigation, the command palette, and phase status. */
export const MODULES: ModuleDef[] = [
  { href: "/app", label: "Dashboard", group: "Today", phase: 2, built: true, summary: "Today’s plan, progress and alerts." },
  { href: "/app/goals", label: "Goals", group: "Growth", phase: 2, built: true, summary: "Goals, milestones and templates." },
  { href: "/app/learning", label: "Learning", group: "Growth", phase: 2, built: true, summary: "Tracks, YouTube playlists, hours and streaks." },
  { href: "/app/work", label: "My work", group: "Career", phase: 2, built: true, summary: "Work records, incidents and achievements." },
  { href: "/app/roster", label: "Shift roster", group: "Career", phase: 2, built: true, summary: "Shifts, CSV import and shift reminders." },
  { href: "/app/projects", label: "Projects", group: "Career", phase: 2, built: true, summary: "Projects, milestones and case-study editor." },
  { href: "/app/interviews", label: "Interview vault", group: "Career", phase: 4, built: true, summary: "Interview records, question bank and flashcards." },
  { href: "/app/creator", label: "Creator studio", group: "Create", phase: 4, built: true, summary: "Kids channel roadmap, characters and production pipeline." },
  { href: "/app/social", label: "Social studio", group: "Create", phase: 4, built: true, summary: "Drafts, approvals, scheduling and publishing." },
  { href: "/app/notifications", label: "WhatsApp alerts", group: "Operate", phase: 5, built: true, summary: "Daily shift and plan messages, reminders and delivery history." },
  { href: "/app/finops", label: "FinOps", group: "Operate", phase: 6, built: true, summary: "Cost trends, budgets, anomalies and savings." },
  { href: "/app/preview", label: "Preview as recruiter", group: "Operate", phase: 3, built: true, summary: "See exactly what the public portfolio shows." },
];
