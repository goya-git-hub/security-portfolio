// Count only the milestones in numbered phases. The roadmap can be paused
// or empty without changing the published work, skills or résumé.
import raw from '../data/progress.json';
import { ALLOWED_HREF, isDate } from './content';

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

interface ProgressData {
  planned: { tool: string; goal: string; domain: string }[];
  references: Record<string, string[]>;
  current?: {
    phase: string;
    section: string;
    title: string;
    status: Status;
    next: string;
  };
  phases: PhaseData[];
  cases: CaseStudy[];
  timeline: Milestone[];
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

function check(): void {
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const p = progress;

  for (const phase of p.phases) {
    need(phase.items.length > 0, phase.n + ' has no milestones');
    for (const c of phase.items) {
      need(typeof c.done === 'boolean', 'Invalid milestone ' + c.item);
      need(c.inProgress === undefined || typeof c.inProgress === 'boolean', 'Invalid progress for ' + c.item);
      need(!(c.done && c.inProgress), 'Completed milestone still in progress ' + c.item);
    }
  }
  const statusOk = (s: string) => (STATUSES as readonly string[]).includes(s);
  if (p.current) {
    need(p.phases.some(phase => phase.n === p.current?.phase), 'Unknown current phase');
    need(statusOk(p.current.status), 'Invalid status for current study');
  }
  for (const c of p.cases) {
    need(statusOk(c.status), `case "${c.title}": status is not tested, simulated or planned`);
    need(!c.href || ALLOWED_HREF.test(c.href), `case "${c.title}": href must be #section or a github.com/goya-git-hub address`);
  }
  for (const m of p.timeline) need(isDate(m.date), `timeline "${m.label}": "${m.date}" is not a real YYYY-MM-DD date`);
  // The page says "N milestones since <first date>", so the list must run oldest first.
  p.timeline.forEach((m, i) => {
    if (i > 0) need(m.date >= p.timeline[i - 1].date, `timeline "${m.label}" is dated before the milestone above it; list oldest first`);
  });
  if (problems.length > 0) {
    throw new Error(`src/data/progress.json has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  }
}

check();

// ---- derived figures ----------------------------------------------------

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** The numbered phases ("Phase 0" to "Phase 5"); the extensions come after the first application. */
const numbered = progress.phases.filter((p) => /^Phase \d+$/.test(p.n));

/** Milestones across the numbered phases, as listed on the Roadmap tab. */
export const totals = {
  done: sum(numbered.map((p) => p.done)),
  total: sum(numbered.map((p) => p.total)),
};

export const currentIndex = progress.phases.findIndex((p) => p.n === progress.current?.phase);
