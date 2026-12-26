export const MAX_FILE = 20 * 1024 * 1024;
export const MAX_FILES = 8;
export type DocProblem = 'type' | 'size' | 'scanned' | 'broken';
export class DocError extends Error {
  readonly problem: DocProblem;
  constructor(problem: DocProblem) { super(problem); this.problem = problem; }
}
const starts = (b: Uint8Array, sig: number[]) => sig.every((v, i) => b[i] === v);

/** Files are read inside the browser. Only extracted text can leave the device, and only after consent. */
export async function readDocument(file: File): Promise<string> {
  if (file.size > MAX_FILE) throw new DocError('size');
  const ext = file.name.toLowerCase().split('.').pop();
  if (ext === 'txt' || ext === 'md') return (await file.text()).trim();
  if (ext !== 'pdf' && ext !== 'docx') throw new DocError('type');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The name can lie; the first bytes tell what the file really is.
  if (!starts(bytes, ext === 'pdf' ? [0x25, 0x50, 0x44, 0x46] : [0x50, 0x4b])) throw new DocError('type');
  let text: string;
  try { text = ext === 'pdf' ? await readPdf(bytes) : await readDocx(bytes); } catch { throw new DocError('broken'); }
  if (text.replace(/\s/g, '').length < 40) throw new DocError('scanned');
  return text.trim();
}

async function readPdf(data: Uint8Array): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  const pages: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 300); i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    let line = '', y: number | undefined, x0 = 0;
    const lines: { x: number; text: string }[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      const iy = item.transform[5] as number;
      if (y !== undefined && Math.abs(iy - y) > 3) { lines.push({ x: x0, text: line }); line = ''; }
      if (!line) x0 = item.transform[4] as number;
      line += item.str; y = iy;
    }
    if (line) lines.push({ x: x0, text: line });
    // Indentation carries the hierarchy of a syllabus, so keep it.
    const left = Math.min(...lines.filter((l) => l.text.trim()).map((l) => l.x));
    pages.push(lines.map((l) => ' '.repeat(Math.max(0, Math.min(12, Math.round((l.x - left) / 9)))) + l.text.trim()).join('\n'));
  }
  await task.destroy();
  return pages.join('\n');
}

async function readDocx(bytes: Uint8Array): Promise<string> {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer as ArrayBuffer });
  // Parsed as an inert document: nothing in it runs or loads.
  const doc = new DOMParser().parseFromString(value, 'text/html');
  const out: string[] = [];
  const walk = (el: Element, depth: number) => {
    for (const c of el.children) {
      if (/^H[1-6]$/.test(c.tagName) || c.tagName === 'P') out.push(c.textContent ?? '');
      else if (c.tagName === 'LI') {
        const own = [...c.childNodes].filter((n) => !(n instanceof Element && /^[UO]L$/.test(n.tagName))).map((n) => n.textContent).join('');
        out.push(`${'  '.repeat(depth - 1)}- ${own.trim()}`);
        walk(c, depth);
      } else if (c.tagName === 'TR') out.push([...c.children].map((x) => x.textContent?.trim()).filter(Boolean).join('  '));
      else walk(c, /^[UO]L$/.test(c.tagName) ? depth + 1 : depth);
    }
  };
  walk(doc.body, 0);
  return out.join('\n');
}
