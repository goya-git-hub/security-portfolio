import { studies } from '../data/studies';
import { labData } from './lab';
import { profile, education, certifications, skills } from './profile';

// Link by stable ID. Renaming a tool or linking a second source preserves the first.
export const records = [
  ...profile.experience.map(e => ({ ...e, kind: 'Work experience' })),
  ...profile.projects.map(e => ({ ...e, kind: 'Personal project' })),
];
export const selectedWork = records.filter(item => item.featured);
const { ticket, article } = labData.evidence;
const sources = [
  ...records, ...education, ...certifications, ...labData.work,
  ticket, article, { id: 'lab-title', title: labData.lab.title },
].map(s => ({ id: s.id, title: s.title, href: '#' + s.id })).concat(
  studies.map(s => ({ id: s.slug, title: s.title, href: s.href })),
);
const index = new Map(sources.map(s => [s.id, s]));
if (index.size !== sources.length || sources.some(s => !/^[a-z0-9-]+$/.test(s.id))) {
  throw new Error('Evidence IDs must be unique and safe for links');
}
export function source(id: string) {
  const record = index.get(id);
  if (!record) throw new Error('Unknown evidence ID ' + id);
  return record;
}
for (const s of skills) {
  if (new Set(s.sources).size !== s.sources.length) throw new Error('Repeated evidence for ' + s.id);
  s.sources.forEach(source);
}
