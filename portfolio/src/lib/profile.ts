// Public, reviewed records only. Coursework and awards do not assign proficiency.
import data from '../data/profile.json';
import ratings from '../data/skills.json';
import { ALLOWED_HREF, isDate, listJoin, longDate, monthYear } from './content';

export interface ResumeEntry {
  id?: string;
  title: string;
  when?: string;
  points: string[];
}

interface Education {
  id: string;
  title: string;
  institution?: string;
  credentials?: { program: string; type: string; awarded: string; honour?: string }[];
  subjects: string[];
  courses: { code?: string; title: string; outcome?: string }[];
  resume?: boolean;
}

interface Certification {
  id: string;
  title: string;
  issuer: string;
  awarded: string;
  expires?: string;
  verification?: string;
  resume?: boolean;
}

interface Profile {
  name: string;
  interests: string[];
  contact: { label: string; href: string };
  intro: string;
  /** One sentence naming the role and location, or blank to leave it off the site. */
  lookingFor: string;
  /** Direct contact link, or blank. `label` is the text shown in the footer. */
  reach: { label: string; href: string };
  experience: ResumeEntry[];
  projects: ResumeEntry[];
  education: Education[];
  certifications: Certification[];
  resume: { updated: string; summary: string; skills: string[]; labProject?: ResumeEntry };
}

export interface Skill {
  id: string;
  tool: string;
  area: string;
  level: number;
  did: string;
  sources: string[];
  note?: { id: string; context: string; result: string };
  basis?: string;
  realWork?: string;
}

export const profile: Profile = data;
export const interests = listJoin(profile.interests.map((topic, i) => i ? topic.toLowerCase() : topic));
export const LEVEL_MAX = 5;
export const { levels } = ratings;
export const skills: Skill[] = ratings.skills;

if (!isDate(profile.resume.updated) || !ALLOWED_HREF.test(profile.contact.href) || !profile.contact.href.startsWith('https://')) {
  throw new Error('Check the profile contact and résumé date');
}
// Direct contact is opt-in: a LinkedIn profile or an email address meant for the
// public. The privacy check rejects email domains it has not been told to allow.
const CONTACT_HREF = /^(https:\/\/www\.linkedin\.com\/in\/[A-Za-z0-9-]+\/?|mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})$/;
const { reach, lookingFor } = profile;
if (Boolean(reach.href) !== Boolean(reach.label.trim()) || (reach.href && !CONTACT_HREF.test(reach.href))) {
  throw new Error('Set both parts of the contact link, using a LinkedIn profile or a mailto: address');
}
if (/[[\]<>]/.test(lookingFor + reach.label)) throw new Error('Replace the placeholder text in lookingFor or reach');
if (levels.length !== LEVEL_MAX + 1 || levels.some((l, i) => l.n !== i || !l.name.trim() || !l.means.trim())) {
  throw new Error('Explain each level in order, from 0 to 5');
}
if (new Set(skills.map(s => s.id)).size !== skills.length || new Set(skills.map(s => s.tool)).size !== skills.length) {
  throw new Error('Every skill needs a unique ID and name');
}
for (const s of skills) {
  if (!Number.isInteger(s.level) || s.level < 1 || s.level > LEVEL_MAX || !s.did.trim()) {
    throw new Error('Rated skills require a demonstrated task and a level from 1 to 5 for ' + s.id);
  }
  if (s.level >= 2 && !s.basis?.trim()) throw new Error('Missing rating evidence for ' + s.id);
  if (s.level >= 4 && !s.realWork?.trim()) throw new Error('Missing workplace evidence for ' + s.id);
}

export function selectSkills(ids: string[]) {
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate skill selection');
  return ids.map(id => {
    const skill = skills.find(s => s.id === id);
    if (!skill) throw new Error('Unknown skill ID ' + id);
    return skill;
  });
}
export const featured = selectSkills(ratings.featured);
const others = skills.filter(s => !featured.includes(s));
export const skillGroups = [...new Set(others.map(s => s.area))].map(area => ({
  area, skills: others.filter(s => s.area === area),
}));

// Cloudflare can initialise this module at Unix time zero during prerendering.
// Use the reviewed résumé date when there is no running clock.
const now = Date.now();
const asOf = now === 0 ? profile.resume.updated : new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Vancouver', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(now);

// Group academic credentials by institution. Subjects can also stand alone.
export const education = profile.education.map(e => {
  const subjects = listJoin(e.subjects);
  const credentials = (e.credentials ?? []).map(c => {
    if (!c.type.trim() || !c.program.trim() || c.awarded > asOf.slice(0, 7)) {
      throw new Error('Check academic credential for ' + e.id);
    }
    return { ...c, date: monthYear(c.awarded) };
  });
  return { ...e, credentials, summary: subjects ? subjects + '.' : e.institution ?? e.title };
});

// Show the award dates even between builds. Omit expired awards from the current résumé.
export const certifications = profile.certifications.map(c => {
  if (!c.issuer.trim() || !isDate(c.awarded) || c.awarded > asOf ||
    (c.expires && (!isDate(c.expires) || c.expires < c.awarded))) {
    throw new Error('Check credential issuer and award dates for ' + c.id);
  }
  // Keep verification links opt-in and subject to the site's reviewed link policy.
  if (c.verification && !ALLOWED_HREF.test(c.verification)) throw new Error('Unreviewed credential link for ' + c.id);
  const dates = longDate(c.awarded) + (c.expires ? ' to ' + longDate(c.expires) : '');
  return { ...c, dates, line: [c.title, c.issuer, dates].join(' · ') };
});

const selected = selectSkills(profile.resume.skills);
export const resumeSkills = [...levels].reverse().map(level => ({
  level, tools: selected.filter(s => s.level === level.n).map(s => s.tool),
})).filter(group => group.tools.length);

export const resume = {
  name: profile.name,
  headline: profile.interests.join(' · '),
  contact: profile.contact,
  updated: profile.resume.updated,
  summary: profile.resume.summary,
  experience: profile.experience,
  projects: [...profile.projects, ...(profile.resume.labProject ? [profile.resume.labProject] : [])],
  education: education.filter(e => e.resume).map(e => {
    if (!e.credentials.length) {
      return {
        title: [e.title, e.institution].filter(Boolean).join(' · '),
        points: e.subjects.length ? [e.summary] : [],
      };
    }
    return {
      title: e.institution || e.title,
      points: e.credentials.map(c => [c.type + ' in ' + c.program, c.date, c.honour].filter(Boolean).join(' · ')),
    };
  }),
  certifications: certifications.filter(c => c.resume && (!c.expires || c.expires >= asOf)).map(c => c.line),
};
