export function checkFailFast(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const strategy = job.strategy;
        if (!strategy?.matrix)
            continue;
        // fail-fast defaults to true in GitHub Actions, but explicit false wastes money
        if (strategy.failFast === false) {
            recommendations.push({
                id: `fail-fast-disabled-${workflow.fileName}-${jobId}`,
                title: `Enable fail-fast for matrix job "${jobId}"`,
                severity: 'LOW',
                estimatedSavings: `~1 min per run`,
                explanation: `Matrix job "${jobId}" has \`fail-fast: false\`. This means all matrix combinations continue even after one fails, burning runner minutes on a broken build. Remove this or set it to \`true\` unless you specifically need all results for reporting.`,
                yamlFix: `# In job "${jobId}", remove fail-fast: false or set to true:
  ${jobId}:
    strategy:
      matrix:
        # ... your matrix config
      # Remove the line: fail-fast: false
      # Or explicitly set: fail-fast: true (this is the default)`,
                affectedFile: workflow.fileName,
                affectedJob: jobId,
            });
        }
        // Check if matrix has no fail-fast set at all (it defaults to true, which is fine,
        // but large matrices benefit from explicit fail-fast)
        const matrixValues = Object.values(strategy.matrix ?? {});
        const matrixSize = matrixValues.reduce((acc, v) => {
            if (Array.isArray(v))
                return acc * v.length;
            return acc;
        }, 1);
        if (matrixSize > 4 && strategy.failFast === undefined) {
            recommendations.push({
                id: `large-matrix-fail-fast-${workflow.fileName}-${jobId}`,
                title: `Explicitly set fail-fast for large matrix job "${jobId}" (${matrixSize} combinations)`,
                severity: 'LOW',
                estimatedSavings: `~2 min per run`,
                explanation: `Matrix job "${jobId}" has ${matrixSize} combinations. Explicitly setting \`fail-fast: true\` ensures the workflow cancels remaining combinations as soon as one fails, saving up to ${matrixSize - 1} runner-minutes per broken run.`,
                yamlFix: `# In job "${jobId}", explicitly set fail-fast:
  ${jobId}:
    strategy:
      fail-fast: true
      matrix:
        # ... your matrix config`,
                affectedFile: workflow.fileName,
                affectedJob: jobId,
            });
        }
    }
    return recommendations;
}
export function checkShallowClone(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const steps = job.steps ?? [];
        const checkoutSteps = steps.filter((s) => s.uses?.startsWith('actions/checkout'));
        for (const step of checkoutSteps) {
            const fetchDepth = step.with?.['fetch-depth'];
            // Check if this is a job that needs full history (e.g., changelog generation, git log)
            const needsFullHistory = steps.some((s) => s.run &&
                /(git log|git history|conventional-changelog|standard-version|semantic-release|changesets)/.test(s.run.toLowerCase()));
            if (fetchDepth === undefined && !needsFullHistory) {
                recommendations.push({
                    id: `shallow-clone-${workflow.fileName}-${jobId}`,
                    title: `Use shallow clone in "${jobId}" job`,
                    severity: 'LOW',
                    estimatedSavings: `~30 sec per run`,
                    explanation: `Job "${jobId}" uses \`actions/checkout\` without \`fetch-depth: 1\`. By default, GitHub fetches the entire git history, which is wasteful for most CI tasks. Add \`fetch-depth: 1\` to only fetch the latest commit.`,
                    yamlFix: `# In job "${jobId}", update your checkout step:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 1   # Only fetch the latest commit (much faster for large repos)`,
                    affectedFile: workflow.fileName,
                    affectedJob: jobId,
                });
                break; // one per job
            }
        }
    }
    return recommendations;
}
export function checkRedundantCheckouts(workflow) {
    const recommendations = [];
    const jobIds = Object.keys(workflow.jobs);
    if (jobIds.length < 3)
        return recommendations;
    // Count jobs with checkout
    const jobsWithCheckout = jobIds.filter((id) => {
        const job = workflow.jobs[id];
        const steps = job?.steps ?? [];
        return steps.some((s) => s.uses?.startsWith('actions/checkout'));
    });
    if (jobsWithCheckout.length < 3)
        return recommendations;
    // Check if there are large artifacts that could be shared
    const hasBuildArtifact = jobIds.some((id) => {
        const job = workflow.jobs[id];
        const steps = job?.steps ?? [];
        return steps.some((s) => s.uses?.startsWith('actions/upload-artifact') ||
            (s.run && /(npm run build|yarn build|pnpm build)/.test(s.run)));
    });
    if (hasBuildArtifact) {
        recommendations.push({
            id: `redundant-checkouts-${workflow.fileName}`,
            title: `${jobsWithCheckout.length} jobs clone the repo — consider artifact sharing`,
            severity: 'MEDIUM',
            estimatedSavings: `~1 min per run`,
            explanation: `${jobsWithCheckout.length} jobs in "${workflow.fileName}" each run \`actions/checkout\`. For large repos or jobs that share build output, upload the build artifact once and download it in dependent jobs instead of re-cloning and re-building.`,
            yamlFix: `# In your build job, upload the artifact:
      - name: Upload build artifact
        uses: actions/upload-artifact@v4
        with:
          name: build-output
          path: dist/
          retention-days: 1

# In dependent jobs, download instead of re-building:
      - name: Download build artifact
        uses: actions/download-artifact@v4
        with:
          name: build-output
          path: dist/`,
            affectedFile: workflow.fileName,
        });
    }
    return recommendations;
}
export function checkNpmInstallWithoutCi(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const steps = job.steps ?? [];
        for (const step of steps) {
            if (!step.run)
                continue;
            // Check for `npm install` instead of `npm ci`
            if (/\bnpm install\b(?!\s+[\w@-])/.test(step.run)) {
                recommendations.push({
                    id: `npm-install-vs-ci-${workflow.fileName}-${jobId}`,
                    title: `Use "npm ci" instead of "npm install" in "${jobId}"`,
                    severity: 'MEDIUM',
                    estimatedSavings: `~1 min per run`,
                    explanation: `Job "${jobId}" uses \`npm install\` which resolves the dependency tree from scratch on every run. Use \`npm ci\` instead — it's faster (skips dependency resolution), deterministic (uses package-lock.json exactly), and fails loudly if the lockfile is out of sync.`,
                    yamlFix: `# Change in job "${jobId}":
      - run: npm ci   # was: npm install
      # npm ci is faster, deterministic, and CI-appropriate`,
                    affectedFile: workflow.fileName,
                    affectedJob: jobId,
                });
                break;
            }
        }
    }
    return recommendations;
}
//# sourceMappingURL=misc.js.map