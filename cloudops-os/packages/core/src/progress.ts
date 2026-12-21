export interface ResourceProgress {
  status: "locked" | "available" | "in_progress" | "completed";
  totalItems: number;
  completedItems: number;
  totalMinutes: number;
  watchedMinutes: number;
  order: number;
}

/** Derived learning-track metrics. Item-weighted so a 60-video playlist counts more than one article. */
export function trackProgress(resources: ResourceProgress[]) {
  const total = resources.reduce((n, r) => n + Math.max(1, r.totalItems), 0);
  const done = resources.reduce(
    (n, r) => n + (r.status === "completed" ? Math.max(1, r.totalItems) : Math.min(r.completedItems, r.totalItems)),
    0,
  );
  return {
    totalResources: resources.length,
    completedResources: resources.filter((r) => r.status === "completed").length,
    progressPct: total === 0 ? 0 : Math.round((done / total) * 1000) / 10,
    completedHours: Math.round((resources.reduce((m, r) => m + r.watchedMinutes, 0) / 60) * 10) / 10,
  };
}

/** With sequencing on, the next resource by order is unlocked once all earlier ones are complete. */
export function nextUnlock<T extends ResourceProgress & { id: string }>(resources: T[]): T | undefined {
  const sorted = [...resources].sort((a, b) => a.order - b.order);
  for (const r of sorted) {
    if (r.status === "completed") continue;
    return r.status === "locked" ? r : undefined;
  }
  return undefined;
}

/** Goal progress rolls up from milestones (equal weight). */
export function goalProgress(milestones: Array<{ status: string }>): number {
  if (milestones.length === 0) return 0;
  return Math.round((milestones.filter((m) => m.status === "completed").length / milestones.length) * 100);
}
