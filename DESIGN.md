# ci-cost — Design Document

> Inspired by the [awesome-design-docs](https://github.com/mrtzd/awesome-design-docs) collection and the [VoltAgent](https://github.com/VoltAgent/voltagent) philosophy of building agentic, composable CLI tools.

---

## Problem Statement

GitHub Actions billing is a black box. Most developers don't know:
- How much their CI costs per month
- Which workflows are the biggest offenders
- What the top 3 changes would be to cut cost by 50%

Existing tools (GitHub's billing dashboard, third-party cost trackers) show you _what you spent_ but not _why_ or _how to fix it_. `ci-cost` fills this gap by acting like a senior DevOps engineer reviewing your pipelines.

---

## Design Goals

1. **Zero friction** — `npx ci-cost` with no config, no token, no setup
2. **Actionable, not advisory** — every recommendation ships with a copy-pasteable YAML fix
3. **Honest estimates** — show conservative savings numbers with clear assumptions
4. **Progressive enhancement** — works offline with just YAML files; gets better with a GitHub token
5. **CI-friendly** — exit code 1 on HIGH issues, markdown output for PR comments

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                          CLI Entry (index.ts)                    │
│  parseArgs → readWorkflows → analyzeWorkflows → render → exit   │
└───────────────┬─────────────────────────────────────────────────┘
                │
    ┌───────────┴────────────┐
    │                        │
┌───▼────────────┐   ┌───────▼──────────────────────────────────┐
│  reader.ts     │   │  analyzer.ts                              │
│                │   │                                           │
│  readdir()     │   │  for each workflow:                       │
│  readFile()    │   │    checkMissingCache()                    │
│  yaml.load()   │   │    checkSingleJobWithManySteps()          │
│  normalize()   │   │    checkParallelism()                     │
│                │   │    checkConcurrencyGroups()               │
│  ParsedWorkflow│   │    checkRunnerSizes()                     │
└────────────────┘   │    checkFailFast()                        │
                     │    checkShallowClone()                    │
                     │    checkRedundantCheckouts()              │
                     │    checkNpmInstallWithoutCi()             │
                     │                                           │
                     │  → deduplicate → sort by severity         │
                     │  → estimate costs & savings               │
                     └──────────────────────────────────────────┘
                                        │
                    ┌───────────────────┼───────────────────┐
                    │                   │                   │
             ┌──────▼──────┐   ┌────────▼──────┐   ┌───────▼───────┐
             │ reporter.ts │   │ optimizer.ts  │   │  github.ts    │
             │             │   │               │   │               │
             │ renderText()│   │ injectCache() │   │ fetchRuns()   │
             │ renderMd()  │   │ addConcur()   │   │ fetchBilling()│
             └─────────────┘   │ addFetchDepth │   └───────────────┘
                               └───────────────┘
```

### Data Flow

```
.github/workflows/*.yml
         │
         ▼ js-yaml parse
   ParsedWorkflow[]
         │
         ▼ 9 check functions
   Recommendation[]
         │
    ┌────┴────┐
    │         │
    ▼         ▼
  stdout  .github/workflows/optimized/
(text/md)    (--fix mode)
```

---

## Recommendation Engine

Each check is a pure function:

```typescript
type Check = (workflow: ParsedWorkflow) => Recommendation[]
```

This makes checks:
- **Testable in isolation** — pass a fixture workflow, assert recommendations
- **Composable** — run all checks, deduplicate, sort
- **Easy to extend** — add a new file in `src/checks/`, import in `analyzer.ts`

### Severity Calibration

| Severity | Criteria | Examples |
|----------|----------|---------|
| HIGH | >3 min/run savings OR >50% cost reduction | Missing cache, macOS runner for JS code |
| MEDIUM | 1–3 min/run savings OR significant DX improvement | Missing concurrency group, `npm install` vs `npm ci` |
| LOW | <1 min/run savings OR defensive hardening | fail-fast, shallow clone |

### Savings Estimation Model

```
monthly_cost = Σ(jobs) × avg_job_minutes × runner_cost_per_min × 200_runs_per_month

savings_per_run = Σ(recommendations) × estimated_minutes_per_rec

monthly_savings = savings_per_run × runner_cost × 200_runs
```

Assumptions are conservative and documented in `analyzer.ts`.

---

## Key Design Decisions

### Why js-yaml, not a custom parser?

YAML is deceptively complex (anchors, multiline strings, type coercion). `js-yaml` is the de-facto standard for Node.js YAML parsing, well-maintained, and the only runtime dependency. Using it avoids a class of subtle bugs.

### Why exit code 1 on HIGH?

`ci-cost` is designed to run in CI. Exit code 1 on HIGH issues allows teams to enforce CI hygiene as a merge requirement — add it as a required status check and block PRs with HIGH-severity workflow issues.

### Why ESM-only?

Node.js 20+ has first-class ESM support. Using ESM avoids the dual-format packaging complexity (`cjs` + `esm`) and aligns with the ecosystem direction. The `"type": "module"` in `package.json` and `.js` extensions in imports ensure compatibility.

### Why no UI framework?

The terminal output is hand-crafted with ANSI escape codes (`reporter.ts`). No `chalk`, no `ora`, no `ink`. This keeps the dependency footprint minimal, the bundle size tiny, and `npx` startup fast.

### Progressive GitHub API integration

The tool works fully offline with just YAML files. When `--token` + `--repo` are provided, it fetches real run durations from the GitHub API to improve cost estimates. This makes the tool useful for teams with no token and more powerful for teams with one.

---

## Extension Points

### Adding a New Check

1. Create `src/checks/yourcheck.ts`
2. Export `function checkYourThing(workflow: ParsedWorkflow): Recommendation[]`
3. Import and call it in `src/analyzer.ts`

### Adding a New Package Manager

In `src/checks/cache.ts`, add an entry to the `PACKAGE_MANAGERS` array:

```typescript
{
  name: 'bun',
  patterns: [/bun install/],
  cacheYaml: `...`,
  savingsMin: 3,
}
```

### Adding Markdown Report Sections

`reporter.ts` exports `renderMarkdown(result)` — add new sections by extending that function. All data is available in `AnalysisResult`.

---

## Future Work

- [ ] GitHub App integration (post PR comments automatically)
- [ ] Self-hosted runner cost estimation
- [ ] Reusable workflow analysis
- [ ] `--watch` mode to re-analyze on file change
- [ ] Historical trend tracking (store runs in `.ci-cost-history.json`)
- [ ] Integration with Datadog / Grafana for CI cost dashboards
- [ ] VS Code extension for inline recommendations

---

## References

- [GitHub Actions billing docs](https://docs.github.com/en/billing/managing-billing-for-github-actions)
- [actions/cache best practices](https://github.com/actions/cache/blob/main/tips-and-workarounds.md)
- [VoltAgent — composable agentic architecture](https://github.com/VoltAgent/voltagent)
- [awesome-design-docs](https://github.com/mrtzd/awesome-design-docs)
- [GitHub Actions runner images](https://github.com/actions/runner-images)
