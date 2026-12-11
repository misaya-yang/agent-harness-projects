// Offline verification of the cited Git objects. No fetch, checkout or execution
// of third-party code. Older dated audits intentionally retain their old SHAs.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
const read = file => readFileSync(join(root, file), "utf8");
const snapshots = JSON.parse(read("scripts/source-snapshots.json"));

export function projectReferences() {
  const groups = new Map();
  const notes = readdirSync(join(root, "docs")).filter(n => n.endsWith(".md") && !n.startsWith("source-audit-"));
  const home = read("index.html");
  for (const [slug, { folder, repo, sha }] of Object.entries(snapshots)) {
    const page = read(slug + ".html");
    const card = home.split(`class="project-card" href="/${slug}"`)[1]?.split("</a>")[0];
    if (!/^[a-f0-9]{40}$/.test(sha) || !page.includes(sha.slice(0, 12)) || !card?.includes(`<code>${sha.slice(0, 10)}</code>`)) {
      throw Error(`${slug} has inconsistent course or catalogue revisions`);
    }
    const refs = new Map();
    const documents = [[slug + ".html", page], ...notes.filter(n => n.startsWith(slug + "-")).map(n => [n, read("docs/" + n)])];
    for (const [file, source] of documents) {
      let count = 0;
      for (const [url, owner, kind, ref, path = "", anchor = ""] of source.matchAll(
        /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(blob|tree|commit)\/([^/#"\s)]+)(?:\/([^#"\s)]*))?(?:#([^"\s)]+))?/g
      )) {
        // Evidence notes may link an older commit when explaining a migration.
        // Source files, directories and the student-facing page stay pinned.
        const history = file.endsWith(".md") && kind === "commit" && /^[0-9a-f]{40}$/.test(ref);
        if (owner.toLowerCase() !== repo.toLowerCase() || (!history && ref !== sha)) {
          throw Error(`${file} must cite the reviewed repository and revision: ${url}`);
        }
        if (kind === "commit") continue;
        count++;
        refs.set(url, { kind, file, path: decodeURIComponent(path), anchor });
      }
      if (!count) throw Error(`Missing source evidence in ${file}`);
    }
    groups.set(slug, { folder, sha, refs });
  }
  return groups;
}

function verifyCheckout(base, { folder, sha, refs }) {
  const git = (...args) => execFileSync("git", ["--no-lazy-fetch", ...args], {
    cwd: join(base, folder), encoding: "utf8", maxBuffer: 32 * 1024 * 1024,
  });
  if (git("rev-parse", "HEAD").trim() !== sha) throw Error(`${folder}: expected HEAD ${sha}`);
  const objects = new Map(git("ls-tree", "-r", "-t", "-z", sha).split("\0").filter(Boolean).map(row => {
    const [meta, path] = row.split("\t");
    return [path, meta.split(" ")[1]];
  }));
  const lengths = new Map();
  const failures = [];
  for (const [url, { kind, file, path, anchor }] of refs) {
    if (objects.get(path) !== kind && !(kind === "tree" && !path)) {
      failures.push(`${file}: missing ${url}`);
      continue;
    }
    const lines = /^L(\d+)(?:-L?(\d+))?$/.exec(anchor);
    if (!lines) continue;
    if (!lengths.has(path)) {
      const content = git("cat-file", "blob", `${sha}:${path}`);
      lengths.set(path, content.replace(/\n$/, "").split("\n").length);
    }
    const from = Number(lines[1]), to = Number(lines[2] ?? lines[1]);
    if (from < 1 || to < from || to > lengths.get(path)) failures.push(`${file}: line range outside file: ${url}`);
  }
  if (failures.length) throw Error(failures.join("\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw Error("Usage: npm run check:sources -- /path/to/opensource-harness");
  for (const [slug, group] of projectReferences()) {
    verifyCheckout(resolve(process.argv[2]), group);
    console.log(`${slug} ${group.sha.slice(0, 12)} · ${group.refs.size} distinct source links`);
  }
}
