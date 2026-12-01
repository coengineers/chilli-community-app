import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
const destination = process.argv[2];
const version = process.argv[3] ?? "v0.1.0";
if (!destination || !/^v\d+\.\d+\.\d+(?:-rc\.\d+)?$/.test(version))
  throw Error("Usage: pnpm provision /absolute/new-folder v0.1.0");
const target = path.resolve(destination);
if (existsSync(target))
  throw Error("Destination already exists. Nothing was changed.");
const commit = execFileSync(
  "git",
  ["rev-parse", "--verify", version + "^{commit}"],
  { encoding: "utf8" },
).trim();
const archive = execFileSync("git", ["archive", "--format=tar", commit], {
  maxBuffer: 20 * 1024 * 1024,
});
mkdirSync(target, { recursive: true });
execFileSync("tar", ["-xf", "-", "-C", target], { input: archive });
// Give each independent copy its own Docker project and local ports.
const digest = createHash("sha256").update(target).digest("hex");
const firstPort = 20000 + (parseInt(digest.slice(0, 4), 16) % 3000) * 10;
const replacements = new Map([
  ["21920", String(firstPort)],
  ["21921", String(firstPort + 1)],
  ["21922", String(firstPort + 2)],
  ["21923", String(firstPort + 3)],
  ["21924", String(firstPort + 4)],
  ["21925", String(firstPort + 5)],
]);
function configure(folder) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) configure(file);
    else if (/\.(?:mjs|ts|tsx|json|jsonc|toml|md|yml)$/.test(file)) {
      let content = readFileSync(file, "utf8");
      for (const [from, to] of replacements)
        content = content.replaceAll(from, to);
      if (
        file.endsWith("supabase/config.toml") ||
        file.endsWith("scripts/reset.mjs")
      )
        content = content.replaceAll(
          'project_id = "coengineers-learner-base"',
          'project_id = "learner-' + digest.slice(0, 10) + '"',
        );
      writeFileSync(file, content);
    }
  }
}
configure(target);
execFileSync("git", ["init", "-b", "main"], { cwd: target, stdio: "ignore" });
const manifest = JSON.parse(
  readFileSync(path.join(target, "base-version.json"), "utf8"),
);
writeFileSync(
  path.join(target, "base-version.json"),
  JSON.stringify(
    { ...manifest, sourceCommit: commit, sourceTag: version },
    null,
    2,
  ) + "\n",
);
execFileSync("pnpm", ["install", "--frozen-lockfile"], {
  cwd: target,
  stdio: "inherit",
});
execFileSync("pnpm", ["run", "doctor"], { cwd: target, stdio: "inherit" });
console.log(
  "Local preview port: " +
    (firstPort + 5) +
    ". Supabase project: learner-" +
    digest.slice(0, 10),
);
console.log(
  "Independent source created at " +
    target +
    ". No remote, history, credentials or data copied. Follow README.md to start isolated local services and verify.",
);
