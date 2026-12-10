import { describe, expect, it } from "vitest";
import { nextRun } from "../lib/schedule";
import { sniffType } from "../lib/documents";
import { letterToDocx, letterToPdf } from "../lib/export/letter";

describe("schedule", () => {
  const from = new Date("2026-12-10T07:30:00Z"); // 08:30 in Copenhagen
  it("schedules daily runs at the local hour (CET/CEST aware)", () => {
    expect(nextRun("DAILY", 9, from)?.toISOString()).toBe("2026-12-10T08:00:00.000Z");
    expect(nextRun("DAILY", 7, from)?.toISOString()).toBe("2026-12-11T06:00:00.000Z");
    expect(nextRun("DAILY", 7, new Date("2026-07-10T03:00:00Z"))?.toISOString()).toBe("2026-07-10T05:00:00.000Z");
  });
  it("handles twice daily, weekly and off", () => {
    expect(nextRun("TWICE_DAILY", 7, from)?.toISOString()).toBe("2026-12-10T18:00:00.000Z");
    expect(nextRun("WEEKLY", 7, from, { justRan: true })?.toISOString()).toBe("2026-12-17T06:00:00.000Z");
    expect(nextRun("OFF", 7, from)).toBeNull();
  });
});

describe("uploads", () => {
  it("detects file types by content, not by name", () => {
    expect(sniffType(Buffer.from("%PDF-1.7 ..."))).toBe("pdf");
    expect(sniffType(Buffer.from("PK\u0003\u0004....word/document.xml", "latin1"))).toBe("docx");
    expect(sniffType(Buffer.from("<html>not a pdf</html>"))).toBeNull();
    expect(sniffType(Buffer.from("PK\u0003\u0004 just a zip", "latin1"))).toBeNull();
  });
});

describe("letter export", () => {
  const input = { senderName: "Samar Test", senderLines: ["samar@example.com"], recipient: "Firma ApS", jobTitle: "Receptionist", body: "Kære Firma\n\nJeg søger stillingen – og glæder mig. Æble, øl og å.\n\nVenlig hilsen\nSamar" };
  it("produces a PDF with Danish characters", async () => {
    const pdf = await letterToPdf(input);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.byteLength).toBeGreaterThan(1000);
  });
  it("produces a DOCX", async () => {
    const docx = await letterToDocx(input);
    expect(sniffType(Buffer.from(docx))).toBe("docx");
  });
});
