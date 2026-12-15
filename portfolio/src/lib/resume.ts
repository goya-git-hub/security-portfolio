// The resume is written once, in src/data/progress.json, and rendered three
// ways from it: the Resume tab, the plain text behind "Copy as text", and the
// PDF built at /resume.pdf. All three read the same fields in the same order.
import { levelHead, skillsByLevel, type Progress, type ResumeEntry } from './progress';
import { PdfWriter, type Rgb } from './pdf';

export const HEADINGS = {
  summary: 'Summary',
  skills: 'Skills',
  projects: 'Projects',
  experience: 'Experience',
  education: 'Education',
} as const;

export const PORTFOLIO = 'goya-portfolio.goya-is.workers.dev';
export const PDF_PATH = '/resume.pdf';
export const PDF_FILENAME = 'Goya-resume.pdf';

// ---- skills -------------------------------------------------------------

/** "Done by following" → "done by following", for use after a colon. */
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/**
 * The lines above the skills: how they are rated, then what each level shown
 * means, so a printed or forwarded copy explains itself. The levels are words
 * ("Guided (1 of 5)"), so they survive copying and applicant tracking systems.
 */
export function skillsIntro(p: Progress): string {
  const meanings = skillsByLevel(p).map((g) => `${g.level.name}: ${lowerFirst(g.level.means)}`);
  return [p.resume.skillsNote, ...meanings].join(' ');
}

// ---- plain text ---------------------------------------------------------

function entryText(e: ResumeEntry): string[] {
  const head = e.when ? `${e.title} (${e.when})` : e.title;
  return [head, ...e.points.map((p) => `- ${p}`)];
}

export function resumeText(p: Progress): string {
  const r = p.resume;
  const lines = [
    r.name,
    r.headline,
    PORTFOLIO,
    r.contact.label,
    '',
    HEADINGS.summary.toUpperCase(),
    r.summary,
    '',
    HEADINGS.skills.toUpperCase(),
    skillsIntro(p),
    ...skillsByLevel(p).map((g) => `- ${levelHead(g.level)}: ${g.tools.join(', ')}`),
    '',
    HEADINGS.projects.toUpperCase(),
    ...r.projects.flatMap((e, i) => [...(i > 0 ? [''] : []), ...entryText(e)]),
    '',
    HEADINGS.experience.toUpperCase(),
    ...r.experience.flatMap((e, i) => [...(i > 0 ? [''] : []), ...entryText(e)]),
    '',
    HEADINGS.education.toUpperCase(),
    r.education,
    '',
    r.note,
  ];
  return lines.join('\n');
}

// ---- PDF ----------------------------------------------------------------

// The page's palette, as fractions of 255.
const INK: Rgb = [38 / 255, 37 / 255, 33 / 255];
const MUTE: Rgb = [100 / 255, 94 / 255, 83 / 255];
const ACCENT: Rgb = [163 / 255, 63 / 255, 28 / 255];
const RULE: Rgb = [211 / 255, 205 / 255, 195 / 255];

const BODY = 10.5;
const BODY_LEADING = 14.5;
const BULLET_INDENT = 12;

function section(pdf: PdfWriter, title: string): void {
  pdf.gap(14, 40);
  pdf.text([{ text: title, font: 'bold', color: ACCENT }], { size: 11, leading: 8 });
  pdf.rule(RULE, 2);
  pdf.gap(10);
}

function entries(pdf: PdfWriter, list: ResumeEntry[]): void {
  list.forEach((e, i) => {
    if (i > 0) pdf.gap(6, 30);
    pdf.split({ text: e.title, font: 'bold' }, e.when ? { text: e.when, color: MUTE } : null, 11, 9.5, 16);
    for (const point of e.points) {
      pdf.text([{ text: point }], { size: BODY, leading: BODY_LEADING, indent: BULLET_INDENT, marker: { text: '•', color: MUTE } });
      pdf.gap(2);
    }
  });
}

/** Letter size, single column, selectable text: what Canadian employers expect (roadmap 4.1.3). */
export function resumePdf(p: Progress): Uint8Array {
  const r = p.resume;
  const pdf = new PdfWriter({
    width: 612,
    height: 792,
    margin: 54,
    title: `${r.name}, resume`,
    author: r.name,
    lang: 'en-CA',
    date: p.updated,
    ink: INK,
  });

  pdf.gap(18);
  pdf.text([{ text: r.name, font: 'bold' }], { size: 24, leading: 22 });
  pdf.text([{ text: r.headline, color: MUTE }], { size: 11, leading: 15 });
  pdf.text([{ text: PORTFOLIO, color: ACCENT, href: `https://${PORTFOLIO}/` }], { size: 10, leading: 13 });
  pdf.text([{ text: r.contact.label, color: ACCENT, href: r.contact.href }], { size: 10, leading: 12 });

  section(pdf, HEADINGS.summary);
  pdf.text([{ text: r.summary }], { size: BODY, leading: BODY_LEADING });

  section(pdf, HEADINGS.skills);
  pdf.text([{ text: skillsIntro(p), color: MUTE }], { size: 9.5, leading: 13 });
  pdf.gap(4);
  for (const g of skillsByLevel(p)) {
    pdf.text([{ text: `${levelHead(g.level)}: `, font: 'bold' }, { text: g.tools.join(', ') }], {
      size: BODY,
      leading: BODY_LEADING,
      indent: BULLET_INDENT,
      marker: { text: '•', color: MUTE },
    });
    pdf.gap(2);
  }

  section(pdf, HEADINGS.projects);
  entries(pdf, r.projects);

  section(pdf, HEADINGS.experience);
  entries(pdf, r.experience);

  section(pdf, HEADINGS.education);
  pdf.text([{ text: r.education }], { size: BODY, leading: BODY_LEADING });

  pdf.gap(14);
  pdf.text([{ text: r.note, color: MUTE }], { size: 9.5, leading: 13 });

  return pdf.bytes();
}
