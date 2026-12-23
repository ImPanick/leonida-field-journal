import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const staged = process.argv.includes("--staged");
const paths = execFileSync(
  "git",
  ["ls-files", ...(staged ? ["--cached"] : []), "-z"],
  { encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const forbidden =
  /(^|\/)(\.development|node_modules|artifacts|test-results|playwright-report|\.env(?:\.[^/]*)?)(\/|$)|\.(zip|bundle|patch|sqlite|db|pem|key)$|^game\/.*\/(?:journal[^/]*|export-session|study|overlay)\.json$/i;
for (const path of paths) {
  if (forbidden.test(path))
    throw new Error(`Private or generated path cannot be tracked: ${path}`);
  const data = staged
    ? execFileSync("git", ["show", `:${path}`])
    : readFileSync(path);
  if (data.includes(Buffer.from(["PRIVATE", "DEVELOPMENT", "ONLY"].join("_"))))
    throw new Error(`Private document marker in ${path}`);
}
console.log(`Public boundary checked: ${paths.length} tracked files.`);
