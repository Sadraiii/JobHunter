import { AlignmentType, Document, Packer, Paragraph, TextRun } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export type LetterInput = {
  senderName: string;
  senderLines: string[]; // email, phone, city
  recipient: string; // company
  jobTitle: string;
  body: string;
  date?: Date;
};

export function danishDate(d = new Date()) {
  return new Intl.DateTimeFormat("da-DK", { day: "numeric", month: "long", year: "numeric", timeZone: process.env.APP_TIMEZONE ?? "Europe/Copenhagen" }).format(d);
}

function paragraphs(body: string) {
  return body.replace(/\r\n?/g, "\n").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
}

export async function letterToDocx(input: LetterInput) {
  const font = "Calibri";
  const children: Paragraph[] = [
    new Paragraph({ children: [new TextRun({ text: input.senderName, bold: true, size: 28, font })], spacing: { after: 40 } }),
    ...input.senderLines.filter(Boolean).map((l) => new Paragraph({ children: [new TextRun({ text: l, size: 20, font, color: "555555" })] })),
    new Paragraph({ text: "", spacing: { after: 200 } }),
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [new TextRun({ text: [input.recipient, danishDate(input.date)].filter(Boolean).join("  ·  "), size: 20, font, color: "555555" })],
      spacing: { after: 360 },
    }),
  ];
  for (const p of paragraphs(input.body)) {
    const lines = p.split("\n");
    children.push(
      new Paragraph({
        spacing: { after: 200, line: 300 },
        children: lines.flatMap((l, i) => [new TextRun({ text: l, size: 22, font, break: i > 0 ? 1 : 0 })]),
      }),
    );
  }
  const doc = new Document({
    creator: input.senderName,
    title: `Ansøgning – ${input.jobTitle}`,
    sections: [{ properties: { page: { margin: { top: 1300, bottom: 1300, left: 1400, right: 1400 } } }, children }],
  });
  return Packer.toBuffer(doc);
}

// pdf-lib's standard fonts use WinAnsi, which covers Danish letters (æ ø å).
// Characters outside it are replaced so export never fails.
function winAnsiSafe(s: string) {
  return s
    .replace(/[\u2010-\u2012]/g, "-")
    .replace(/[\u200B-\u200F\u2028\u2029]/g, "")
    .replace(/[^\n\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/g, "?");
}

export async function letterToPdf(input: LetterInput) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Ansøgning – ${input.jobTitle}`);
  pdf.setAuthor(input.senderName);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const A4: [number, number] = [595.28, 841.89];
  const margin = 70;
  const width = A4[0] - margin * 2;
  let page = pdf.addPage(A4);
  let y = A4[1] - margin;
  const grey = rgb(0.38, 0.38, 0.38);
  const ink = rgb(0.13, 0.13, 0.13);

  const draw = (text: string, size: number, font = regular, color = ink, lineHeight = size * 1.45) => {
    const words = winAnsiSafe(text).split(/ +/);
    let line = "";
    const flush = () => {
      if (y < margin) {
        page = pdf.addPage(A4);
        y = A4[1] - margin;
      }
      page.drawText(line, { x: margin, y, size, font, color });
      y -= lineHeight;
      line = "";
    };
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        flush();
        line = w;
      } else line = test;
    }
    if (line) flush();
  };

  draw(input.senderName, 15, bold, ink, 20);
  for (const l of input.senderLines.filter(Boolean)) draw(l, 9.5, regular, grey, 13);
  y -= 18;
  draw([input.recipient, danishDate(input.date)].filter(Boolean).join("   ·   "), 9.5, regular, grey, 13);
  y -= 22;
  for (const p of paragraphs(input.body)) {
    for (const l of p.split("\n")) draw(l, 10.5, regular, ink, 15.5);
    y -= 8;
  }
  return Buffer.from(await pdf.save());
}
