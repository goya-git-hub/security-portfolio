// The resume is written once, in src/data/progress.json, and rendered three
// ways from it: the Resume tab, the plain text behind "Copy as text", and the
// PDF built at /resume.pdf. All three read the same fields in the same order.
import type { Progress, Resume, ResumeEntry } from './progress';
import { PdfWriter, type Rgb } from './pdf';

export const HEADINGS = {
  summary: 'Summary',
  skills: 'Skills',
  projects: 'Projects',
  experience: 'Experience',
  education: 'Education',
} as const;

export const PDF_PATH = '/resume.pdf';
export const PDF_FILENAME = 'Goya-resume.pdf';

// ---- plain text ---------------------------------------------------------

function entryText(e: ResumeEntry): string[] {
  const head = e.when ? `${e.title} (${e.when})` : e.title;
  return [head, ...e.points.map((p) => `- ${p}`)];
}

export function resumeText(r: Resume): string {
  const lines = [
    r.name,
    r.headline,
    r.contact.label,
    '',
    HEADINGS.summary.toUpperCase(),
    r.summary,
    '',
    HEADINGS.skills.toUpperCase(),
    ...r.skills.map((s) => `- ${s.area}: ${s.items}`),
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
const INK: Rgb = [17 / 255, 19 / 255, 24 / 255];
const MUTE: Rgb = [100 / 255, 106 / 255, 122 / 255];
const ACCENT: Rgb = [31 / 255, 79 / 255, 224 / 255];
const RULE: Rgb = [214 / 255, 217 / 255, 225 / 255];

const BODY = 10;
const BODY_LEADING = 14;
const BULLET_INDENT = 12;

function section(pdf: PdfWriter, title: string): void {
  pdf.gap(14, 40);
  pdf.text([{ text: title, font: 'bold', color: MUTE }], { size: 9.5, leading: 7 });
  pdf.rule(RULE, 2);
  pdf.gap(9);
}

function entries(pdf: PdfWriter, list: ResumeEntry[]): void {
  list.forEach((e, i) => {
    if (i > 0) pdf.gap(6, 30);
    pdf.split({ text: e.title, font: 'bold' }, e.when ? { text: e.when, color: MUTE } : null, 10.5, 9.5, 15);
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
  pdf.text([{ text: r.name, font: 'bold' }], { size: 24, leading: 20 });
  pdf.text([{ text: r.headline, color: MUTE }], { size: 11, leading: 15 });
  pdf.text([{ text: r.contact.label, color: ACCENT, href: r.contact.href }], { size: 10, leading: 12 });

  section(pdf, HEADINGS.summary);
  pdf.text([{ text: r.summary }], { size: BODY, leading: BODY_LEADING });

  section(pdf, HEADINGS.skills);
  for (const s of r.skills) {
    pdf.text([{ text: `${s.area}: `, font: 'bold' }, { text: s.items }], {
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
  pdf.text([{ text: r.note, color: MUTE }], { size: 9, leading: 12 });

  return pdf.bytes();
}
