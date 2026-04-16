# ci-cost

> Analyze your GitHub Actions workflows and get specific, actionable recommendations to reduce CI time and cost.

<p align="center">
  <img src=".github/demo.svg" alt="ci-cost demo" />
</p>

Like having a CI expert review your pipelines. `ci-cost` reads your `.github/workflows/*.yml` files, finds optimization opportunities, estimates savings, and generates improved workflow files with the `--fix` flag.

---

## Quick Start

```bash
npx ci-cost
```

No install required. Run it from your project root.

---

## Sample Output

```
ci-cost — GitHub Actions Cost Analyzer

Analyzed 3 workflows · 8 jobs · 4 recommendations

SEVERITY  RECOMMENDATION                                        ESTIMATED SAVINGS
────────────────────────────────────────────────────────────────────────────────
HIGH      Add npm cache to install step                         ~4 min saved/run
HIGH      Parallelize lint + test jobs                          ~6 min saved/run
MEDIUM    Add concurrency group to ci.yml                       ~2 min saved/run
LOW       Use fail-fast in matrix job                           ~1 min saved/run

────────────────────────────────────────────────────────────────────────────────

Recommendations:

1. [HIGH] Add npm cache to install step
   File: ci.yml · Job: test
   Job "test" installs npm dependencies without caching. Add actions/cache
   before the install step to restore node_modules across runs.

   Fix:
   - name: Cache node_modules
     uses: actions/cache@v4
     with:
       path: node_modules
       key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
       restore-keys: |
         ${{ runner.os }}-node-

...

Summary

  Estimated monthly cost:    ~$12.80/month
  Time savings per run:      ~13 min/run
  Estimated monthly savings: ~$4.16/month

  Issues:  2 HIGH  1 MEDIUM  1 LOW

  Run with --fix to apply recommendations
```

---

## Features

- **Zero config** — runs from your project root with no setup
- **7 checks** across cache, parallelism, concurrency, runners, matrix strategy, and more
- **Real savings estimates** per recommendation
- **Copy-pasteable YAML fixes** — no guessing, just apply
- **`--fix` mode** — generates optimized workflow files side-by-side
- **Markdown output** — perfect for GitHub PR comments or Notion
- **GitHub API integration** — fetch real run times with `--token`

---

## Options

```
Options:
  --dir=<path>        Workflows directory (default: .github/workflows)
  --token=<token>     GitHub token for live run data
  --repo=owner/repo   GitHub repository for API calls
  --fix               Generate optimized workflows in .github/workflows/optimized/
  --format=markdown   Output as Markdown (for PR comments, Notion, etc.)
  --version           Print version
  --help              Show help
```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `GITHUB_TOKEN` | GitHub personal access token (repos scope) |
| `CI_COST_DIR` | Default workflows directory |

---

## Checks

| Check | Severity | Typical Savings |
|-------|----------|-----------------|
| Missing npm/yarn/pnpm/pip/cargo/gradle/maven cache | HIGH | 3–8 min/run |
| Sequential steps that should be parallel jobs | HIGH | 4–10 min/run |
| No `concurrency` group on PR workflows | MEDIUM | 2 min/run |
| macOS runner used without macOS-specific tools | HIGH | 90% cost reduction |
| Windows runner used without Windows-specific tools | MEDIUM | 50% cost reduction |
| `fail-fast: false` on matrix jobs | LOW | 1–2 min/run |
| Full git history fetched (no `fetch-depth: 1`) | LOW | 30 sec/run |
| `npm install` instead of `npm ci` | MEDIUM | 1 min/run |
| Many jobs redundantly cloning repo | MEDIUM | 1 min/run |

---

## GitHub Runner Cost Reference

| Runner | Price/min | Relative Cost |
|--------|-----------|---------------|
| `ubuntu-latest` | $0.008 | 1x (baseline) |
| `ubuntu-latest` (4-core) | $0.016 | 2x |
| `ubuntu-latest` (8-core) | $0.032 | 4x |
| `ubuntu-latest` (16-core) | $0.064 | 8x |
| `windows-latest` | $0.016 | 2x |
| `macos-latest` | $0.080 | 10x |

> Prices as of 2024. See [GitHub docs](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions#per-minute-rates) for current rates.

---

## Before / After Example

### Before

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:

jobs:
  ci:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4       # ← full history (slow on large repos)
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm install                 # ← no cache: downloads every run
      - run: npm run lint                # ← sequential with test
      - run: npm test                    # ← could run in parallel
      - run: npm run build
```

Problems:
- No dependency caching (~4 min wasted per run)
- Lint, test, and build all sequential (~6 min wasted)
- No concurrency group — every push to a PR queues a new run
- Full git history fetched every time

### After

```yaml
# .github/workflows/ci.yml
name: CI

on:
  push:
    branches: [main]
  pull_request:

concurrency:                            # ← cancel stale PR runs
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1                # ← shallow clone
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'                  # ← built-in npm caching
      - run: npm ci                     # ← faster + deterministic
      - run: npm run lint

  test:
    runs-on: ubuntu-latest             # ← runs in PARALLEL with lint
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm test

  build:
    runs-on: ubuntu-latest
    needs: [lint, test]               # ← only after both pass
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run build
```

Result: ~13 min saved per run, ~$47/month saved (at 200 runs/month).

---

## Use in GitHub Actions (PR Comments)

Add this to your CI workflow to get ci-cost analysis on every PR:

```yaml
# .github/workflows/ci-cost.yml
name: CI Cost Check

on:
  pull_request:
    paths:
      - '.github/workflows/**'

jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1

      - uses: actions/setup-node@v4
        with:
          node-version: '20'

      - run: npx ci-cost --format=markdown >> $GITHUB_STEP_SUMMARY
        continue-on-error: true
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

This adds a cost analysis summary to the Actions tab for every PR that touches your workflows.

---

## Install Globally

```bash
npm install -g ci-cost
ci-cost
ci-cost --fix
ci-cost --format=markdown > ci-report.md
```

---

## Development

```bash
git clone https://github.com/mariotavarez/ci-cost
cd ci-cost
npm install
npm run build
node dist/index.js --dir=.github/workflows
```

---

## License

MIT © [Mario Tavarez](https://github.com/mariotavarez)
