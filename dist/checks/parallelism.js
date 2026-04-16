export function checkParallelism(workflow) {
    const recommendations = [];
    const jobIds = Object.keys(workflow.jobs);
    if (jobIds.length < 2)
        return recommendations;
    // Find jobs that have no `needs` (they run after each other by default in some setups,
    // but more importantly — identify groups that could be restructured)
    const independentJobs = jobIds.filter((id) => {
        const job = workflow.jobs[id];
        return !job?.needs || (Array.isArray(job.needs) && job.needs.length === 0);
    });
    if (independentJobs.length < 2)
        return recommendations;
    // Check if there are jobs that look like lint/format checks mixed with tests
    const lintLikeJobs = independentJobs.filter((id) => {
        const lower = id.toLowerCase();
        const steps = workflow.jobs[id]?.steps ?? [];
        const hasLintRun = steps.some((s) => s.run &&
            /(eslint|tsc|prettier|lint|format|typecheck|type-check|stylelint|biome)/.test(s.run.toLowerCase()));
        return (hasLintRun ||
            /^(lint|format|typecheck|type.?check|style|check|validate)/.test(lower));
    });
    const testLikeJobs = independentJobs.filter((id) => {
        const lower = id.toLowerCase();
        const steps = workflow.jobs[id]?.steps ?? [];
        const hasTestRun = steps.some((s) => s.run &&
            /(jest|vitest|pytest|mocha|karma|cypress|playwright|npm test|yarn test)/.test(s.run.toLowerCase()));
        return (hasTestRun ||
            /^(test|unit.?test|e2e|integration|spec)/.test(lower));
    });
    // If both lint-like and test-like jobs exist but they are all independent, they should be parallel
    if (lintLikeJobs.length > 0 && testLikeJobs.length > 0) {
        // They ARE independent already — good. But check if they're in the same job (sequential steps)
        // which would be the anti-pattern.
        return recommendations;
    }
    // Detect when all jobs are truly sequential (each needs the previous)
    // Build dependency graph
    const hasTransitiveDeps = jobIds.every((id, idx) => {
        if (idx === 0)
            return true;
        const job = workflow.jobs[id];
        return job?.needs !== undefined;
    });
    if (hasTransitiveDeps && jobIds.length >= 3) {
        // Everything is sequential — suggest parallelizing independent jobs
        const noDepJobs = independentJobs.slice(0, 3);
        if (noDepJobs.length >= 2) {
            recommendations.push({
                id: `sequential-jobs-${workflow.fileName}`,
                title: `Parallelize independent jobs in "${workflow.fileName}"`,
                severity: 'HIGH',
                estimatedSavings: `~${Math.min(10, 2 * independentJobs.length)} min per run`,
                explanation: `${independentJobs.length} jobs (${independentJobs.slice(0, 3).join(', ')}${independentJobs.length > 3 ? '...' : ''}) have no dependencies and run sequentially. Jobs without a \`needs:\` key already run in parallel on GitHub Actions — but if they share a single job with sequential steps, split them into separate jobs to unlock parallelism.`,
                yamlFix: `# Split sequential steps into parallel jobs:
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      # ... lint steps only

  test:
    runs-on: ubuntu-latest
    # No 'needs: lint' — runs in parallel with lint
    steps:
      - uses: actions/checkout@v4
      # ... test steps only

  build:
    runs-on: ubuntu-latest
    needs: [lint, test]   # Only build after both pass
    steps:
      - uses: actions/checkout@v4
      # ... build steps`,
                affectedFile: workflow.fileName,
            });
        }
    }
    return recommendations;
}
export function checkSingleJobWithManySteps(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const steps = job.steps ?? [];
        if (steps.length < 6)
            continue;
        // Check if the single job contains both lint-like and test-like steps
        const hasLint = steps.some((s) => s.run &&
            /(eslint|tsc --noEmit|prettier --check|lint|typecheck|biome check)/.test(s.run));
        const hasTest = steps.some((s) => s.run &&
            /(jest|vitest|pytest|mocha|npm test|yarn test|pnpm test)/.test(s.run));
        const hasBuild = steps.some((s) => s.run &&
            /(npm run build|yarn build|pnpm build|tsc -p|webpack|vite build)/.test(s.run));
        const parallelCandidates = [hasLint, hasTest, hasBuild].filter(Boolean).length;
        if (parallelCandidates >= 2) {
            recommendations.push({
                id: `split-jobs-${workflow.fileName}-${jobId}`,
                title: `Split "${jobId}" into parallel jobs (lint + test + build)`,
                severity: 'HIGH',
                estimatedSavings: `~6 min per run`,
                explanation: `Job "${jobId}" runs lint, test, and/or build sequentially in a single job. Splitting them into separate parallel jobs can cut total runtime by 50–70% since they can run concurrently. Each job only needs to wait for the steps it depends on.`,
                yamlFix: `# Split "${jobId}" into parallel jobs:
jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck

  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm test

  build:
    runs-on: ubuntu-latest
    needs: [lint, test]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
      - run: npm ci
      - run: npm run build`,
                affectedFile: workflow.fileName,
                affectedJob: jobId,
            });
        }
    }
    return recommendations;
}
//# sourceMappingURL=parallelism.js.map