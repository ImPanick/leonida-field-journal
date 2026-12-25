import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
await import("./check-public.mjs");
await import("./audit-public.mjs");
execFileSync("python3",["scripts/audit-packages.py","--tree"],{stdio:"pipe"});
if (
  execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], {
    encoding: "utf8",
  }).trim()
)
  throw new Error("Commit the reviewed public tree before packaging.");
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean);
const allowed =
  /^(assets\/(?:banner|status|runtime|sdk)\.svg$|game\/|src\/|scripts\/|tests\/|docs\/|\.githooks\/|\.github\/workflows\/|\.gitignore$|\.gitattributes$|index\.html$|icon\.svg$|manifest\.webmanifest$|sw\.js$|package(-lock)?\.json$|README\.md$|LICENSE$|INSTALL\.md$|NOTICE\.md$|LICENSES\/CC-BY-4\.0\.txt$)/;
for (const file of files)
  if (!allowed.test(file)) throw new Error(`Unreviewed public path: ${file}`);
mkdirSync("artifacts", { recursive: true });
const version = JSON.parse(readFileSync("package.json", "utf8")).version;
const archive = path.resolve(
  `artifacts/Leonida_Field_Journal_v${version}_Public_Source.zip`,
);
execFileSync("git", [
  "archive",
  "--format=zip",
  "--prefix=leonida-field-journal/",
  "-o",
  archive,
  "HEAD",
]);
execFileSync("python3",["scripts/audit-packages.py","--archive",archive,"--kind","source","--output","artifacts/source-package-audit.json"],{stdio:"pipe"});
const entries = execFileSync("unzip", ["-Z1", archive], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);
for (const entry of entries)
  if (
    /(^|\/)\.development(\/|$)/.test(entry) ||
    entry.includes(["PRIVATE", "DEVELOPMENT", "ONLY"].join("_"))
  )
    throw new Error("Private material in archive.");
const report = {
  archive,
  commit: execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim(),
  files: files.map((file) => ({
    path: file,
    bytes: readFileSync(file).length,
  })),
  archiveBytes: readFileSync(archive).length,
  privatePathsExcluded: true,
};
writeFileSync(
  "artifacts/public-manifest.json",
  JSON.stringify(report, null, 2) + "\n",
);
console.log(
  `Created ${archive} (${report.archiveBytes} bytes); ${files.length} public files, no .git or private documents.`,
);
