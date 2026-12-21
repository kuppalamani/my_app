import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const STATUS_LABEL: Record<string, string> = { idea: "Idea", planned: "Planned", in_progress: "In progress", paused: "Paused", completed: "Completed", archived: "Archived" };
export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");

export function useProjects() {
  return useQuery({ queryKey: ["projects"], queryFn: () => api.listAll("projects", { includeArchived: "true" }) });
}
