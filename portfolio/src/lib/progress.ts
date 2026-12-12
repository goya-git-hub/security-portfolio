// The front door's single source of figures. Every count, date and version on
// the page and in the resume PDF is read or worked out here from
// src/data/progress.json. The build stops with a clear message when the file
// is inconsistent, so a wrong number never reaches the live page.
import raw from '../data/progress.json';

export type Status = 'tested' | 'simulated' | 'planned';
export const STATUSES: readonly Status[] = ['tested', 'simulated', 'planned'];

export interface Check {
  item: string;
  done: boolean;
}

export interface Phase {
  n: string;
  short: string;
  name: string;
  role: string;
  does: string;
  done: number;
  prog: number;
  total: number;
  items: Check[];
}

export interface Skill {
  tool: string;
  area: string;
  did: string;
  status: Status;
  mapsTo: string;
  href?: string;
}

export interface CaseStudy {
  title: string;
  summary: string;
  when: string;
  status: Status;
  href?: string;
}

export interface Milestone {
  date: string;
  label: string;
}

export interface Machine {
  title: string;
  lines: string[];
  icon: 'server' | 'laptop' | 'terminal' | 'chart';
  planned: boolean;
}

export interface Box {
  title: string;
  lines: string[];
}

export interface Lab {
  title: string;
  note: string;
  summary: string;
  host: { title: string; note: string };
  network: string[];
  machines: Machine[];
  office: string;
  internet: { title: string; note: string };
  repo: Box;
  edge: { title: string; sites: Box[] };
}

export interface Evidence {
  note: string;
  ticket: {
    id: string;
    title: string;
    summary: string;
    status: Status;
    fields: { label: string; text: string }[];
  };
  article: {
    id: string;
    title: string;
    summary: string;
    steps: string[];
    relevance: string;
  };
}

export interface ResumeEntry {
  title: string;
  when?: string;
  points: string[];
}

export interface Resume {
  name: string;
  headline: string;
  contact: { label: string; href: string };
  summary: string;
  skills: { area: string; items: string }[];
  projects: ResumeEntry[];
  experience: ResumeEntry[];
  education: string;
  note: string;
}

export interface Progress {
  updated: string;
  roadmapVersion: string;
  targetRoles: string[];
  current: {
    phase: string;
    section: string;
    row: string;
    title: string;
    status: Status;
    next: string;
  };
  faults: Check[];
  phases: Phase[];
  gate: Check[];
  skills: Skill[];
  casesSummary: string;
  cases: CaseStudy[];
  beyond: { title: string; text: string }[];
  timeline: Milestone[];
  lab: Lab;
  evidence: Evidence;
  resume: Resume;
}

export const progress = raw as Progress;

// ---- checks -------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
// Links may point to a section of this page or to the public GitHub account.
// The path may hold printable ASCII only, without quotes.
const ALLOWED_HREF = /^(#[a-z0-9-]+|https:\/\/github\.com\/goya-git-hub(\/[\x21\x23-\x26\x28-\x7e]*)?)$/;
const LAB_ICONS = ['server', 'laptop', 'terminal', 'chart'];

/** True for a YYYY-MM-DD string that names a real calendar day. */
function isDate(iso: string): boolean {
  if (!ISO_DATE.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

function check(): void {
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const p = progress;

  need(isDate(p.updated), `updated "${p.updated}" is not a real YYYY-MM-DD date`);
  need(p.targetRoles.length > 0, 'targetRoles is empty');
  need(p.phases.length > 0, 'phases is empty');

  for (const phase of p.phases) {
    const counts = [phase.done, phase.prog, phase.total];
    need(counts.every((c) => Number.isInteger(c) && c >= 0), `${phase.n}: done, prog and total must be whole numbers`);
    need(phase.total > 0, `${phase.n}: total must be more than 0`);
    need(phase.done + phase.prog <= phase.total, `${phase.n}: done + prog is more than total`);
  }
  need(
    p.phases.some((phase) => phase.n === p.current.phase),
    `current.phase "${p.current.phase}" does not match any phases[].n`,
  );

  const statusOk = (s: string) => (STATUSES as readonly string[]).includes(s);
  need(statusOk(p.current.status), `current.status "${p.current.status}" is not tested, simulated or planned`);
  need(statusOk(p.evidence.ticket.status), `evidence.ticket.status is not tested, simulated or planned`);
  for (const s of p.skills) {
    need(statusOk(s.status), `skill "${s.tool}": status "${s.status}" is not tested, simulated or planned`);
    need(!s.href || ALLOWED_HREF.test(s.href), `skill "${s.tool}": href must be #section or a github.com/goya-git-hub address`);
  }
  for (const c of p.cases) {
    need(statusOk(c.status), `case "${c.title}": status is not tested, simulated or planned`);
    need(!c.href || ALLOWED_HREF.test(c.href), `case "${c.title}": href must be #section or a github.com/goya-git-hub address`);
  }
  need(ALLOWED_HREF.test(p.resume.contact.href), 'resume.contact.href must be a github.com/goya-git-hub address');
  for (const m of p.timeline) need(isDate(m.date), `timeline "${m.label}": "${m.date}" is not a real YYYY-MM-DD date`);
  need(p.timeline.length > 0, 'timeline is empty');
  // The page says "N milestones since <first date>", so the list must run oldest first.
  p.timeline.forEach((m, i) => {
    if (i > 0) need(m.date >= p.timeline[i - 1].date, `timeline "${m.label}" is dated before the milestone above it; list oldest first`);
  });
  need(p.faults.length > 0, 'faults is empty');
  need(p.lab.machines.length > 0 && p.lab.machines.length <= 4, 'lab.machines must hold one to four machines');
  need(p.lab.network.length >= 2, 'lab.network needs at least two parts');
  // The wide diagram has room for two text lines per box and two sites at the edge.
  for (const m of p.lab.machines) {
    need(LAB_ICONS.includes(m.icon), `lab machine "${m.title}": icon must be one of ${LAB_ICONS.join(', ')}`);
    need(m.lines.length <= 2, `lab machine "${m.title}": at most two lines fit in its box`);
  }
  need(p.lab.repo.lines.length <= 2, 'lab.repo: at most two lines fit in its box');
  need(p.lab.edge.sites.length >= 1 && p.lab.edge.sites.length <= 2, 'lab.edge.sites must hold one or two sites');
  for (const site of p.lab.edge.sites) need(site.lines.length <= 2, `lab site "${site.title}": at most two lines fit in its box`);

  if (problems.length > 0) {
    throw new Error(`src/data/progress.json has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  }
}

check();

// ---- helpers ------------------------------------------------------------

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parts(iso: string): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number);
  return [y, m, d];
}

/** "2026-12-11" → "Dec 11, 2026" */
export function longDate(iso: string): string {
  const [y, m, d] = parts(iso);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

/** "2026-10-14" → "Oct 14" */
export function shortDate(iso: string): string {
  const [, m, d] = parts(iso);
  return `${MONTHS[m - 1]} ${d}`;
}

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];

/** Small counts read better as words in a sentence: 4 → "four". */
export function word(n: number): string {
  return WORDS[n] ?? String(n);
}

export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Whole-number percentage, 0 to 100. */
export function percent(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** ["A", "B", "C"] → "A, B and C" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ---- derived figures ----------------------------------------------------

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export const totals = {
  done: sum(progress.phases.map((p) => p.done)),
  prog: sum(progress.phases.map((p) => p.prog)),
  total: sum(progress.phases.map((p) => p.total)),
};

export const currentIndex = progress.phases.findIndex((p) => p.n === progress.current.phase);
export const currentPhase = progress.phases[currentIndex];

export const faults = {
  done: progress.faults.filter((f) => f.done).length,
  total: progress.faults.length,
};

/** Numbered phases ("Phase 0" to "Phase 5"); the extensions are not counted. */
export const numberedPhases = progress.phases.filter((p) => /^Phase \d+$/.test(p.n)).length;

export type StageState = 'done' | 'current' | 'later';

export function stageState(index: number): StageState {
  const phase = progress.phases[index];
  if (phase.done === phase.total) return 'done';
  if (index === currentIndex) return 'current';
  return 'later';
}

/** Skills grouped by area, in the order the areas first appear. */
export function skillGroups(): { area: string; skills: Skill[] }[] {
  const areas = [...new Set(progress.skills.map((s) => s.area))];
  return areas.map((area) => ({ area, skills: progress.skills.filter((s) => s.area === area) }));
}

/** Statuses that at least one skill has, in the fixed order. */
export const skillStatuses = STATUSES.filter((s) => progress.skills.some((k) => k.status === s));

/** "4 tested, 1 planned" */
export function statusCounts(skills: Skill[]): string {
  return STATUSES.map((s) => [s, skills.filter((k) => k.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${s}`)
    .join(', ');
}
