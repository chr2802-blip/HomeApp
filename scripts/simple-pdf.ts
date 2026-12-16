/**
 * A small PDF written by hand: pages of plain lines in Helvetica on A4, with headings.
 * The demo household's knitting pattern and the browser suite's upload both need a real
 * PDF, and the container has no PDF tool and the repo no PDF file to borrow.
 *
 * WinAnsi encoding, so Danish letters (æ, ø, å) are one byte each, written as latin-1.
 * A line starting "# " is a heading.
 */
export function simplePdf(pages: string[][]): Uint8Array<ArrayBuffer> {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body);

  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // the page tree, filled in once the pages have numbers
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const pageIds: number[] = [];
  for (const lines of pages) {
    let y = 800;
    const text = lines
      .map((line) => {
        const heading = line.startsWith("# ");
        const words = (heading ? line.slice(2) : line).replace(/[\\()]/g, (c) => `\\${c}`);
        const size = heading ? 14 : 10;
        y -= heading ? 26 : 14;
        return `BT /${heading ? "F2" : "F1"} ${size} Tf 56 ${y} Td (${words}) Tj ET`;
      })
      .join("\n");
    add(`<< /Length ${Buffer.byteLength(text, "latin1")} >>\nstream\n${text}\nendstream`);
    const contentId = objects.length;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(objects.length);
  }
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(Buffer.from(out, "latin1"));
}

/** The demo's pattern: a raglan sweater, written the way a designer's PDF reads. */
export const DEMO_PATTERN_PAGES: string[][] = [
  [
    "# Raglansweater",
    "Størrelser: XS (S) M (L) XL",
    "Garn: 6 (7) 7 (8) 9 nøgler Drops Alpaca",
    "Pinde: rundpind 3,5 og 4 mm, 80 cm. Strømpepinde 3,5 mm.",
    "Strikkefasthed: 22 m x 30 omg glatstrik på pind 4 mm = 10 x 10 cm.",
    "",
    "# Halskant",
    "Slå 96 (100) 104 (108) 112 m op på rundpind 3,5 mm.",
    "Strik rib (1 r, 1 vr) rundt i 3 cm.",
    "Skift til rundpind 4 mm og strik 1 omg ret,",
    "samtidig med at der tages 8 m ud jævnt fordelt.",
    "",
    "# Bærestykke",
    "Sæt 4 mærker til raglan: 18 m (ærme), 34 m (forstykke),",
    "18 m (ærme), 34 m (bagstykke).",
    "Omg 1: *Strik til 1 m før mærket, 1 omslag, 2 r, 1 omslag*,",
    "gentag fra * til * omg rundt (= 8 udtagninger).",
    "Omg 2: Strik ret, omslagene strikkes drejet.",
    "Gentag omg 1-2 i alt 22 (23) 24 (26) 27 gange.",
    "Der er nu 280 (292) 304 (324) 336 m på pinden.",
    "",
    "# Del arbejdet",
    "Strik til første mærke. Sæt ærmets m på en tråd,",
    "slå 8 m op under ærmet, strik forstykket,",
    "sæt det andet ærme på en tråd, slå 8 m op,",
    "strik bagstykket.",
  ],
  [
    "# Krop",
    "Strik glatstrik rundt til arbejdet måler 30 (31) 32 (33) 34 cm",
    "fra delingen, eller til ønsket længde.",
    "Skift til rundpind 3,5 mm og strik rib i 5 cm.",
    "Luk løst af i rib.",
    "",
    "# Ærmer",
    "Sæt ærmets m på strømpepinde 4 mm og saml 8 m op under ærmet.",
    "Strik glatstrik rundt i 4 cm.",
    "Indtagning: 2 r sm, strik til 3 m før omg-start, ssk, 1 r.",
    "Gentag indtagningen hver 8. omg i alt 11 gange.",
    "Strik til ærmet måler 42 (43) 44 (45) 46 cm.",
    "Skift til strømpepinde 3,5 mm og strik rib i 6 cm.",
    "Luk løst af i rib.",
    "",
    "# Montering",
    "Sy hullerne under ærmerne sammen. Hæft ender.",
    "Vask trøjen i lunkent vand og læg den til tørre på et håndklæde.",
  ],
];
