#!/usr/bin/env node

const HELP = `
Find open "good first issue" tasks in open-source GitHub repositories.

Usage:
  node scripts/find-oss-issues.mjs [options]

Options:
  --label <text>    Label to filter by (default: "good first issue"; pass "" to omit)
  --lang <lang>     Language filter (e.g. typescript, javascript, python, go, rust, c, cpp) or "all" (default: all)
  --repo <o/r>      Restrict to repo owner/name (repeat flag or comma-separate for multiple)
  --query <text>    Extra GitHub search keywords (e.g. "stripe", "linux", "docs")
  --limit <n>       Max issues to return, 1-30 (default: 10)
  --sort <key>      Sort: relevance (default best-match), created, updated, comments
  --json            Output raw JSON array of matching issues
  -h, --help        Show this help

Authentication:
  Set GITHUB_TOKEN (or GH_TOKEN) in the environment to use your GitHub token and get higher
  search rate limits. Never hardcode tokens in scripts.

Examples:
  node scripts/find-oss-issues.mjs --limit 8
  node scripts/find-oss-issues.mjs --lang typescript --limit 10
  node scripts/find-oss-issues.mjs --query "linux" --limit 10
  node scripts/find-oss-issues.mjs --repo systemd/systemd --repo containers/podman --limit 15
`;

function parseArgs(argv) {
  const opts = {
    label: "good first issue",
    lang: "all",
    repos: [],
    query: "",
    limit: 10,
    sort: "",
    json: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      return argv[++i];
    };

    if (arg === "-h" || arg === "--help") opts.help = true;
    else if (arg === "--json") opts.json = true;
    else if (arg === "--label") opts.label = next();
    else if (arg.startsWith("--label=")) opts.label = arg.slice(8);
    else if (arg === "--lang") opts.lang = next();
    else if (arg.startsWith("--lang=")) opts.lang = arg.slice(7);
    else if (arg === "--repo") opts.repos.push(...next().split(","));
    else if (arg.startsWith("--repo=")) opts.repos.push(...arg.slice(7).split(","));
    else if (arg === "--query") opts.query = next();
    else if (arg.startsWith("--query=")) opts.query = arg.slice(8);
    else if (arg === "--limit") opts.limit = Number(next());
    else if (arg.startsWith("--limit=")) opts.limit = Number(arg.slice(8));
    else if (arg === "--sort") opts.sort = next();
    else if (arg.startsWith("--sort=")) opts.sort = arg.slice(7);
    else throw new Error(`Unknown option: ${arg} (use --help)`);
  }

  opts.repos = opts.repos.map((r) => r.trim()).filter(Boolean);
  if (!Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > 30) {
    throw new Error("--limit must be an integer between 1 and 30");
  }
  if (opts.sort === "relevance" || opts.sort === "best-match") opts.sort = "";
  const validSorts = ["", "created", "updated", "comments"];
  if (!validSorts.includes(opts.sort)) {
    throw new Error(`--sort must be one of: ${validSorts.filter(Boolean).join(", ")}, relevance (default)`);
  }
  return opts;
}

function buildQuery(opts) {
  const parts = ["is:issue", "state:open", "archived:false"];
  if (opts.label.trim()) parts.push(`label:"${opts.label.replace(/"/g, "")}"`);
  if (opts.lang && opts.lang !== "all") parts.push(`language:${opts.lang}`);
  for (const repo of opts.repos) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error(`Invalid repo format: ${repo} (expected owner/name)`);
    parts.push(`repo:${repo}`);
  }
  if (opts.query.trim()) parts.push(opts.query.trim());
  return parts.join(" ");
}

async function main() {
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

  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  const params = new URLSearchParams({
    q: buildQuery(opts),
    per_page: String(opts.limit),
    page: "1",
  });
  if (opts.sort) params.set("sort", opts.sort);

  const url = `https://api.github.com/search/issues?${params.toString()}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": "fastnextjs-oss-finder",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const bodyText = await res.text();
    let detail = bodyText.slice(0, 300);
    try {
      const parsed = JSON.parse(bodyText);
      if (parsed.message) detail = parsed.message;
    } catch {}
    console.error(`GitHub search failed: HTTP ${res.status} - ${detail}`);
    const reset = res.headers.get("x-ratelimit-reset");
    if (res.status === 403 || res.status === 429) {
      console.error(
        "Rate limit reached. Wait a minute, or set GITHUB_TOKEN in your environment for higher limits" +
          (reset ? ` (resets at ${new Date(Number(reset) * 1000).toISOString()})` : "") +
          ".",
      );
    }
    process.exit(1);
  }

  const data = await res.json();
  const issues = (Array.isArray(data.items) ? data.items : [])
    .filter((item) => !item.pull_request)
    .map((item) => ({
      repo: item.repository_url.replace("https://api.github.com/repos/", ""),
      number: item.number,
      title: item.title,
      url: item.html_url,
      comments: item.comments,
      labels: (item.labels || []).map((l) => (typeof l === "string" ? l : l.name)),
      updatedAt: item.updated_at,
    }));

  if (opts.json) {
    console.log(JSON.stringify(issues, null, 2));
    return;
  }

  if (issues.length === 0) {
    console.log("No matching issues found. Try broadening --lang, --label, or --query.");
    return;
  }

  console.log(
    `Found ${issues.length} open issues (GitHub total matches shown capped at ${Math.min(data.total_count ?? issues.length, 1000)}; search rate limit remaining: ${res.headers.get("x-ratelimit-remaining") ?? "unknown"}):\n`,
  );
  issues.forEach((issue, idx) => {
    console.log(`${idx + 1}. ${issue.repo}#${issue.number}  ${issue.title}`);
    console.log(`   URL:      ${issue.url}`);
    console.log(
      `   Labels:   ${issue.labels.join(", ") || "(none)"}  |  Comments: ${issue.comments}  |  Updated: ${issue.updatedAt.slice(0, 10)}`,
    );
  });
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
