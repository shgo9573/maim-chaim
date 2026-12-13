import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import path from "node:path";

// Build the HTML reader entirely from files bundled in this repository.
// This deliberately does not fetch the separate vilna-html server or GitHub at runtime/build time.
const root = process.cwd();
const templatePath = path.join(root, "src/vilna-html/template.html");
const tractatesPath = path.join(root, "src/vilna-html/tractates.json");
const vendorDir = path.join(root, "public/vilna-html/vendor");
const outputPath = path.join(root, "public/vilna-html/index.html");

const [template, tractatesText] = await Promise.all([
  readFile(templatePath, "utf8"),
  readFile(tractatesPath, "utf8"),
]);
const tractates = JSON.parse(tractatesText);
// גרסת pdf.js בתור פרמטר מטמון על קובצי ה-vendor: עדכון חבילה = כתובת חדשה,
// וכך מטמון דפדפן רעיל (קובץ שנשמר פעם כשגיאה) לא תוקע את התצוגה לנצח.
const pdfjsVersion = JSON.parse(readFileSync(path.join(root, "node_modules/pdfjs-dist/package.json"), "utf8")).version;
const html = template
  .replaceAll("__TRACTATES__", JSON.stringify(tractates))
  .replaceAll("__PDFJS_VERSION__", pdfjsVersion);
if (html.includes("__PDFJS_VERSION__")) throw new Error("The local Vilna HTML template has an unresolved PDF.js version placeholder.");
if (html.includes("__TRACTATES__")) throw new Error("The local Vilna HTML template has an unresolved tractate placeholder.");
await mkdir(vendorDir, { recursive: true });

function firstExisting(candidates) {
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error("Could not find a local PDF.js browser module. Tried: " + candidates.join(", "));
  return found;
}
const pdfjsRoot = path.join(root, "node_modules/pdfjs-dist");
// ה-build ה-legacy תומך בדפדפנים ישנים בהרבה מה-modern — עדיף ל-viewer שרץ
// בתוך iframe אצל משתמשים בסביבות מגוונות. נופל ל-modern רק אם legacy אינו קיים.
const pdfModule = firstExisting([
  path.join(pdfjsRoot, "legacy/build/pdf.min.mjs"),
  path.join(pdfjsRoot, "legacy/build/pdf.mjs"),
  path.join(pdfjsRoot, "build/pdf.min.mjs"),
  path.join(pdfjsRoot, "build/pdf.mjs"),
]);
const pdfWorker = firstExisting([
  path.join(pdfjsRoot, "legacy/build/pdf.worker.min.mjs"),
  path.join(pdfjsRoot, "legacy/build/pdf.worker.mjs"),
  path.join(pdfjsRoot, "build/pdf.worker.min.mjs"),
  path.join(pdfjsRoot, "build/pdf.worker.mjs"),
]);
await Promise.all([
  copyFile(pdfModule, path.join(vendorDir, "pdf.mjs")),
  copyFile(pdfWorker, path.join(vendorDir, "pdf.worker.mjs")),
  writeFile(outputPath, html, "utf8"),
]);
console.log("[vilna-html] Built same-origin HTML reader (" + tractates.length + " tractates) with local PDF.js assets.");
