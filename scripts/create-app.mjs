#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_REPO = "https://github.com/Aderajew-Aysheshim/fast-nextjs.git";

const helpText = `
FastNextJS — create a production-ready full-stack TypeScript SaaS app

Usage:
  npx create-fast-nextjs <project-name> [options]
  bunx create-fast-nextjs <project-name> [options]
  npx github:Aderajew-Aysheshim/fast-nextjs <project-name> [options]
  bunx github:Aderajew-Aysheshim/fast-nextjs <project-name> [options]
  node scripts/create-app.mjs <project-name> [options]

Options:
  --no-install       Skip installing dependencies (installs by default)
  --install          Alias kept for backwards compatibility (install is default)
  --frontend-pm <npm|bun>  Package manager for frontend install (default: "npm")
  --ref <branch>     Branch or tag to clone (default: "main")
  --repo <url>       Custom git template URL (default: official FastNextJS repo)
  -h, --help         Show this help message

What it does:
  1. Clones the template (shallow, single branch) into <project-name>
  2. Resets git history (fresh main branch) and sets package.json name
  3. Copies backend/.env.example to backend/.env for instant local development
  4. Installs backend (bun install) and frontend (npm install) dependencies

Examples:
  npx create-fast-nextjs my-saas
  bunx create-fast-nextjs my-saas --frontend-pm bun
  node scripts/create-app.mjs my-saas --no-install
`;

function parseArgs(argv) {
  const options = {
    install: true,
    frontendPm: "npm",
    ref: "main",
    repo: process.env.FAST_NEXTJS_REPO_URL || DEFAULT_REPO,
  };
  const positional = [];

  const takeValue = (arg) => {
    const value = argv[++i];
    if (value === undefined || value.startsWith("--")) {
      console.error(`Error: missing value for ${arg}`);
      process.exit(1);
    }
    return value;
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--install") {
      options.install = true;
    } else if (arg === "--no-install") {
      options.install = false;
    } else if (arg === "--frontend-pm") {
      options.frontendPm = takeValue(arg);
    } else if (arg.startsWith("--frontend-pm=")) {
      options.frontendPm = arg.slice("--frontend-pm=".length);
    } else if (arg === "--ref") {
      options.ref = takeValue(arg);
    } else if (arg.startsWith("--ref=")) {
      options.ref = arg.slice("--ref=".length);
    } else if (arg === "--repo") {
      options.repo = takeValue(arg);
    } else if (arg.startsWith("--repo=")) {
      options.repo = arg.slice("--repo=".length);
    } else if (arg.startsWith("-")) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else {
      positional.push(arg);
    }
  }

  return { options, projectName: positional[0] };
}

function toPackageName(name) {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "fast-nextjs-app";
}

function resolveExecutable(command) {
  if (process.platform !== "win32" || command !== "npm") return command;
  const where = spawnSync("where", ["npm.cmd"], { encoding: "utf8" });
  const found = where.status === 0
    ? where.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean)
    : undefined;
  return found || path.join(path.dirname(process.execPath), "npm.cmd");
}

function spawnCommand(command, args, options) {
  const executable = resolveExecutable(command);
  const useCmdShim =
    process.platform === "win32" && executable.toLowerCase().endsWith(".cmd");
  return useCmdShim
    ? spawnSync("cmd.exe", ["/d", "/s", "/c", `"${executable}"`, ...args], {
        ...options,
        shell: false,
      })
    : spawnSync(executable, args, { ...options, shell: false });
}

function commandExists(command) {
  const result = spawnCommand(command, ["--version"], { stdio: "ignore" });
  return !result.error && result.status === 0;
}

function run(command, args, cwd) {
  const result = spawnCommand(command, args, { cwd, stdio: "inherit" });
  if (result.error || result.status !== 0) {
    throw new Error(`Command failed: ${command} ${args.join(" ")}`);
  }
}

function main() {
  const { options, projectName } = parseArgs(process.argv.slice(2));

  if (options.help) {
    console.log(helpText);
    return;
  }

  if (!projectName || !options.ref || !options.repo) {
    console.error("Error: please provide a <project-name> (run with --help for usage).");
    process.exit(1);
  }

  if (!["npm", "bun"].includes(options.frontendPm)) {
    console.error('Error: --frontend-pm must be either "npm" or "bun".');
    process.exit(1);
  }

  const targetDir = path.resolve(process.cwd(), projectName);
  if (targetDir === process.cwd() || targetDir === path.parse(targetDir).root) {
    console.error("Error: choose a new project folder name, not the current directory.");
    process.exit(1);
  }

  if (fs.existsSync(targetDir) && fs.readdirSync(targetDir).length > 0) {
    console.error(`Error: directory "${targetDir}" already exists and is not empty.`);
    process.exit(1);
  }

  if (!commandExists("git")) {
    console.error("Error: git is required to scaffold FastNextJS. Install git from https://git-scm.com and retry.");
    process.exit(1);
  }

  console.log(`\nScaffolding FastNextJS in ${targetDir}...`);

  try {
    fs.mkdirSync(targetDir, { recursive: true });
    run("git", ["clone", "--depth", "1", "--branch", options.ref, "--single-branch", options.repo, targetDir]);

    fs.rmSync(path.join(targetDir, ".git"), { recursive: true, force: true, maxRetries: 3 });
    run("git", ["init", "-b", "main"], targetDir);

    const pkgPath = path.join(targetDir, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    pkg.name = toPackageName(path.basename(targetDir));
    pkg.version = "0.1.0";
    fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

    const envExample = path.join(targetDir, "backend", ".env.example");
    const envFile = path.join(targetDir, "backend", ".env");
    if (fs.existsSync(envExample) && !fs.existsSync(envFile)) {
      fs.copyFileSync(envExample, envFile);
    }

    if (options.install) {
      if (!commandExists("bun")) {
        throw new Error(
          "Bun 1.3+ is required to install and run the backend (bun:sqlite + Argon2id). Install it from https://bun.sh or re-run with --no-install.",
        );
      }
      console.log("\nInstalling backend dependencies (bun install)...");
      run("bun", ["install"], path.join(targetDir, "backend"));
      console.log(`\nInstalling frontend dependencies (${options.frontendPm} install)...`);
      run(options.frontendPm, ["install"], path.join(targetDir, "frontend"));
    }
  } catch (error) {
    console.error(`\nFailed to create project: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }

  const relativeDir = path.relative(process.cwd(), targetDir) || targetDir;
  const frontendInstall = options.frontendPm === "bun" ? "bun install" : "npm install";
  const frontendDev = options.frontendPm === "bun" ? "bun run dev" : "npm run dev";
  console.log(`
Success! Created ${projectName}.

Next steps:
  cd ${relativeDir}${options.install ? "" : `\n  cd backend && bun install && cd ../frontend && ${frontendInstall} && cd ..`}

  # Start the backend and frontend together (requires Bun and ${options.frontendPm === "bun" ? "Bun" : "npm"}):
  bun run dev

  Or run them in two terminals:
    cd backend && bun run dev
    cd frontend && ${frontendDev}

Then open:
  Web app:       http://localhost:5173
  API docs:      http://localhost:3000/docs (Swagger UI)
  Health check:  http://localhost:3000/health
  Pro notes:     http://localhost:5173/notes (free limit + upgrade flow demo)

Sign in with the dev admin (or register a new account):
  Email:    admin@fastnextjs.dev
  Password: Admin12345!

Happy building! Docs: ${options.repo.replace(/\.git$/, "")}
`);
}

main();
