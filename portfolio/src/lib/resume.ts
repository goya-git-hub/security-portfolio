// The HTML, copyable text and PDF share one ordered selection of public content.
import { resume, resumeSkills, type ResumeEntry } from './profile';
import { PdfWriter, type Rgb } from './pdf';

export const PORTFOLIO = 'goya-portfolio.goya-is.workers.dev';
export const PDF_PATH = '/resume.pdf';
export const PDF_FILENAME = 'Goya-resume.pdf';

type ResumeSection =
  | { heading: string; kind: 'paragraphs'; items: string[] }
  | { heading: string; kind: 'entries'; items: ResumeEntry[] }
  | { heading: string; kind: 'skills'; items: { label: string; tools: string }[] };

const sections: ResumeSection[] = [
  { heading: 'Summary', kind: 'paragraphs', items: [resume.summary].filter(Boolean) },
  { heading: 'Experience', kind: 'entries', items: resume.experience },
  {
    heading: 'Skills',
    kind: 'skills',
    items: resumeSkills.map(({ level, tools }) => ({ label: level.name, tools: tools.join(', ') })),
  },
  { heading: 'Projects', kind: 'entries', items: resume.projects },
  { heading: 'Education', kind: 'paragraphs', items: resume.education },
  { heading: 'Certifications', kind: 'paragraphs', items: resume.certifications },
];

export const resumeSections = sections.filter((section) => section.items.length > 0);

export function resumeText(): string {
  const lines = [resume.name, resume.headline, PORTFOLIO, resume.contact.label];
  for (const section of resumeSections) {
    lines.push('', section.heading.toUpperCase());
    if (section.kind === 'entries') {
      section.items.forEach((entry, i) => {
        if (i > 0) lines.push('');
        lines.push(entry.when ? `${entry.title} (${entry.when})` : entry.title);
        lines.push(...entry.points.map((point) => `- ${point}`));
      });
    } else if (section.kind === 'skills') {
      lines.push(...section.items.map(({ label, tools }) => `${label} · ${tools}`));
    } else {
      lines.push(...section.items);
    }
  }
  return lines.join('\n');
}

// ---- PDF ----------------------------------------------------------------

const INK: Rgb = [38 / 255, 37 / 255, 33 / 255];
const MUTE: Rgb = [100 / 255, 94 / 255, 83 / 255];
const ACCENT: Rgb = [163 / 255, 63 / 255, 28 / 255];
const RULE: Rgb = [211 / 255, 205 / 255, 195 / 255];

const BODY = { size: 10.5, leading: 14.5 };

function entries(pdf: PdfWriter, list: ResumeEntry[]): void {
  list.forEach((entry, i) => {
    if (i > 0) pdf.gap(8, 32);
    pdf.split({ text: entry.title, font: 'bold' }, entry.when ? { text: entry.when, color: MUTE } : null, 11, 9.5, 16);
    entry.points.forEach((point, j) => {
      if (j > 0) pdf.gap(2);
      pdf.text([{ text: point }], { ...BODY, indent: 12, marker: { text: '•', color: MUTE } });
    });
  });
}

/** Letter size, single column, selectable text. */
export function resumePdf(): Uint8Array {
  const pdf = new PdfWriter({
    width: 612,
    height: 792,
    margin: 54,
    title: `${resume.name}, résumé`,
    author: resume.name,
    lang: 'en-CA',
    date: resume.updated,
    ink: INK,
  });

  pdf.gap(18);
  pdf.text([{ text: resume.name, font: 'bold' }], { size: 24, leading: 22 });
  pdf.text([{ text: resume.headline, color: MUTE }], { size: 11, leading: 15 });
  pdf.text([{ text: PORTFOLIO, color: ACCENT, href: `https://${PORTFOLIO}/` }], { size: 10, leading: 13 });
  pdf.text([{ text: resume.contact.label, color: ACCENT, href: resume.contact.href }], { size: 10, leading: 12 });

  for (const section of resumeSections) {
    pdf.gap(14, section.kind === 'entries' ? 50 : 34);
    pdf.text([{ text: section.heading, font: 'bold', color: ACCENT }], { size: 11, leading: 8 });
    pdf.rule(RULE, 2);
    pdf.gap(10);
    if (section.kind === 'entries') {
      entries(pdf, section.items);
    } else if (section.kind === 'skills') {
      section.items.forEach(({ label, tools }, i) => {
        if (i > 0) pdf.gap(3);
        pdf.text([{ text: label, font: 'bold' }, { text: ' · ' + tools }], BODY);
      });
    } else {
      section.items.forEach((text, i) => {
        if (i > 0) pdf.gap(3);
        pdf.text([{ text }], BODY);
      });
    }
  }
  return pdf.bytes();
}
