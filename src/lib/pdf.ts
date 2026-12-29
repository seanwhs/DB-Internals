/** Minimal text-only PDF writer (ASCII, Courier). No dependency needed. */
export function buildPdf(title: string, lines: string[]): string {
  const wrapped = [title, '', ...lines].flatMap((l) => l.match(/.{1,80}(\s|$)|.{1,80}/g) ?? ['']);
  const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').replace(/[\\()]/g, '\\$&');
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += 52) pages.push(wrapped.slice(i, i + 52));
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>',
  ];
  pages.forEach((p, i) => {
    const body = `BT /F1 10 Tf 14 TL 50 790 Td ${p.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
    objs.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`,
      `<< /Length ${body.length} >>\nstream\n${body}\nendstream`,
    );
  });
  let out = '%PDF-1.4\n';
  const offsets = objs.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  return `${out}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
}
