# Contributing to Open Source and the Linux Kernel

This guide covers two different worlds that people often mix up:

1. **Open-source projects on GitHub** (including most Linux *userspace/systems* projects like systemd, util-linux, Podman, Cilium, Firecracker, LinuxKit) -> **GitHub Pull Requests**.
2. **The Linux kernel itself** (`torvalds/linux` on GitHub is a read-only mirror) -> **patches sent by plain-text email to maintainer mailing lists**, not GitHub PRs.

This repository includes two helper scripts in `scripts/`:
- `scripts/find-oss-issues.mjs` — searches GitHub's live issue search for real `good first issue` tasks.
- `scripts/linux-patch.mjs` — formats a kernel commit into a `.patch` file, runs `checkpatch` and `get_maintainer` when inside a kernel tree, and prints the exact `git send-email` command for you to review and run.

---

## Part 1: Contributing to other people's open-source projects on GitHub

### Golden rule: quality over quantity

Maintainers are volunteers (or overworked engineers). One small, well-tested, clearly explained PR that solves a real issue is worth a hundred drive-by PRs. Mass-generated AI pull requests have gotten many contributors and even whole AI-agent accounts banned from well-known repositories.

### 1. Find genuine, tractable issues

Use the included finder script (no token needed for light use, ~10 search requests/min; set `GITHUB_TOKEN` in your environment for 30/min):

```bash
# General good first issues
node scripts/find-oss-issues.mjs --limit 10

# TypeScript / JavaScript projects
node scripts/find-oss-issues.mjs --lang typescript --limit 10
node scripts/find-oss-issues.mjs --lang javascript --query "docs" --limit 10

# Linux userspace and systems tools that DO accept GitHub PRs
node scripts/find-oss-issues.mjs --repo systemd/systemd --repo util-linux/util-linux --limit 10
node scripts/find-oss-issues.mjs --repo containers/podman --repo linuxkit/linuxkit --limit 10
node scripts/find-oss-issues.mjs --repo firecracker-microvm/firecracker --limit 10

# Linux-related issues across GitHub
node scripts/find-oss-issues.mjs --query "linux" --lang c --limit 10

# Fresh issues with very little discussion (fewer competing PRs)
node scripts/find-oss-issues.mjs --query "comments:<3" --lang typescript --limit 10
```

### 2. Vet the repository BEFORE writing code

Spend five minutes checking all of these on the repository page:

1. **Are external PRs actually merged?**
   - Go to **Pull requests -> Closed** and filter by `is:pr is:merged -author:<org-owner>`. Look for recent merges from regular outside contributors (within the last few weeks), not just maintainers merging their own branches.
2. **Does `CONTRIBUTING.md` allow outside PRs?**
   - Some projects require you to be assigned the issue first, require an issue discussion before a PR, require signing a **CLA** or **DCO**, or use a specific branch (`develop` rather than `main`) as the PR base. Read `CONTRIBUTING.md` and `.github/pull_request_template.md`.
3. **What is the project's AI policy?**
   - Check `CONTRIBUTING.md` and search issues for "AI policy" / "LLM" / "AI-generated".
   - Many projects (e.g., Ghostty, parts of the Rust/C++ ecosystem, some kernel-adjacent projects) require **explicit disclosure** when AI tools were used, require human understanding of every line, or restrict AI-generated contributions.
   - **Always follow their policy.** Disclose AI assistance honestly in your PR description if their policy asks for it (or as a general matter of transparency), and personally read, understand, build, and test every line before pushing.
4. **Is the issue already solved or claimed?**
   - Open the issue page. Look at:
     - Linked pull requests in the right-hand sidebar ("Development" / timeline mentions `someone opened a PR #...`).
     - Recent comments: has someone already asked to work on it, and did a maintainer assign it to them?
     - Is the issue still reproducible on `main`? (Many `good first issue` labels are stale — verify against current code first!)
5. **Is the scope small and unambiguous?**
   - Prefer bug reports with a clear reproduction or docs/code mismatches over open-ended redesign proposals.
   - Never fix speculative refactoring or run linters across unrelated files.

### 3. Claim politely (without being annoying)

- On competitive projects where issues attract many commenters, leave a short, specific comment explaining **what you plan to change** and ask if it is still available:
  > Hi! I checked `src/cli.ts` on current `main` and can reproduce this — the flag is parsed into `opts.repo` but the error message check reads `opts.repoPath`. I'd like to fix the condition and add a regression test. Is this still open to work on?
- Do **not** write "+1" or "assign me" comments, and do **not** start work on an issue a maintainer explicitly assigned to someone else last week.

### 4. Fork, branch, minimal diff, test

```bash
# Fork on GitHub (or via GitHub CLI: gh repo fork OWNER/REPO --clone)
git clone https://github.com/YOUR-USERNAME/REPO.git
cd REPO
git remote add upstream https://github.com/OWNER/REPO.git

# Create a focused branch
git checkout -b fix/short-descriptive-name

# Make minimal edits, then run the repo's own tests/lint (read package.json / Makefile / Cargo.toml!)
# Commit with a clear message (include -s if the repo uses DCO sign-offs: git commit -s)

git push -u origin fix/short-descriptive-name
```

Keep your diff **minimal**:
- Touch only files necessary for the fix. Do not reformat whole files, upgrade dependencies unnecessarily, or change line endings across the repo.
- Match the project's existing code style and test framework.
- Add a regression test that fails without your fix and passes with it, whenever the repo has tests.

### 5. Open the Pull Request

Write a clear, human-readable PR body:
- `Closes #<issue-number>` (or `Fixes #...` — links and auto-closes the issue on merge; use `Refs #...` if the issue covers more work than your PR).
- **Root cause** (1–3 sentences).
- **What changed** (bullet list of the 2–4 specific changes).
- **How I tested** (exact commands you ran and their result, e.g. `npm test` -> `142 passed`, plus manual reproduction steps).
- **AI disclosure** if the repo requires it (or honestly state what tools assisted).
- Fill in every section of the repo's `.github/pull_request_template.md` if present.

### 6. During code review

- Reply to review comments with substance; don't just push force-updates without saying what changed.
- Never take review feedback personally. Maintainers may push back on style or approach — adapt or politely discuss trade-offs.
- Do not ping maintainers (`@username`) after only a day or two. Check the repo's review SLA in `CONTRIBUTING.md` (often 1–2 weeks).
- If a PR is rejected, thank the maintainer and move on — do not open duplicate PRs arguing the same change.

---

## Part 2: Contributing to the Linux kernel ("lunix")

### Why you cannot open a GitHub PR to `torvalds/linux`

The official Linux kernel source lives on kernel.org (`https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git`). The `torvalds/linux` repository on GitHub is an automated **mirror** maintained for visibility. Linux kernel development uses **email-based patch workflows** (patch emails sent to subsystem mailing lists and maintainers, applied with `git am`). Opening a pull request on `torvalds/linux` will not reach subsystem maintainers.

> Good news: if you want to contribute to the Linux ecosystem with normal GitHub PRs, many Linux **userspace** projects accept them: `systemd/systemd`, `util-linux/util-linux`, `containers/podman`, `linuxkit/linuxkit`, `cilium/cilium`, `bpftrace/bpftrace`, `firecracker-microvm/firecracker`, `ovn-org/ovn` (some lists), etc. Use Part 1 for those.

### Official kernel documentation (read these first)

Inside any kernel source tree:
- `Documentation/process/submitting-patches.rst` — **the** canonical guide to formatting, submitting, and getting patches accepted.
- `Documentation/process/development-process.rst` and `Documentation/process/5.Posting.rst` — how the kernel development cycle works, review expectations, etiquette.
- `Documentation/process/coding-style.rst` — kernel C style rules (tabs of 8 spaces, brace placement, naming, max line length guidance).

Online mirrors exist at `https://www.kernel.org/doc/html/latest/process/submitting-patches.html` — always prefer reading the copy in the exact tree version you are patching.

### 1. Clone the right tree

| Tree | URL | When to use |
| --- | --- | --- |
| Mainline Linus tree | `https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git` | Most general changes and new development against current `master` |
| Subsystem tree (e.g. `linux-usb`, `netdev`) | Listed in `MAINTAINERS` under the `T:` (git tree) field | Patches for a subsystem should be based on its `-next` branch if `MAINTAINERS` or recent commits say so |
| `linux-next` integration tree | `git://git.kernel.org/pub/scm/linux/kernel/git/next/linux-next.git` | Testing integration; often used as base for new drivers/features depending on subsystem workflow |

Cloning the full kernel takes time and disk space (~5+ GB with history). Practical options:

```bash
# Fast partial clone (fetches blobs on demand; enough for diffing, editing, building)
git clone --filter=blob:none https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git
cd linux

# Full git history of changed files helps get_maintainer.pl and understanding conventions:
git log -n 20 -- path/to/subsystem/file.c
```

For a small fix, also check if the same bug exists in the latest stable (`linux-stable`) — security bugs and regressions may need to be marked for stable backporting (`Fixes:` tag and `Cc: stable@vger.kernel.org` tag — read `Documentation/process/stable-kernel-rules.rst` before using `Cc: stable`).

### 2. Set your real identity and DCO sign-off

The kernel requires a **Developer Certificate of Origin (DCO)** sign-off on every commit:

```
Signed-off-by: Your Real Name <your.real.email@example.com>
```

By adding `Signed-off-by`, you certify that you wrote the code or otherwise have the right to submit it under the GPL-2.0 license. Use your **real legal name** (not nicknames, handles, or company pseudonyms) — see `Documentation/process/1.Intro.rst` / `submitting-patches.rst` section "Sign your work - the Developer's Certificate of Origin".

```bash
git config user.name "Your Real Name"
git config user.email "your.real.email@example.com"

# Commit with -s to append Signed-off-by automatically:
git commit -s -m "subsystem: driver: fix null pointer dereference in probe"

# If you already committed without -s:
git commit --amend -s
```

### 3. Find real, welcome work (avoid "cleanups" that get rejected)

Maintainers routinely ignore or reject mass "cleanup" patches. Here is what actually gets accepted from newcomers:

- **Real bugs with reproductions** from <https://bugzilla.kernel.org> — pick open regressions (`Regression` keyword or recent kernel version) and comment on the bugzilla entry saying you are investigating so others don't duplicate your work. CC the bug reporter on your patch email (`Reported-by: Name <email>` tag in commit message if appropriate).
- **`drivers/staging/` `TODO` files**: many staging drivers have a `TODO` file listing concrete functional tasks to graduate the driver out of staging (rewrite ioctl interface, remove custom list macros, convert to standard kernel APIs — *not* whitespace cleanups). The staging mailing list is `driverdev-devel@lists.linuxfoundation.org` (rules for staging are in `drivers/staging/MAINTAINERS` — staging often has specific rules like sending against `staging-next`).
- **Static analyzer reports on your target driver**: run Sparse (`make C=1 CHECK=sparse path/to/file.o`), Smatch, or Coccinelle (`make coccicheck`) and fix a genuine bug report (uninitialized variable, unchecked return value of `kmalloc`/`platform_get_resource`, refcount leak, sleeping in atomic context). Verify each warning is real before patching — false positives are common and patches that silence a checker by changing semantics wrongly get rejected.
- **Documentation bugs that are factually wrong**: wrong function signature in kernel-doc comments, broken commands in `Documentation/` that you verified fail and fixed. Avoid sending dozens of single-character typo patches to LKML.
- **Do NOT**:
  - Run `scripts/checkpatch.pl --fix` on random old files. Maintainers explicitly ban drive-by whitespace/line-length cleanups to random files (many `MAINTAINERS` entries state this explicitly).
  - Replace `printk` with `pr_info` across random files without a subsystem-specific reason.
  - Submit patches for code that is being removed or for non-mainline vendor kernels.

### 4. Build and test your change (non-negotiable for code patches)

A patch you cannot compile and explain is not ready to email.

**Build a kernel (x86_64 example on Linux):**

```bash
sudo apt install build-essential flex bison libssl-dev libelf-dev bc dwarves perl git
make defconfig            # or: make localmodconfig (uses your running distro kernel's modules — faster!)
make -j$(nproc) bzImage
```

**Build just your touched driver/object with extra warnings (`W=1`) and Sparse (`C=1`) — much faster feedback:**

```bash
make M=drivers/your/subsystem -j$(nproc) W=1 modules
make drivers/path/to/file.o W=1 C=1 CHECK=sparse
```

**Cross-compile for another architecture (e.g., testing an ARM driver on x86 host):**

```bash
sudo apt install gcc-aarch64-linux-gnu
make ARCH=arm64 CROSS_COMPILE=aarch64-linux-gnu- defconfig
make ARCH=arm64 CROSS_COMPILE=aarch64-linux-gnu- -j$(nproc) drivers/path/to/file.o W=1
```

**Boot in QEMU to test kernel core changes** (`Documentation/admin-guide/quick-start.rst` and QEMU docs): boot `arch/x86/boot/bzImage` with an initramfs and reproduce/verify your fix.

**If you could only compile-test (not hardware-test)** a driver patch: be **explicitly honest** in your cover letter / commit notes (`Compile-tested only on x86_64; no hardware available`). Reviewers respect honesty and may test on real hardware; pretending hardware testing happened destroys trust permanently.

### 5. Generate and check your patch

Use `git format-patch` (or the included helper script, run from the kernel tree root):

```bash
# Standard way:
git format-patch -1 -s
./scripts/checkpatch.pl 0001-*.patch

# Or using this repo's helper (prints maintainer contacts and the git send-email command):
node /path/to/fast-nextjs/scripts/linux-patch.mjs --to subsystem-list@vger.kernel.org
```

`linux-patch.mjs` also runs `get_maintainer.pl` on your changed files to show subsystem maintainers and mailing lists.

Fix all `ERROR` and `WARNING` lines reported by `checkpatch.pl` on **your changed lines**. `CHECK` items are advisory (read `submitting-patches.rst`). Some subsystems have stricter local style (e.g., networking prefers specific layouts — read recent commits in that directory with `git log -n 15`).

### 6. Find who to email (`get_maintainer.pl` + `MAINTAINERS`)

```bash
./scripts/get_maintainer.pl -f drivers/usb/core/hub.c
# Or for a whole directory:
./scripts/get_maintainer.pl -f drivers/usb/core/
```

Typical recipients from its output:
- **To:** subsystem maintainers listed as `(maintainer:SUBSYSTEM NAME)` (e.g., `Greg Kroah-Hartman <gregkh@linuxfoundation.org>`) and the subsystem mailing list (`list` entries like `linux-usb@vger.kernel.org`).
- **Cc:** people who authored related commits (`git log` authors, reviewers from similar patches — `get_maintainer.pl` finds recent commit authors by default), plus **`linux-kernel@vger.kernel.org`** for general subsystems (some subsystems don't require LKML Cc — check `submitting-patches.rst` and subsystem practice; `get_maintainer` marks lists as `open list` vs `moderated list`).

Do not send huge patches (`> ~150KB`) or gzipped attachments to vger lists — vger rejects large MIME attachments and HTML mail.

### 7. Format the email body correctly (`---` separator and version notes)

The commit message becomes the email body. Explain **why** the change is needed (root cause, failure symptom, what goes wrong), not just restate the diff.

Example structure:

```text
Subject: [PATCH v2] staging: rtl8723bs: fix buffer overflow in rtw_cfg80211

The SSID length from userspace is trusted without checking IW_ESSID_MAX_SIZE,
which lets a malformed SIOCSIWESSID request write past ssid[] on the stack.

Validate ssid_len before copying and return -EINVAL when it exceeds
IW_ESSID_MAX_SIZE.

Reported-by: Jane Reporter <jane@example.com>
Closes: https://bugzilla.kernel.org/show_bug.cgi?id=12345
Fixes: a1b2c3d4e5f6 ("staging: rtl8723bs: initial import")
Signed-off-by: Your Real Name <your.real.email@example.com>
---
Changes in v2:
- Return -EINVAL instead of clamping length (suggested by Reviewer Name)
- Fix kernel-doc parameter description

 drivers/staging/rtl8723bs/os_dep/ioctl_cfg80211.c | 4 ++++
 1 file changed, 4 insertions(+)
```

Everything **below the `---` line** (like `Changes in v2:` and the diffstat) is stripped out of the final commit message by `git am` / `b4`, while remaining visible to reviewers in the email.

### 8. Configure `git send-email` and send

Set up `~/.gitconfig` (outside any project repo — never commit credentials):

```ini
[sendemail]
	smtpserver = smtp.gmail.com
	smtpserverport = 587
	smtpencryption = tls
	smtpuser = your.real.email@gmail.com
	smtppass = <app-password-or-oauth2-token>
	assume8bitencoding = utf-8
	confirm = always
```

For Gmail/Google Workspace: enable 2-Step Verification and create an **App Password** (or configure OAuth2 via `git-credential-oauth`). Never use your normal account password, and never paste passwords into a repository.

Send a **test patch to yourself** first to verify plain-text formatting and no line-wrapping:

```bash
git send-email --to="your.real.email@gmail.com" 0001-*.patch
```

Verify in your email client (`View message source` / `Show original`) that:
- Content-Type is `text/plain; charset="utf-8"` (no HTML part)
- Patch lines are not line-wrapped and leading spaces/tabs are preserved (tabs as 8 spaces or exact tabs, not converted to random spaces)

Then send for real (or run the command printed by `scripts/linux-patch.mjs`):

```bash
git send-email \
  --to="Maintainer Name <maintainer@kernel.org>" \
  --to="subsystem-list@vger.kernel.org" \
  --cc="linux-kernel@vger.kernel.org" \
  0001-*.patch
```

To send a v2 after review feedback:
1. Amend your commit (`git commit --amend -s`) — don't stack a "fix review comments" second commit for the same logical change.
2. Regenerate with version prefix:
   ```bash
   git format-patch -1 -v2 -s
   ```
3. Add `Changes in v2:` bullet list below the `---` line (edit the patch file or use `git notes` / editor before sending, or `git format-patch` `--notes`).

### 9. Modern helper: `b4` and `lore.kernel.org`

- **Public archives**: every vger mailing list is archived with full threads and patch attachments at `https://lore.kernel.org/<list-name>/` (e.g. `https://lore.kernel.org/linux-usb/`). You can read reviews without being subscribed to high-volume lists, or subscribe (plain text, digests off) and filter into folders.
- **`b4` tool** (<https://b4.docs.kernel.org/>): the modern standard tool for kernel patch workflows. `b4 prep` creates a tracking branch with a cover letter, `b4 prep --edit-cover` manages cover letters and `Diff` changelogs across v1/v2/v3 automatically, and `b4 send` formats and sends via SMTP with proper threading and checksums. Once comfortable with `git format-patch` + `git send-email`, `b4` saves a lot of manual effort on multi-version patch series.
- **Review timeline**: kernel maintainers are busy. If nobody responds after ~1 week for non-staging or ~1–2 weeks for busy lists, a polite one-line bump reply on the same thread (`Gentle ping — any feedback on this v2?`) is acceptable (see `Documentation/process/5.Posting.rst` — "How to avoid getting your patch ignored"). Never open a new email thread for a bump.

---

## Contributing to THIS repository (FastNextJS)

If you are contributing back to FastNextJS itself, see [../CONTRIBUTING.md](../CONTRIBUTING.md) — normal GitHub PRs, CI checks, and shared-type conventions apply.
