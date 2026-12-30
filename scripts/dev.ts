const isWindows = process.platform === "win32";

const children = [
  Bun.spawn(["bun", "run", "dev"], {
    cwd: "backend",
    stdout: "inherit",
    stderr: "inherit",
  }),
  Bun.spawn([isWindows ? "npm.cmd" : "npm", "run", "dev"], {
    cwd: "frontend",
    stdout: "inherit",
    stderr: "inherit",
  }),
];

let shuttingDown = false;

const shutdown = (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (isWindows && child.pid) {
      Bun.spawnSync(["taskkill", "/T", "/F", "/PID", String(child.pid)], {
        stdout: "ignore",
        stderr: "ignore",
      });
    } else {
      child.kill();
    }
  }
  process.exit(code);
};

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

const exitCodes = await Promise.all(children.map((child) => child.exited));
const failed = exitCodes.find((code) => code !== 0);
shutdown(typeof failed === "number" ? failed : 1);
