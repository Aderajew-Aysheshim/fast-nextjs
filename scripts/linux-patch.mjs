#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const HELP = `
Prepare a Linux kernel style patch for review and manual git send-email.

This script NEVER sends emails or modifies commits. It formats an existing commit (or worktree diff),
optionally runs checkpatch and get_maintainer inside a kernel source tree, writes a .patch file, and prints
the exact git send-email command for you to review and run yourself.

Usage (run inside a cloned kernel tree):
  node /path/to/linux-patch.mjs [options]

Options:
  --commit <ref>     Commit to format (default: HEAD)
  --worktree         Create patch from uncommitted git diff instead of a commit
  --out <file>       Output patch file path (default: 0001-<slug>.patch in current directory)
  --to <email>       Recipient address (repeat flag for multiple, e.g. maintainer or subsystem list)
  --cc <email>       Additional Cc address (repeat flag for multiple)
  --no-maintainers   Do not query scripts/get_maintainer.pl
  --no-checkpatch    Do not run scripts/checkpatch.pl
  -h, --help         Show this help

Notes:
  - Linux kernel contributions go to mailing lists, NOT GitHub pull requests.
  - DCO sign-off (Signed-off-by) must be your real name and email (git commit -s).
  - Read Documentation/process/submitting-patches.rst in the kernel tree first.
`;

function parseArgs(argv) {
  const opts = {
    commit: "HEAD",
    worktree: false,
    out: "",
    to: [],
    cc: [],
    maintainers: true,
    checkpatch: true,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };

    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "--worktree") opts.worktree = true;
    else if (arg === "--no-maintainers") opts.maintainers = false;
    else if (arg === "--no-checkpatch") opts.checkpatch = false;
    else if (arg === "--commit") opts.commit = next();
    else if (arg.startsWith("--commit=")) opts.commit = arg.slice(9);
    else if (arg === "--out") opts.out = next();
    else if (arg.startsWith("--out=")) opts.out = arg.slice(6);
    else if (arg === "--to") opts.to.push(...next().split(","));
    else if (arg.startsWith("--to=")) opts.to.push(...arg.slice(5).split(","));
    else if (arg === "--cc") opts.cc.push(...next().split(","));
    else if (arg.startsWith("--cc=")) opts.cc.push(...arg.slice(5).split(","));
    else throw new Error(`Unknown option: ${arg}`);
  }

  opts.to = opts.to.map((s) => s.trim()).filter(Boolean);
  opts.cc = opts.cc.map((s) => s.trim()).filter(Boolean);
  return opts;
}

function run(cmd, args, options = {}) {
  return spawnSync(cmd, args, {
    encoding: "utf8",
    shell: process.platform === "win32" && cmd === "perl",
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
}

function git(args) {
  const res = run("git", args);
  if (res.error || res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${(res.stderr || res.error?.message || "").trim()}`);
  }
  return res.stdout;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  if (opts.help) {
    console.log(HELP.trim());
    return;
  }

  try {
    git(["rev-parse", "--is-inside-work-tree"]);
  } catch {
    console.error("Error: run this script from inside a git repository (your kernel tree).");
    process.exit(1);
  }

  const perlVersion = run("perl", ["--version"]);
  const hasPerl = !perlVersion.error && perlVersion.status === 0;
  const kernelRoot = git(["rev-parse", "--show-toplevel"]).trim();
  const checkpatchPath = path.join(kernelRoot, "scripts", "checkpatch.pl");
  const maintainersPath = path.join(kernelRoot, "scripts", "get_maintainer.pl");
  const inKernelTree = fs.existsSync(checkpatchPath) && fs.existsSync(maintainersPath);

  if (!inKernelTree) {
    console.log(
      "Note: kernel helper scripts (scripts/checkpatch.pl, scripts/get_maintainer.pl) not found in this directory. " +
        "Run from the root of a Linux kernel source tree to enable them.",
    );
  }

  let patchText;
  if (opts.worktree) {
    const rawDiff = git(["diff", "HEAD"]);
    if (!rawDiff.trim()) {
      console.error("Error: working tree diff is empty. Commit first (git commit -s) or make uncommitted changes.");
      process.exit(1);
    }
    patchText = rawDiff;
    console.warn("Warning: --worktree patches lack commit message and Signed-off-by trailers. Prefer git commit -s + default mode.");
  } else {
    patchText = git(["format-patch", "-1", "-s", "--stdout", opts.commit]);
    const signedBy = patchText.match(/^Signed-off-by: .+$/m);
    if (!signedBy) {
      console.warn("Warning: commit has no Signed-off-by trailer. Re-commit with: git commit --amend -s");
    } else {
      console.log(`DCO trailer: ${signedBy[0]}`);
    }
  }

  if (!opts.out) {
    const slug = opts.worktree
      ? "worktree-changes"
      : git(["log", "-1", "--format=%s", opts.commit])
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 50) || "change";
    opts.out = `0001-${slug}.patch`;
  }

  const outPath = path.resolve(opts.out);
  fs.writeFileSync(outPath, patchText, "utf8");
  console.log(`Patch written: ${outPath}`);

  if (opts.checkpatch && inKernelTree) {
    if (!hasPerl) {
      console.log("checkpatch skipped: perl not found on PATH.");
    } else {
      const cp = run("perl", [checkpatchPath, "--no-summary", "-"], { input: patchText });
      const summaryLine = (cp.stdout || "").split(/\r?\n/).filter((l) => l.includes("total:")).pop();
      console.log(`checkpatch: ${summaryLine ?? (cp.status === 0 ? "clean" : "see warnings")}`);
      if (cp.status !== 0) {
        console.log("Run this to see full checkpatch diagnostics:");
        console.log(`  perl scripts/checkpatch.pl "${opts.out}"`);
      }
    }
  }

  const maintainerEmails = [];
  if (opts.maintainers && inKernelTree) {
    if (!hasPerl) {
      console.log("get_maintainer skipped: perl not found on PATH.");
    } else {
      const files = opts.worktree
        ? git(["diff", "HEAD", "--name-only"]).split(/\r?\n/).filter(Boolean)
        : git(["diff-tree", "--no-commit-id", "--name-only", "-r", opts.commit])
            .split(/\r?\n/)
            .filter(Boolean);
      const gm = run("perl", [maintainersPath, ...files], { timeout: 25_000 });
      if (gm.status === 0 && gm.stdout) {
        console.log("\nMaintainers / lists reported by get_maintainer.pl:");
        for (const line of gm.stdout.trim().split(/\r?\n/)) {
          console.log(`  ${line}`);
          const emailMatch = line.match(/<([^>]+)>/);
          if (emailMatch) maintainerEmails.push(emailMatch[1]);
        }
      } else {
        console.log("get_maintainer.pl did not return contacts (check perl/regex support).");
      }
    }
  }

  const recipients = [...new Set([...opts.to, ...maintainerEmails.filter((e) => e !== "linux-kernel@vger.kernel.org")])];
  const ccList = [...new Set([...opts.cc])];

  console.log("\nBefore sending:");
  console.log("  1. Review the patch line-by-line. Understand every hunk.");
  console.log("  2. Build and test your change (see docs/CONTRIBUTING_TO_LINUX_AND_OSS.md).");
  console.log("  3. Verify your git user.name and user.email are your real identity for the DCO.");

  const args = ["send-email"];
  for (const r of recipients) args.push(`--to="${r}"`);
  if (ccList.length) {
    for (const c of ccList) args.push(`--cc="${c}"`);
  }
  if (maintainerEmails.includes("linux-kernel@vger.kernel.org")) {
    args.push(`--cc="linux-kernel@vger.kernel.org"`);
  }
  args.push(`"${opts.out}"`);

  console.log("\nCommand to run manually when ready (sends PLAIN TEXT inline email):");
  console.log(`  git ${args.join(" ")}\n`);
}

main();
