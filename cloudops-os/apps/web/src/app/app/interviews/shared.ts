import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
export const useQuestions = () => useQuery({ queryKey: ["interview-questions"], queryFn: () => api.listAll("interview-questions") });
export const useInterviews = () => useQuery({ queryKey: ["interviews"], queryFn: () => api.listAll("interviews") });

export const MASTERY_LABEL = { new: "New", learning: "Learning", strong: "Strong", mastered: "Mastered" } as const;
/** Light-to-strong steps of the accent; values come from the active theme. */
export const MASTERY_COL = { new: "var(--mastery-0)", learning: "var(--mastery-1)", strong: "var(--mastery-2)", mastered: "var(--mastery-3)" } as const;
export const RESULT_LABEL: Record<string, string> = { pending: "Waiting", passed: "Passed", rejected: "Not selected", withdrawn: "Withdrawn", offer: "Offer" };
export const RESULT_CLASS: Record<string, string> = { pending: "text-warn", passed: "text-ok", offer: "text-ok", rejected: "text-danger-ink", withdrawn: "text-ink-muted" };
export const TYPE_LABEL: Record<string, string> = {
  recruiter: "Recruiter screen", technical: "Technical", managerial: "Managerial", system_design: "System design", cloud_architecture: "Cloud architecture",
  devops: "DevOps", sre: "SRE", aws: "AWS", linux: "Linux", networking: "Networking", kubernetes: "Kubernetes", terraform: "Terraform", behavioral: "Behavioural", hr: "HR",
};
export const fmtDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const daysWord = (n: number) => (n <= 1 ? "1 day" : n < 30 ? `${n} days` : n < 60 ? "1 month" : `${Math.round(n / 30)} months`);
