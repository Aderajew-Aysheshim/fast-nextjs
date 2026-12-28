#!/usr/bin/env node

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const createScript = path.join(repoRoot, "scripts", "create-app.mjs");

const runNode = (args, options = {}) =>
  spawnSync(process.execPath, [createScript, ...args], {
    encoding: "utf8",
    timeout: 120_000,
    ...options,
  });

const runGit = (args, cwd) => {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res.stdout.trim();
};

function main() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "fastnextjs-scaffold-test-"));

  try {
    console.log(`Test workspace: ${tempDir}`);

    const sourceDir = path.join(tempDir, "source-repo");
    const initSource = spawnSync("git", ["init", "-b", "main", sourceDir], { encoding: "utf8" });
    assert.equal(initSource.status, 0, `git init failed: ${initSource.stderr}`);

    const fetchHead = spawnSync(
      "git",
      ["-C", sourceDir, "fetch", "--no-tags", "--depth=1", repoRoot, "HEAD"],
      { encoding: "utf8" },
    );
    assert.equal(fetchHead.status, 0, `git fetch failed: ${fetchHead.stderr}`);

    const checkoutBranch = spawnSync("git", ["-C", sourceDir, "checkout", "-B", "main", "FETCH_HEAD"], {
      encoding: "utf8",
    });
    assert.equal(checkoutBranch.status, 0, `git checkout -B main failed: ${checkoutBranch.stderr}`);

    const mirrorUrl = pathToFileURL(sourceDir).href;
    const env = { ...process.env, FAST_NEXTJS_REPO_URL: mirrorUrl };
    env.GIT_CONFIG_NOSYSTEM = "1";

    console.log("1. Checking --help output...");
    const help = runNode(["--help"], { env });
    assert.equal(help.status, 0, "--help should exit 0");
    assert.ok(help.stdout.includes("--no-install"), "--help should document --no-install");

    console.log("2. Scaffolding sample app with --no-install from committed HEAD...");
    const appDir = path.join(tempDir, "Test SaaS App");
    const scaffold = runNode([appDir, "--no-install"], { env });
    assert.equal(scaffold.status, 0, `scaffold failed:\n${scaffold.stdout}\n${scaffold.stderr}`);

    for (const rel of [
      "package.json",
      "backend/package.json",
      "frontend/package.json",
      "shared/types/index.ts",
      "scripts/create-app.mjs",
      "scripts/simulate-stripe-event.mjs",
      "docs/QUICKSTART.md",
      "docker-compose.yml",
    ]) {
      assert.ok(fs.existsSync(path.join(appDir, rel)), `expected file missing in scaffolded app: ${rel}`);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8"));
    assert.equal(pkg.name, "test-saas-app", "package.json name should be slugified folder name");
    assert.equal(pkg.version, "0.1.0", "package.json version should be reset to 0.1.0");
    assert.ok(pkg.scripts?.dev, "scaffolded package.json should keep dev script");

    const envExample = fs.readFileSync(path.join(appDir, "backend", ".env.example"), "utf8");
    const envFile = fs.readFileSync(path.join(appDir, "backend", ".env"), "utf8");
    assert.equal(envFile, envExample, "backend/.env should be copied from backend/.env.example");
    assert.ok(envExample.includes("APP_URL="), "backend/.env.example should include APP_URL");

    console.log("3. Verifying fresh git history on branch main...");
    assert.ok(fs.existsSync(path.join(appDir, ".git")), ".git directory should exist");
    const branch = runGit(["symbolic-ref", "--short", "HEAD"], appDir);
    assert.equal(branch, "main", "initial branch should be main");
    const remotes = runGit(["remote"], appDir);
    assert.equal(remotes, "", "scaffolded git repo should have no inherited git remotes");
    const headExists = spawnSync("git", ["rev-parse", "--verify", "HEAD"], { cwd: appDir });
    assert.notEqual(headExists.status, 0, "scaffolded git repo should start with fresh uncommitted history");

    console.log("4. Verifying safety guards reject non-empty dirs and invalid flags...");
    const again = runNode([appDir, "--no-install"], { env });
    assert.notEqual(again.status, 0, "re-running into non-empty directory must fail");
    assert.ok(
      (again.stderr + again.stdout).includes("already exists and is not empty"),
      "error message should mention directory is not empty",
    );

    const badPm = runNode([path.join(tempDir, "bad-pm-app"), "--frontend-pm", "yarn"], { env });
    assert.notEqual(badPm.status, 0, "invalid --frontend-pm must fail");
    assert.ok(!fs.existsSync(path.join(tempDir, "bad-pm-app")), "invalid flag must fail before cloning");

    const unknownFlag = runNode(["other", "--bogus-flag"], { env });
    assert.notEqual(unknownFlag.status, 0, "unknown flags must fail");

    console.log("\nAll scaffolder checks passed.");
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main();
