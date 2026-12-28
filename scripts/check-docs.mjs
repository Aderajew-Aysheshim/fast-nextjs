#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");

function collectMarkdownFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...collectMarkdownFiles(full));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) results.push(full);
  }
  return results.sort();
}

function stripCodeBlocks(source) {
  return source.replace(/```[\s\S]*?```/g, (block) => block.replace(/[^\r\n]/g, " "));
}

const rootMarkdowns = fs
  .readdirSync(repoRoot, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
  .map((entry) => path.join(repoRoot, entry.name));

const docFiles = [...new Set([...rootMarkdowns, ...collectMarkdownFiles(path.join(repoRoot, "docs"))])];

const broken = [];
let checkedLinks = 0;

for (const file of docFiles) {
  const source = fs.readFileSync(file, "utf8");
  const masked = stripCodeBlocks(source);
  const lines = masked.split(/\r?\n/);

  lines.forEach((rawLine, index) => {
    const line = rawLine.replace(/`[^`]*`/g, "");
    const linkRegex = /!?\[[^\]]*\]\(([^)]+)\)/g;
    let match;
    while ((match = linkRegex.exec(line)) !== null) {
      const rawTarget = match[1].trim();
      const destination = (rawTarget.startsWith("<") ? rawTarget.slice(1).split(">")[0] : rawTarget.split(/\s+/)[0]).trim();
      if (!destination) continue;
      if (/^(https?:|mailto:|tel:|#|\/)/i.test(destination) || destination.startsWith("//")) {
        continue;
      }

      const withoutHash = destination.split("#")[0];
      if (!withoutHash) continue;

      let decoded = withoutHash;
      try {
        decoded = decodeURIComponent(withoutHash);
      } catch {
        decoded = withoutHash;
      }

      checkedLinks++;
      const resolved = path.resolve(path.dirname(file), decoded);
      if (!fs.existsSync(resolved)) {
        broken.push({
          file: path.relative(repoRoot, file).replace(/\\/g, "/"),
          line: index + 1,
          target: destination,
        });
      }
    }
  });
}

if (broken.length > 0) {
  console.error(`Found ${broken.length} broken relative Markdown link(s):`);
  for (const item of broken) {
    console.error(`  ${item.file}:${item.line} -> ${item.target}`);
  }
  process.exit(1);
}

console.log(`Checked ${docFiles.length} Markdown files and ${checkedLinks} relative file links — all valid.`);
