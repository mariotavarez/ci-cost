// Optional GitHub API integration for fetching real workflow run times
// Only used when --token and --repo are provided
async function githubFetch(path, token) {
    const url = `https://api.github.com${path}`;
    const response = await fetch(url, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: 'application/vnd.github.v3+json',
            'User-Agent': 'ci-cost/1.0',
        },
    });
    if (!response.ok) {
        if (response.status === 401) {
            throw new Error('GitHub token is invalid or expired');
        }
        if (response.status === 403) {
            throw new Error('GitHub token lacks required permissions (needs repo scope)');
        }
        if (response.status === 404) {
            throw new Error(`Repository not found or token lacks access`);
        }
        throw new Error(`GitHub API error: ${response.status} ${response.statusText}`);
    }
    return response.json();
}
export async function fetchWorkflowRunStats(owner, repo, token) {
    const workflowsData = await githubFetch(`/repos/${owner}/${repo}/actions/workflows`, token);
    const stats = [];
    for (const workflow of workflowsData.workflows.slice(0, 10)) {
        try {
            const runsData = await githubFetch(`/repos/${owner}/${repo}/actions/workflows/${workflow.id}/runs?per_page=20&status=completed`, token);
            const runs = runsData.workflow_runs;
            if (runs.length === 0)
                continue;
            let totalDurationMs = 0;
            let validRuns = 0;
            for (const run of runs) {
                const start = new Date(run.run_started_at ?? run.created_at).getTime();
                const end = new Date(run.updated_at).getTime();
                const durationMs = end - start;
                if (durationMs > 0 && durationMs < 3600000) {
                    // sanity: < 1 hour
                    totalDurationMs += durationMs;
                    validRuns++;
                }
            }
            if (validRuns === 0)
                continue;
            const avgDurationMs = totalDurationMs / validRuns;
            const avgDurationMin = avgDurationMs / 60000;
            stats.push({
                workflowName: workflow.name,
                averageDurationMinutes: Math.round(avgDurationMin * 10) / 10,
                totalRuns: runs.length,
                totalBillableMinutes: Math.round(runs.length * avgDurationMin),
            });
        }
        catch {
            // Skip individual workflow errors
        }
    }
    return stats;
}
export async function fetchRepoBillingInfo(owner, token) {
    try {
        const data = await githubFetch(`/orgs/${owner}/settings/billing/actions`, token);
        return {
            totalMinutesUsed: data.total_minutes_used,
            includedMinutes: data.included_minutes,
            minutesUsedBreakdown: data.minutes_used_breakdown,
        };
    }
    catch {
        // May fail for personal accounts or insufficient permissions
        return null;
    }
}
//# sourceMappingURL=github.js.map