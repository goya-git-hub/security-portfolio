// The diagram and practice records stand apart from study plans.
import raw from '../data/lab.json';
import { ALLOWED_HREF, isDate } from './content';
import type { Check, Status } from './progress';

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

interface LabData {
  updated: string;
  work: {
    id: string;
    title: string;
    topic: string;
    status: Status;
    text: string;
    link: string;
    href: string;
  }[];
  faults: Check[];
  lab: Lab;
  evidence: Evidence;
}

export const labData = raw as LabData;
const LAB_ICONS = ['server', 'laptop', 'terminal', 'chart'];

function check(): void {
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => {
    if (!ok) problems.push(message);
  };
  const p = labData;
  const statusOk = (s: string) => ['simulated', 'tested'].includes(s);
  need(isDate(p.updated), 'Invalid date for the lab update');
  need(p.faults.length > 0 && p.faults.every(f => typeof f.done === 'boolean' && !(f.done && f.inProgress)), 'Invalid fault list');
  need(statusOk(p.evidence.ticket.status), `evidence.ticket.status must be tested or simulated`);
  need(new Set(p.work.map((w) => w.id)).size === p.work.length, 'work: each item needs a unique id');
  for (const w of p.work) {
    need(/^work-[a-z0-9-]+$/.test(w.id), `work "${w.title}": invalid id`);
    need(statusOk(w.status), `work "${w.title}": invalid status`);
    need(ALLOWED_HREF.test(w.href), `work "${w.title}": invalid link`);
  }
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
    throw new Error(`src/data/lab.json has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
  }
}

check();

export const faults = {
  done: labData.faults.filter((f) => f.done).length,
  total: labData.faults.length,
};
