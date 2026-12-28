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

const shutdown = () => {
  for (const child of children) {
    child.kill();
  }
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await Promise.all(children.map((child) => child.exited));
