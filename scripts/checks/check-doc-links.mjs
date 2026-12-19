#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { DOC_PATHSPECS, brokenDocLinks } from "./doc-links.mjs";

const files = execFileSync("git", ["ls-files", "-z", "--", ...DOC_PATHSPECS], {
  encoding: "utf8",
})
  .split("\0")
  .filter((file) => file && existsSync(file));

const { skills } = JSON.parse(readFileSync("skills-lock.json", "utf8"));

const broken = brokenDocLinks(files, {
  installedSkills: Object.keys(skills),
  exists: existsSync,
  read: (file) => readFileSync(file, "utf8"),
});

if (broken.length === 0) process.exit(0);

console.error("\nBroken relative links in the docs:\n");
for (const { file, line, link, reason } of broken)
  console.error(`  ${file}:${line}  ${link}  (${reason})`);
console.error(
  "\nPoint each link at the file's or heading's new name. An anchor is the heading's GitHub slug.\n",
);
process.exit(1);
