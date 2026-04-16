import { checkMissingCache } from './checks/cache.js';
import { checkParallelism, checkSingleJobWithManySteps } from './checks/parallelism.js';
import { checkConcurrencyGroups } from './checks/concurrency.js';
import { checkRunnerSizes, RUNNER_COSTS } from './checks/runners.js';
import { checkFailFast, checkShallowClone, checkRedundantCheckouts, checkNpmInstallWithoutCi, } from './checks/misc.js';
// Estimate average job runtime in minutes (conservative)
const AVERAGE_JOB_MINUTES = 8;
// Assume 200 runs/month (typical active project)
const RUNS_PER_MONTH = 200;
function estimateWorkflowCost(workflow) {
    let totalCost = 0;
    for (const job of Object.values(workflow.jobs)) {
        const runner = typeof job.runsOn === 'string' ? job.runsOn : 'ubuntu-latest';
        const costPerMin = RUNNER_COSTS[runner] ?? RUNNER_COSTS['ubuntu-latest'] ?? 0.008;
        totalCost += AVERAGE_JOB_MINUTES * costPerMin * RUNS_PER_MONTH;
    }
    return totalCost;
}
function parseSavingsMinutes(savings) {
    const match = savings.match(/~(\d+)\s*min/);
    if (match?.[1])
        return parseInt(match[1], 10);
    return 0;
}
export function analyzeWorkflows(workflows) {
    const allRecommendations = [];
    for (const workflow of workflows) {
        const checks = [
            ...checkMissingCache(workflow),
            ...checkSingleJobWithManySteps(workflow),
            ...checkParallelism(workflow),
            ...checkConcurrencyGroups(workflow),
            ...checkRunnerSizes(workflow),
            ...checkFailFast(workflow),
            ...checkShallowClone(workflow),
            ...checkRedundantCheckouts(workflow),
            ...checkNpmInstallWithoutCi(workflow),
        ];
        allRecommendations.push(...checks);
    }
    // Deduplicate by id
    const seen = new Set();
    const uniqueRecs = allRecommendations.filter((r) => {
        if (seen.has(r.id))
            return false;
        seen.add(r.id);
        return true;
    });
    // Sort: HIGH first, then MEDIUM, then LOW
    const severityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    uniqueRecs.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
    // Calculate estimated costs and savings
    let totalMonthlyCost = 0;
    for (const w of workflows) {
        totalMonthlyCost += estimateWorkflowCost(w);
    }
    let totalMinutesSavedPerRun = 0;
    for (const rec of uniqueRecs) {
        totalMinutesSavedPerRun += parseSavingsMinutes(rec.estimatedSavings);
    }
    // Estimate monthly savings (assume ubuntu runner cost for simplicity)
    const estimatedMonthlySavings = totalMinutesSavedPerRun * (RUNNER_COSTS['ubuntu-latest'] ?? 0.008) * RUNS_PER_MONTH;
    const projectedSavingsPercent = totalMonthlyCost > 0
        ? Math.min(80, Math.round((estimatedMonthlySavings / totalMonthlyCost) * 100))
        : 0;
    const totalJobs = workflows.reduce((acc, w) => acc + Object.keys(w.jobs).length, 0);
    return {
        workflows,
        recommendations: uniqueRecs,
        totalEstimatedMonthlyCost: Math.round(totalMonthlyCost * 100) / 100,
        projectedSavingsPercent,
        summary: {
            totalWorkflows: workflows.length,
            totalJobs,
            highSeverityCount: uniqueRecs.filter((r) => r.severity === 'HIGH').length,
            mediumSeverityCount: uniqueRecs.filter((r) => r.severity === 'MEDIUM').length,
            lowSeverityCount: uniqueRecs.filter((r) => r.severity === 'LOW').length,
            estimatedMinutesSavedPerRun: totalMinutesSavedPerRun,
            estimatedMonthlySavings: Math.round(estimatedMonthlySavings * 100) / 100,
        },
    };
}
//# sourceMappingURL=analyzer.js.map