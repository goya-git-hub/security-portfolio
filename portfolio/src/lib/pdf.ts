// A small PDF writer for the resume, built at build time with no extra
// packages. It uses Helvetica and Helvetica-Bold, two of the fonts every PDF
// reader already has, so nothing is embedded and the text copies out cleanly.
// It supports what a one-column resume needs: wrapped text in two weights,
// colours, hairline rules, clickable links, and page breaks.

export type FontKey = 'regular' | 'bold';
export type Rgb = readonly [number, number, number];

export interface Run {
  text: string;
  font?: FontKey;
  color?: Rgb;
  href?: string;
}

// Glyph widths in thousandths of the font size, for character codes 32 to 126.
// Taken from the Adobe font metrics for the two fonts.
// prettier-ignore
const HELVETICA = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
// prettier-ignore
const HELVETICA_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611,
  611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

// Characters outside plain ASCII that the fonts' standard encoding
// (WinAnsiEncoding) can print, with their byte and their widths
// [regular, bold]. Anything else stops the build, so a character never turns
// into a question mark unnoticed.
const EXTRA: Record<string, [number, number, number]> = {
  '€': [0x80, 556, 556], '‚': [0x82, 222, 278], '„': [0x84, 333, 500], '…': [0x85, 1000, 1000],
  '‘': [0x91, 222, 278], '’': [0x92, 222, 278], '“': [0x93, 333, 500], '”': [0x94, 333, 500],
  '•': [0x95, 350, 350], '–': [0x96, 556, 556], '—': [0x97, 1000, 1000], '™': [0x99, 1000, 1000],
  ' ': [0xa0, 278, 278], '©': [0xa9, 737, 737], '®': [0xae, 737, 737], '°': [0xb0, 400, 400],
  '·': [0xb7, 278, 278], 'é': [0xe9, 556, 556], 'è': [0xe8, 556, 556], 'à': [0xe0, 556, 556],
  'ç': [0xe7, 500, 556], 'ô': [0xf4, 556, 611], 'É': [0xc9, 667, 667],
};

function encodeChar(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 32 && code <= 126) return code;
  const extra = EXTRA[ch];
  if (extra) return extra[0];
  throw new Error(`Resume PDF: the character "${ch}" (U+${code.toString(16).toUpperCase().padStart(4, '0')}) cannot be printed in the PDF's standard font. Replace it in src/data/progress.json.`);
}

function charWidth(ch: string, font: FontKey): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 32 && code <= 126) return (font === 'bold' ? HELVETICA_BOLD : HELVETICA)[code - 32];
  const extra = EXTRA[ch];
  if (extra) return font === 'bold' ? extra[2] : extra[1];
  return 556;
}

export function measure(text: string, font: FontKey, size: number): number {
  let units = 0;
  for (const ch of text) units += charWidth(ch, font);
  return (units * size) / 1000;
}

/** A PDF literal string: printable ASCII as is, everything else as an octal escape. */
function pdfString(text: string): string {
  let out = '(';
  for (const ch of text) {
    const byte = encodeChar(ch);
    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) out += `\\${String.fromCharCode(byte)}`;
    else if (byte >= 32 && byte <= 126) out += String.fromCharCode(byte);
    else out += `\\${byte.toString(8).padStart(3, '0')}`;
  }
  return `${out})`;
}

/**
 * A string for the document information (title, author). Viewers read these
 * as PDFDocEncoding, not WinAnsi, so anything beyond printable ASCII is
 * written as UTF-16 with a byte-order mark.
 */
function infoString(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return pdfString(text);
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
  return `<${hex}>`;
}

/** A link address. PDF link actions accept 7-bit ASCII only. */
function uriString(uri: string): string {
  if (!/^[\x21-\x7e]+$/.test(uri)) {
    throw new Error(`Resume PDF: the link "${uri}" must be plain ASCII with no spaces. Fix it in src/data/progress.json.`);
  }
  return pdfString(uri);
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();
const rgb = (c: Rgb) => c.map((v) => num(v)).join(' ');

interface Token {
  text: string;
  font: FontKey;
  color: Rgb;
  href?: string;
  space: boolean;
}

interface Page {
  ops: string[];
  links: { rect: [number, number, number, number]; uri: string }[];
}

export interface PdfOptions {
  width: number;
  height: number;
  margin: number;
  title: string;
  author: string;
  lang: string;
  /** YYYY-MM-DD, written as the creation date so every build of the same data is identical. */
  date: string;
  ink: Rgb;
}

export interface TextOptions {
  size: number;
  leading: number;
  /** Extra left offset for every line. */
  indent?: number;
  /** Text drawn in the indent of the first line only, such as a bullet. */
  marker?: Run;
}

export class PdfWriter {
  private pages: Page[] = [];
  private page!: Page;
  /** Baseline of the next line, measured up from the bottom edge. */
  y = 0;

  constructor(private readonly o: PdfOptions) {
    this.newPage();
  }

  get left(): number {
    return this.o.margin;
  }

  get right(): number {
    return this.o.width - this.o.margin;
  }

  private newPage(): void {
    this.page = { ops: [], links: [] };
    this.pages.push(this.page);
    this.y = this.o.height - this.o.margin;
  }

  /** Moves down by `space` points, starting a new page when the next block would not fit. */
  gap(space: number, keepWithNext = 0): void {
    this.y -= space;
    if (this.y - keepWithNext < this.o.margin) this.newPage();
  }

  private ensure(height: number): void {
    if (this.y - height < this.o.margin) this.newPage();
  }

  private drawLine(tokens: Token[], x: number, size: number): void {
    // Merge neighbouring tokens that share a style into one text operation.
    const groups: Token[] = [];
    for (const t of tokens) {
      const last = groups[groups.length - 1];
      if (last && last.font === t.font && last.color === t.color && last.href === t.href) {
        last.text += (t.space ? ' ' : '') + t.text;
      } else {
        groups.push({ ...t, text: (t.space && groups.length > 0 ? ' ' : '') + t.text });
      }
    }
    let ops = `BT ${num(x)} ${num(this.y)} Td`;
    let cursor = x;
    for (const g of groups) {
      const fontRef = g.font === 'bold' ? '/F2' : '/F1';
      ops += ` ${fontRef} ${num(size)} Tf ${rgb(g.color)} rg ${pdfString(g.text)} Tj`;
      const w = measure(g.text, g.font, size);
      if (g.href) {
        const lead = g.text.startsWith(' ') ? measure(' ', g.font, size) : 0;
        this.page.links.push({ rect: [cursor + lead, this.y - size * 0.25, cursor + w, this.y + size * 0.8], uri: g.href });
      }
      cursor += w;
    }
    this.page.ops.push(`${ops} ET`);
  }

  /** Writes wrapped text and moves the cursor below it. */
  text(runs: Run[], opt: TextOptions): void {
    const indent = opt.indent ?? 0;
    const x = this.left + indent;
    const maxWidth = this.right - x;
    const tokens: Token[] = [];
    // A space at the end of one run (such as a bold label) carries over to
    // the first word of the next run.
    let pendingSpace = false;
    for (const run of runs) {
      const font = run.font ?? 'regular';
      const color = run.color ?? this.o.ink;
      // Break only at ordinary spaces, so a no-break space keeps words together.
      const words = run.text.split(/([ \t\n\r]+)/);
      for (const w of words) {
        if (w === '') continue;
        if (/^[ \t\n\r]+$/.test(w)) {
          pendingSpace = true;
          continue;
        }
        tokens.push({ text: w, font, color, href: run.href, space: pendingSpace && tokens.length > 0 });
        pendingSpace = false;
      }
    }

    const lines: Token[][] = [];
    let line: Token[] = [];
    let width = 0;
    for (const t of tokens) {
      if (measure(t.text, t.font, opt.size) > maxWidth) {
        throw new Error(`Resume PDF: "${t.text}" is too long to fit on one line. Shorten it in src/data/progress.json.`);
      }
      const add = (t.space && line.length > 0 ? measure(' ', t.font, opt.size) : 0) + measure(t.text, t.font, opt.size);
      if (line.length > 0 && width + add > maxWidth) {
        lines.push(line);
        line = [{ ...t, space: false }];
        width = measure(t.text, t.font, opt.size);
      } else {
        line.push(line.length === 0 ? { ...t, space: false } : t);
        width += line.length === 1 ? measure(t.text, t.font, opt.size) : add;
      }
    }
    if (line.length > 0) lines.push(line);

    lines.forEach((l, i) => {
      this.ensure(0);
      if (i === 0 && opt.marker) {
        const m = opt.marker;
        this.drawLine([{ text: m.text, font: m.font ?? 'regular', color: m.color ?? this.o.ink, space: false }], this.left, opt.size);
      }
      this.drawLine(l, x, opt.size);
      this.y -= opt.leading;
    });
  }

  /** One line with text on the left and shorter text set flush right. */
  split(leftRun: Run, rightRun: Run | null, size: number, rightSize: number, leading: number): void {
    this.ensure(0);
    const font = leftRun.font ?? 'regular';
    const leftWidth = measure(leftRun.text, font, size);
    const rightWidth = rightRun && rightRun.text ? measure(rightRun.text, rightRun.font ?? 'regular', rightSize) : 0;
    if (leftWidth + (rightWidth > 0 ? 12 + rightWidth : 0) > this.right - this.left) {
      throw new Error(`Resume PDF: "${leftRun.text}" and "${rightRun?.text ?? ''}" do not fit on one line. Shorten one in src/data/progress.json.`);
    }
    this.drawLine([{ text: leftRun.text, font, color: leftRun.color ?? this.o.ink, space: false }], this.left, size);
    if (rightRun && rightRun.text) {
      const rf = rightRun.font ?? 'regular';
      const w = measure(rightRun.text, rf, rightSize);
      this.drawLine([{ text: rightRun.text, font: rf, color: rightRun.color ?? this.o.ink, space: false }], this.right - w, rightSize);
    }
    this.y -= leading;
  }

  /** A hairline rule across the text column, `offset` points above the cursor. */
  rule(color: Rgb, offset: number): void {
    const y = this.y + offset;
    this.page.ops.push(`${rgb(color)} RG 0.6 w ${num(this.left)} ${num(y)} m ${num(this.right)} ${num(y)} l S`);
  }

  /** The finished file. */
  bytes(): Uint8Array {
    const objects: string[] = [];
    const add = (body: string) => {
      objects.push(body);
      return objects.length;
    };

    const catalog = add('');
    const pagesRef = add('');
    const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const compactDate = this.o.date.replaceAll('-', '');
    const info = add(
      `<< /Title ${infoString(this.o.title)} /Author ${infoString(this.o.author)} /CreationDate (D:${compactDate}000000Z) /ModDate (D:${compactDate}000000Z) >>`,
    );

    const kids: number[] = [];
    for (const page of this.pages) {
      const stream = page.ops.join('\n');
      const contents = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      const annots = page.links.map((l) =>
        add(
          `<< /Type /Annot /Subtype /Link /Rect [${l.rect.map(num).join(' ')}] /Border [0 0 0] /A << /S /URI /URI ${uriString(l.uri)} >> >>`,
        ),
      );
      kids.push(
        add(
          `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 ${this.o.width} ${this.o.height}] ` +
            `/Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${contents} 0 R` +
            (annots.length ? ` /Annots [${annots.map((a) => `${a} 0 R`).join(' ')}]` : '') +
            ' >>',
        ),
      );
    }
    objects[catalog - 1] =
      `<< /Type /Catalog /Pages ${pagesRef} 0 R /Lang ${pdfString(this.o.lang)} /ViewerPreferences << /DisplayDocTitle true >> >>`;
    objects[pagesRef - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

    // Every character below is one byte, so string length equals byte offset.
    let out = '%PDF-1.4\n%âãÏÓ\n';
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
