import Link from "next/link";
import { explainerByKey, CERT_LABEL, CERTS, LEVEL_LABEL, type Cert, type Level } from "@cloudops/core";
import { getLessons, getQuestionsForPage, getScenarios } from "@/lib/academy-public";
import { getStore } from "@/lib/store";
import { getPublicBooks } from "@/lib/ebooks/load";
import { coverDataUrl } from "@/lib/ebooks/cover";
import { DOMAIN_LABEL, ACADEMY_DOMAINS, type DomainKey } from "@cloudops/core";
import { AWS_SERVICES, iconFor, matchesService, serviceByKey } from "@/lib/aws-icons";
import { AwsIcon } from "@/components/lwm/AwsIcon";
import { ArchDiagram } from "@/components/lwm/ArchDiagram";
import { QuizPreview } from "@/components/lwm/QuizPreview";

export const revalidate = 300;
export const metadata = {
  title: { absolute: "Learn with Mani · Learn Cloud. Build Skills. Solve Real Problems." },
  description: "Free AWS, DevOps, SRE and platform engineering lessons, practice quizzes and real-world incident scenarios. No sign-up.",
};

const PATHS = [
  { key: "foundations", name: "AWS Cloud Foundations", level: "Beginner", blurb: "Accounts, regions, IAM, EC2, S3 and VPC: the base every other path stands on.", domains: ["aws"], svc: ["iam", "ec2", "s3", "vpc"] },
  { key: "cloudops", name: "Cloud Operations", level: "Intermediate", blurb: "Monitoring, alarms, backups, patching and cost: keeping production healthy.", domains: ["aws", "sre"], svc: ["cloudwatch", "rds", "elb"] },
  { key: "devops", name: "DevOps and CI/CD", level: "Beginner to intermediate", blurb: "Git, pipelines, automated tests and safe releases.", domains: ["devops"], svc: [] },
  { key: "containers", name: "Containers and Kubernetes", level: "Intermediate", blurb: "Docker images, ECS, EKS and running containers well.", domains: ["devops", "platform"], svc: ["ecs", "eks"] },
  { key: "iac", name: "Infrastructure as Code", level: "Intermediate", blurb: "Terraform and CloudFormation: repeatable, reviewed infrastructure.", domains: ["devops"], svc: ["cloudformation"] },
  { key: "sre", name: "Site Reliability Engineering", level: "Advanced", blurb: "SLOs, error budgets, incident response and postmortems.", domains: ["sre"], svc: [] },
  { key: "platform", name: "Platform Engineering", level: "Advanced", blurb: "Golden paths, internal platforms and self-service for developers.", domains: ["platform"], svc: [] },
  { key: "ai", name: "Agentic AI on AWS", level: "Intermediate", blurb: "Foundation models, agents and tools with Amazon Bedrock.", domains: ["ai"], svc: ["bedrock"] },
];

const NODES: Array<{ id: string; svc: string; label: string; x: number; y: number }> = [
  { id: "users", svc: "", label: "Users", x: 7, y: 52 },
  { id: "r53", svc: "route53", label: "Route 53", x: 22, y: 52 },
  { id: "cw", svc: "cloudwatch", label: "CloudWatch", x: 22, y: 15 },
  { id: "cf", svc: "cloudfront", label: "CloudFront", x: 36, y: 52 },
  { id: "s3", svc: "s3", label: "S3", x: 36, y: 86 },
  { id: "alb", svc: "elb", label: "Load balancer", x: 53, y: 52 },
  { id: "ec2a", svc: "ec2", label: "EC2", x: 71, y: 37 },
  { id: "ec2b", svc: "ec2", label: "EC2", x: 71, y: 76 },
  { id: "rds", svc: "rds", label: "RDS", x: 88, y: 37 },
  { id: "rds2", svc: "rds", label: "Standby", x: 88, y: 76 },
];

export default async function LearnWithMani() {
  const [lessons, scenarios, questions, books] = await Promise.all([getLessons(), getScenarios(), getQuestionsForPage(), getPublicBooks().catch(() => [])]);
  const svcText = (x: { service: string; tags?: string[] }) => [x.service, ...(x.tags ?? [])].join(" ");
  const storeOpen = !!(await getStore())?.ready();
  const pathLessons = (domains: string[], svc: string[]) => lessons.filter((l) => domains.includes(l.domain) || svc.some((k) => matchesService(serviceByKey.get(k)!, l.service)));
  const counts = (domains: string[], svc: string[]) => ({
    first: pathLessons(domains, svc)[0],
    lessons: pathLessons(domains, svc).length,
    questions: questions.filter((q) => domains.includes(q.domain) || svc.some((k) => matchesService(serviceByKey.get(k)!, svcText(q)))).length,
  });
  // Three real beginner-friendly questions for the preview, the same for everyone today.
  const day = Number(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }).replace(/-/g, ""));
  const pool = questions.filter((q) => q.options.length >= 2 && q.kind !== "multi" && q.prompt.length < 400);
  const preview = pool.length ? Array.from({ length: Math.min(3, pool.length) }, (_, k) => pool[(day + k * 7) % pool.length]!).filter((q, k, a) => a.findIndex((x) => x.id === q.id) === k) : [];
  const about = Object.fromEntries(AWS_SERVICES.map((s) => [s.key, { name: s.name, what: s.what }]));
  const nodes = NODES.map((n) => ({ ...n, icon: n.svc ? iconFor(n.svc) : null, short: serviceByKey.get(n.svc)?.short ?? "" }));
  const scenario = scenarios[0];
  const stats = [[lessons.length, "lessons", "#lessons"], [questions.length, "practice questions", "/academy/quiz"], [scenarios.length, "incident scenarios", "/academy/lab"]] as const;

  return (
    <>
      {/* Hero */}
      <section className="lw-hero">
        <div className="lw-wrap grid items-center gap-10 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:py-16">
          <div>
            <p className="text-sm font-semibold text-[#FFB547]">Learn with Mani</p>
            <h1 className="lw-h1 mt-3">Learn Cloud. Build Skills. Solve Real Problems.</h1>
            <p className="mt-5 max-w-[52ch] text-lg text-[#C9D4E5]">Every AWS topic the same way: watch a short visual explanation, read the lesson, then take a quiz that explains every answer. Free, and no sign-up.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="#services" className="lw-btn lw-btn-primary lw-btn-lg">Pick a topic</Link>
              <Link href="#quiz" className="lw-btn lw-btn-ghost lw-btn-lg">Try a quick quiz</Link>
            </div>
            <dl className="mt-9 flex flex-wrap gap-x-8 gap-y-3">
              {stats.map(([n, l, href]) => (
                <div key={l}><Link href={href} className="group"><dt className="sr-only">{l}</dt><dd className="text-3xl font-bold tabular-nums text-white group-hover:text-[#FFB547]">{n}</dd><span className="text-sm text-[#9FB0C9]">{l}</span></Link></div>
              ))}
            </dl>
          </div>
          <div className="min-w-0">
            <ArchDiagram nodes={nodes} about={about} />
            <p className="mt-2 text-xs text-[#9FB0C9]">A typical highly available web app on AWS. Tap any service, or trace one request end to end.</p>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="lw-band">
        <div className="lw-wrap">
          <div className="lw-head"><h2 className="lw-h2">Pick an AWS topic</h2><p>Each one has a visual explanation, a written lesson and a quiz at the end.</p></div>
          <ul className="mt-8 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,250px),1fr))]">
            {AWS_SERVICES.map((s) => {
              const ls = lessons.filter((x) => matchesService(s, x.service)), l = ls.length, q = questions.filter((x) => matchesService(s, svcText(x))).length;
              return (
                <li key={s.key}>
                  <Link href={l ? `/academy/${ls[0]!.slug}` : `/academy/quiz?service=${encodeURIComponent(s.short)}`} className="lw-card lw-card-link flex h-full gap-3 p-4">
                    <AwsIcon k={s.key} size={44} />
                    <span className="min-w-0">
                      <span className="block font-semibold">{s.name}</span>
                      <span className="mt-0.5 block text-sm text-[var(--lw-muted)]">{s.what}</span>
                      <span className="mt-2 block text-xs text-[var(--lw-faint)]">{l ? [ls.some((x) => x.videoUrl) ? "Video" : "", explainerByKey(s.key) ? "Visual" : "", "Lesson", q ? `${q} quiz question${q > 1 ? "s" : ""}` : ""].filter(Boolean).join(" · ") : q ? `${q} quiz question${q > 1 ? "s" : ""} · lesson coming` : "Coming soon"}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Paths */}
      <section id="paths" className="lw-band lw-band-soft">
        <div className="lw-wrap">
          <div className="lw-head"><h2 className="lw-h2">Learning paths</h2><p>Eight paths from first login to running production. Pick one and follow it in order.</p></div>
          <ol className="mt-8 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,270px),1fr))]">
            {PATHS.map((p, i) => {
              const c = counts(p.domains, p.svc);
              return (
                <li key={p.key} className="lw-card flex flex-col p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="lw-num">{String(i + 1)}</span>
                    <span className="flex -space-x-1.5">{p.svc.slice(0, 3).map((k) => <AwsIcon key={k} k={k} size={28} />)}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{p.name}</h3>
                  <p className="mt-1 text-sm text-[var(--lw-muted)]">{p.blurb}</p>
                  <p className="mt-auto pt-4 text-xs text-[var(--lw-faint)]">{p.level} · {c.lessons ? `${c.lessons} lesson${c.lessons > 1 ? "s" : ""}` : "lessons in progress"} · {c.questions} question{c.questions === 1 ? "" : "s"}</p>
                  <Link href={c.first ? `/academy/${c.first.slug}` : "/academy/quiz"} className="mt-3 text-sm font-semibold text-[var(--lw-blue)] hover:underline">{c.lessons ? "Open path →" : "Practise now →"}</Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Lessons */}
      <section id="lessons" className="lw-band">
        <div className="lw-wrap">
          <div className="lw-head"><h2 className="lw-h2">Featured lessons</h2><p>Each lesson covers what the service is, how it works, a hands-on walk-through and the mistakes people make in production.</p></div>
          {lessons.length ? (
            <ul className="mt-8 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr))]">
              {lessons.slice(0, 9).map((l) => {
                const s = AWS_SERVICES.find((x) => matchesService(x, l.service));
                return (
                  <li key={l.id}>
                    <Link href={`/academy/${l.slug}`} className="lw-card lw-card-link flex h-full flex-col p-5">
                      <span className="flex items-center gap-3">{s ? <AwsIcon k={s.key} size={36} /> : null}<span className="text-xs text-[var(--lw-muted)]">{l.service} · {LEVEL_LABEL[l.level as Level] ?? l.level}</span></span>
                      <span className="mt-3 text-lg font-semibold leading-snug">{l.title}</span>
                      {l.summary && <span className="mt-1 text-sm text-[var(--lw-muted)]">{l.summary}</span>}
                      <span className="mt-auto pt-4 text-xs text-[var(--lw-faint)]">{[l.videoUrl ? "Video" : "", s && explainerByKey(s.key) ? "Visual explanation" : "", questions.some((x) => x.service === l.service) ? "Quiz" : ""].filter(Boolean).join(" · ")}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {lessons.length > 9 && (
            <div className="mt-10 grid gap-6 [grid-template-columns:repeat(auto-fill,minmax(min(100%,260px),1fr))]">
              {ACADEMY_DOMAINS.filter((d) => lessons.some((l) => l.domain === d)).map((d) => (
                <div key={d}><h3 className="text-sm font-semibold">{DOMAIN_LABEL[d as DomainKey]}</h3>
                  <ul className="mt-2 grid gap-1.5 text-sm">{lessons.filter((l) => l.domain === d).map((l) => <li key={l.id}><Link href={`/academy/${l.slug}`} className="text-[var(--lw-muted)] hover:text-[var(--lw-ink)] hover:underline">{l.title}</Link></li>)}</ul></div>
              ))}
            </div>
          )}
          {!lessons.length && <p className="lw-card mt-8 p-6 text-[var(--lw-muted)]">The first lessons are being reviewed and will appear here. The quizzes and Scenario Lab are open now.</p>}
        </div>
      </section>

      {/* Quiz + scenario */}
      <section id="quiz" className="lw-band lw-band-soft">
        <div className="lw-wrap grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div>
            <div className="lw-head"><h2 className="lw-h2">Try three questions</h2><p>Real practice questions with the reasoning for every option. Right here, no account.</p></div>
            <div className="mt-6">{preview.length ? <QuizPreview questions={preview} /> : <p className="lw-card p-6 text-[var(--lw-muted)]">Questions are being reviewed. Check back soon.</p>}</div>
          </div>
          <div>
            <div className="lw-head"><h2 className="lw-h2">Scenario Lab</h2><p>Production breaks. You get the alerts, logs and graphs. Find the root cause.</p></div>
            {scenario ? (
              <Link href={`/academy/lab/${scenario.slug}`} className="lw-card lw-card-link mt-6 block p-5">
                <div className="lw-term" aria-hidden>
                  <p><span className="text-[#FF6B6B]">ALARM</span> 5XX error rate &gt; 5% for 5 minutes</p>
                  <p className="text-[#8FA3BF]">p95 latency 180 ms → 2,400 ms</p>
                  <svg viewBox="0 0 200 40" className="mt-2 h-10 w-full" preserveAspectRatio="none"><polyline fill="none" stroke="#FF9900" strokeWidth="2" vectorEffect="non-scaling-stroke" points="0,34 30,33 60,34 90,32 110,30 125,12 140,6 160,8 180,5 200,7" /></svg>
                </div>
                <p className="mt-4 text-xs text-[var(--lw-muted)]">{scenario.services?.join(" · ")} · {LEVEL_LABEL[scenario.level as Level] ?? scenario.level}</p>
                <p className="mt-1 text-lg font-semibold">{scenario.title}</p>
                {scenario.summary && <p className="mt-1 text-sm text-[var(--lw-muted)]">{scenario.summary}</p>}
                <p className="mt-3 text-sm font-semibold text-[var(--lw-blue)]">Investigate this incident →</p>
                <p className="mt-3 text-xs text-[var(--lw-faint)]">{scenarios.length} scenario{scenarios.length === 1 ? "" : "s"} · all data is made up</p>
              </Link>
            ) : <p className="lw-card mt-6 p-6 text-[var(--lw-muted)]">The first incidents are being written.</p>}
          </div>
        </div>
      </section>

      {/* Certifications */}
      <section id="certifications" className="lw-band">
        <div className="lw-wrap">
          <div className="lw-head"><h2 className="lw-h2">Preparing for an AWS certification</h2><p>Original practice questions grouped by exam, with timed mock tests. Not real exam questions, and not affiliated with AWS.</p></div>
          <ul className="mt-8 grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,240px),1fr))]">
            {CERTS.map((c) => {
              const n = questions.filter((q) => q.certifications?.includes(c)).length;
              return (
                <li key={c} className="lw-card flex flex-col p-5">
                  <span className="text-xs font-semibold text-[var(--lw-muted)]">{c === "clf" ? "Foundational" : "Associate"}</span>
                  <span className="mt-1 text-lg font-semibold">AWS Certified {CERT_LABEL[c as Cert]}</span>
                  <span className="mt-auto pt-4 text-sm text-[var(--lw-muted)]">{n ? `${n} practice question${n > 1 ? "s" : ""}` : "Questions in progress"}</span>
                  <Link href={`/academy/quiz?mode=timed`} className="mt-2 text-sm font-semibold text-[var(--lw-blue)] hover:underline">{n ? "Start a mock test →" : "Practise general questions →"}</Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* eBooks */}
      <section className="lw-band lw-band-soft">
        <div className="lw-wrap grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="lw-head"><h2 className="lw-h2">Study guides</h2><p>In-depth eBooks for certification study, with free sample chapters.{storeOpen ? "" : " Purchases aren't open yet."}</p>
            <Link href="/store" className="lw-btn lw-btn-quiet mt-5 inline-flex">See the eBooks</Link></div>
          {books.length ? (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {books.slice(0, 3).map((b) => (
                <li key={String(b.id)}><Link href={`/store/${b.slug}`} className="group block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={coverDataUrl(b)} alt={`Cover of ${b.title}`} className="aspect-[2/3] w-full rounded-[8px] border border-[var(--lw-line)] shadow-sm transition group-hover:-translate-y-1" />
                  <span className="mt-2 block text-sm font-semibold group-hover:underline">{String(b.title)}</span>
                  <span className="text-xs text-[var(--lw-muted)]">{b.sampleCount ? `${b.sampleCount} free sample chapter${b.sampleCount > 1 ? "s" : ""}` : "Coming soon"}</span>
                </Link></li>
              ))}
            </ul>
          ) : <p className="lw-card p-6 text-[var(--lw-muted)]">The first study guide is being written. It will appear here with free sample chapters.</p>}
        </div>
      </section>

      {/* About */}
      <section id="about" className="lw-band">
        <div className="lw-wrap grid items-start gap-8 md:grid-cols-[auto_minmax(0,1fr)]">
          <span className="lw-avatar" aria-hidden>M</span>
          <div className="max-w-[68ch]">
            <h2 className="lw-h2">About Mani</h2>
            <p className="mt-3 text-lg">I&apos;m Manikanta Kuppala, a Cloud Operations Engineer. I write these lessons, questions and incident scenarios to explain cloud the way it is used in real work: what breaks, why, and how to fix it.</p>
            <p className="mt-3 text-[var(--lw-muted)]">Everything here is free to use without an account. If something is unclear or wrong, I&apos;d like to know.</p>
            <a href="https://kuppalamani.github.io" className="lw-btn lw-btn-quiet mt-5 inline-flex">See my portfolio</a>
          </div>
        </div>
      </section>
    </>
  );
}
