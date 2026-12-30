// Boost X, round 5 (boost-x-daily-20261230-2000).
//
// The house reads POSTS.json from this repository and scores what the
// four replies gain on X after entry. This program is only the gate
// keeper: it refuses a malformed list, then copies the list into the
// output directory unchanged, so both grader runs write identical
// bytes and exit 0. Standard library only, no network, no clock.

import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const listFile = join(botDir, "POSTS.json");

// One X post address: https://x.com/<handle>/status/<numeric id>.
// twitter.com is accepted as the same address written the old way.
const ADDRESS = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]+)$/;

const problems: string[] = [];

let raw = "";
try {
  raw = readFileSync(listFile, "utf8");
} catch (err) {
  problems.push(`cannot read POSTS.json: ${(err as Error).message}`);
}

let posts: unknown = null;
if (raw) {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null && "posts" in parsed) {
      posts = (parsed as { posts: unknown }).posts;
    } else {
      problems.push('POSTS.json must be an object with a "posts" list');
    }
  } catch (err) {
    problems.push(`POSTS.json is not valid JSON: ${(err as Error).message}`);
  }
}

const handles = new Set<string>();
const seenIds = new Set<string>();
let count = 0;

if (posts !== null) {
  if (!Array.isArray(posts)) {
    problems.push('"posts" must be a list of post addresses');
  } else {
    count = posts.length;
    if (count < 1 || count > 4) {
      problems.push(`expected 1 to 4 posts, found ${count}`);
    }
    posts.forEach((entry, index) => {
      if (typeof entry !== "string") {
        problems.push(`posts[${index}] is not a string`);
        return;
      }
      const match = ADDRESS.exec(entry.trim());
      if (!match) {
        problems.push(`posts[${index}] is not an X post address: ${entry}`);
        return;
      }
      handles.add(match[1].toLowerCase());
      if (seenIds.has(match[2])) {
        problems.push(`posts[${index}] repeats post id ${match[2]}`);
      }
      seenIds.add(match[2]);
    });
    if (handles.size > 1) {
      problems.push(`posts must share one author, found: ${[...handles].join(", ")}`);
    }
    if (handles.has("makefunai")) {
      // The entry is the entrant's own posts answering make.fun's;
      // listing make.fun's own account would be refused by the house.
      problems.push("posts must not be by @makefunai itself");
    }
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`POSTS.json: ${problem}`);
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });
copyFileSync(listFile, join(outputDir, "POSTS.json"));
const [author] = [...handles];
console.log(`ok: ${count} post(s) by @${author}, ids ${[...seenIds].join(", ")}`);
