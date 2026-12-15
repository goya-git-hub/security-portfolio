// The front door's single source of figures. Every count and date on the page
// and in the resume PDF is read or worked out here from
// src/data/progress.json. Counts are worked out from the lists a visitor can
// see (the milestones under each phase, the faults), never typed in by hand,
// so no number on the page refers to something the page does not show. The
// extensions after the first application are listed but not counted. The
// build stops with a clear message when the file is inconsistent, so a wrong
// number never reaches the live page.
import raw from '../data/progress.json';

export type Status = 'tested' | 'simulated' | 'planned';
export const STATUSES: readonly Status[] = ['tested', 'simulated', 'planned'];

export interface Check {
  item: string;
  done: boolean;
  /** Started but not finished. Never set together with done. */
  inProgress?: boolean;
}

/** A phase as written in progress.json: its milestones and nothing counted. */
interface PhaseData {
  n: string;
  short: string;
  name: string;
  role: string;
  does: string;
  items: Check[];
}

/** A phase with its milestone counts worked out from its list. */
export interface Phase extends PhaseData {
  done: number;
  total: number;
}

/** One step of the skill scale, 0 (none) to LEVEL_MAX. */
export interface Level {
  n: number;
  name: string;
  means: string;
}

/** The top of the skill scale. */
export const LEVEL_MAX = 5;
/** From this level up, a rating needs a written basis: the evidence a visitor can ask about. */
export const BASIS_FROM = 2;
/** Lab practice alone never rates a skill above this; the levels above it need real work. */
export const LAB_MAX_LEVEL = 3;

export interface Skill {
  tool: string;
  area: string;
  did: string;
  status: Status;
  /** Self-rated against `levels`, strictly: when unsure, the lower level. */
  level: number;
  /** What earned a level of BASIS_FROM or more, in public-safe words. Shown with the work done. */
  basis?: string;
  /** Listed on the resume. Only a tool in use can be; the Skills tab lists every tool. */
  resume?: boolean;
  /** The real work (a job, real users) behind a level above LAB_MAX_LEVEL. Shown after the work done. */
  realWork?: string;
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
  /** One line above the skills: how they are rated. The skills come from the rated list. */
  skillsNote: string;
  projects: ResumeEntry[];
  experience: ResumeEntry[];
  education: string;
  note: string;
}

interface ProgressData {
  updated: string;
  interests: string[];
  work: {
    id: string;
    title: string;
    topic: string;
    status: Status;
    text: string;
    link: string;
    href: string;
  }[];
  current: {
    phase: string;
    section: string;
    title: string;
    status: Status;
    next: string;
  };
  faults: Check[];
  phases: PhaseData[];
  levels: Level[];
  levelNote: string;
  skills: Skill[];
  cases: CaseStudy[];
  beyond: { title: string; text: string }[];
  timeline: Milestone[];
  lab: Lab;
  evidence: Evidence;
  resume: Resume;
}

export interface Progress extends Omit<ProgressData, 'phases'> {
  phases: Phase[];
}

const data = raw as ProgressData;

export const progress: Progress = {
  ...data,
  phases: data.phases.map((phase) => ({
    ...phase,
    done: phase.items.filter((c) => c.done).length,
    total: phase.items.length,
  })),
};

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
  need(p.interests.length > 0, 'interests is empty');
  need(p.phases.length > 0, 'phases is empty');

  // Counts come from these lists, so each list must be there and say clearly
  // whether each item is done, under way, or not started.
  const lists: [string, Check[]][] = [
    ['faults', p.faults],
    ...p.phases.map((phase): [string, Check[]] => [phase.n, phase.items]),
  ];
  for (const [name, list] of lists) {
    need(list.length > 0, `${name}: the list is empty`);
    for (const c of list) {
      need(typeof c.done === 'boolean', `${name} "${c.item}": done must be true or false`);
      need(c.inProgress === undefined || typeof c.inProgress === 'boolean', `${name} "${c.item}": inProgress must be true or false`);
      need(!(c.done && c.inProgress), `${name} "${c.item}": an item cannot be done and in progress at once`);
    }
  }
  need(
    p.phases.some((phase) => phase.n === p.current.phase),
    `current.phase "${p.current.phase}" does not match any phases[].n`,
  );

  // The skill scale: every step from 0 to the top, in order, each explained.
  need(
    p.levels.length === LEVEL_MAX + 1 && p.levels.every((l, i) => l.n === i && l.name.trim() !== '' && l.means.trim() !== ''),
    `levels must list 0 to ${LEVEL_MAX} in order, each with a name and a meaning`,
  );
  for (const s of p.skills) {
    need(Number.isInteger(s.level) && s.level >= 0 && s.level <= LEVEL_MAX, `skill "${s.tool}": level must be a whole number from 0 to ${LEVEL_MAX}`);
    // Planned work never counts: a tool not yet used has no level.
    need(s.status !== 'planned' || s.level === 0, `skill "${s.tool}": a planned skill stays at level 0 until it has been used`);
    need(s.status === 'planned' || s.level >= 1, `skill "${s.tool}": a ${s.status} skill has been used, so its level is at least 1`);
    // Lab work never appears as real work.
    need(
      s.level <= LAB_MAX_LEVEL || (s.realWork ?? '').trim() !== '',
      `skill "${s.tool}": level ${s.level} needs real work, because lab practice alone stops at ${LAB_MAX_LEVEL}; name the job or the real users in realWork`,
    );
    // A higher rating says what earned it, so it can be checked.
    need(
      s.level < BASIS_FROM || (s.basis ?? '').trim() !== '',
      `skill "${s.tool}": level ${s.level} needs a basis: what earned it, in public-safe words (required from level ${BASIS_FROM} up)`,
    );
    need(!s.resume || s.level >= 1, `skill "${s.tool}": only a tool in use (level 1 or more) can be on the resume`);
  }
  need(new Set(p.skills.map((s) => s.tool)).size === p.skills.length, 'skills: each tool is listed once');
  need(p.skills.some((s) => s.resume), 'skills: mark at least one tool with "resume": true');

  const statusOk = (s: string) => (STATUSES as readonly string[]).includes(s);
  need(statusOk(p.current.status), `current.status "${p.current.status}" is not tested, simulated or planned`);
  need(statusOk(p.evidence.ticket.status), `evidence.ticket.status is not tested, simulated or planned`);
  for (const s of p.skills) {
    need(statusOk(s.status), `skill "${s.tool}": status "${s.status}" is not tested, simulated or planned`);
    need(!s.href || ALLOWED_HREF.test(s.href), `skill "${s.tool}": href must be #section or a github.com/goya-git-hub address`);
  }
  need(new Set(p.work.map((w) => w.id)).size === p.work.length, 'work: each item needs a unique id');
  for (const w of p.work) {
    need(/^work-[a-z0-9-]+$/.test(w.id), `work "${w.title}": invalid id`);
    need(statusOk(w.status), `work "${w.title}": invalid status`);
    need(ALLOWED_HREF.test(w.href), `work "${w.title}": invalid link`);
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

/** The numbered phases ("Phase 0" to "Phase 5"); the extensions come after the first application. */
const numbered = progress.phases.filter((p) => /^Phase \d+$/.test(p.n));

/** Milestones across the numbered phases, as listed on the Roadmap tab. */
export const totals = {
  done: sum(numbered.map((p) => p.done)),
  total: sum(numbered.map((p) => p.total)),
};

export const currentIndex = progress.phases.findIndex((p) => p.n === progress.current.phase);
export const currentPhase = progress.phases[currentIndex];

export const faults = {
  done: progress.faults.filter((f) => f.done).length,
  total: progress.faults.length,
};

/** How many numbered phases there are; the extensions are not counted. */
export const numberedPhases = numbered.length;

/** done: every milestone done. current: the phase being worked on. open: started, not finished. later: not started. */
export type StageState = 'done' | 'current' | 'open' | 'later';

export function stageState(index: number): StageState {
  const phase = progress.phases[index];
  if (phase.done === phase.total) return 'done';
  if (index === currentIndex) return 'current';
  if (phase.done > 0 || phase.items.some((item) => item.inProgress)) return 'open';
  return 'later';
}

/** Skills grouped by area, in the order the areas first appear. */
export function skillGroups(): { area: string; skills: Skill[] }[] {
  const areas = [...new Set(progress.skills.map((s) => s.area))];
  return areas.map((area) => ({ area, skills: progress.skills.filter((s) => s.area === area) }));
}

/** "Guided (1 of 5)": the level in words first, then its place on the scale. */
export function levelHead(level: Level): string {
  return `${level.name} (${level.n} of ${LEVEL_MAX})`;
}

/** The resume's skills: the tools marked for it, grouped by level, highest first. */
export function skillsByLevel(p: Progress = progress): { level: Level; tools: string[] }[] {
  return [...p.levels]
    .reverse()
    .filter((l) => l.n > 0)
    .map((level) => ({ level, tools: p.skills.filter((s) => s.resume && s.level === level.n).map((s) => s.tool) }))
    .filter((g) => g.tools.length > 0);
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
