import { studies } from '../data/studies';
import { labData } from './lab';
import { skills } from './profile';
import { ALLOWED_HREF } from './content';

// Public work is opt-in. A résumé entry or rating alone never creates an evidence link.
const repo = 'https://github.com/goya-git-hub/security-portfolio/';
const artifacts = [
  { id: 'code', title: 'Portfolio', path: 'tree/main/portfolio/src' },
  { id: 'pull-request', title: 'Dependency checks · PR #18', path: 'pull/18' },
  { id: 'site-checks', title: 'Site test script', path: 'blob/main/.github/scripts/check-site.mjs' },
  { id: 'checks-workflow', title: 'Build and deployment workflow', path: 'blob/main/.github/workflows/dependency-checks.yml' },
  { id: 'builds', title: 'Build history', path: 'actions/workflows/dependency-checks.yml' },
  { id: 'secret-scan', title: 'Secret scan hook', path: 'blob/main/.githooks/pre-commit' },
  { id: 'handbook', title: 'Service desk handbook', path: 'blob/main/company/handbook/service-desk.md' },
  { id: 'company-site', title: 'Wexmoor', path: 'tree/main/site/src' },
  { id: 'support-cases', title: 'Published cases · PR #14', path: 'pull/14' },
].map(({ id, title, path }) => ({ id, title, href: repo + path }));

const { ticket, article } = labData.evidence;
const sources = [
  ...artifacts,
  ...studies.map(s => ({ id: s.slug, title: s.title, href: s.href })),
  ...[ticket, article, { id: 'lab-title', title: labData.lab.title }].map(s => ({
    id: s.id, title: s.title, href: '#' + s.id,
  })),
];
const index = new Map(sources.map(s => [s.id, s]));
if (index.size !== sources.length || sources.some(s => !/^[a-z0-9-]+$/.test(s.id))) {
  throw new Error('Evidence IDs must be unique and safe for links');
}
if (artifacts.some(a => !ALLOWED_HREF.test(a.href))) throw new Error('Unreviewed project link');

export function source(id: string) {
  const record = index.get(id);
  if (!record) throw new Error('Unknown evidence ID ' + id);
  return record;
}

export const selectedWork = [
  { title: 'Portfolio development', summary: 'Code and deployment checks for two Cloudflare sites.', href: '#delivery' },
  { ...source('handbook'), summary: 'Wexmoor’s service catalogue, priority matrix and ticket templates.' },
];

const notes = new Set<string>();
for (const s of skills) {
  if (new Set(s.sources).size !== s.sources.length) throw new Error('Repeated evidence for ' + s.id);
  s.sources.forEach(source);
  if (s.note) {
    const { id, context, result } = s.note;
    if (notes.has(id) || !/^work-[a-z0-9-]+$/.test(id) || !context.trim() || !result.trim() || s.sources.length) {
      throw new Error('Check practice note for ' + s.id);
    }
    notes.add(id);
  }
}
