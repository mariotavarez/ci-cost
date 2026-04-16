import type { ParsedWorkflow, Recommendation } from '../types.js';

export function checkConcurrencyGroups(workflow: ParsedWorkflow): Recommendation[] {
  const recommendations: Recommendation[] = [];

  const on = workflow.on as Record<string, unknown>;
  const hasPRTrigger =
    on['pull_request'] !== undefined ||
    on['pull_request_target'] !== undefined;

  if (!hasPRTrigger) return recommendations;

  // Check if top-level concurrency is already set
  if (workflow.concurrency) return recommendations;

  // Check if all jobs have their own concurrency
  const allJobsHaveConcurrency = Object.values(workflow.jobs).every(
    (j) => j.concurrency !== undefined
  );
  if (allJobsHaveConcurrency) return recommendations;

  const workflowName = workflow.name ?? workflow.fileName.replace(/\.ya?ml$/, '');

  recommendations.push({
    id: `missing-concurrency-${workflow.fileName}`,
    title: `Add concurrency group to "${workflow.fileName}"`,
    severity: 'MEDIUM',
    estimatedSavings: `~2 min per run`,
    explanation: `"${workflow.fileName}" runs on pull requests but has no \`concurrency\` setting. Without it, every push to a PR branch queues a new run while the previous one is still running — wasting runner minutes. A concurrency group cancels stale runs automatically.`,
    yamlFix: `# Add at the top level of your workflow (after 'on:'):
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true

# For deployment workflows where you want to queue instead of cancel:
# concurrency:
#   group: deploy-\${{ github.ref }}
#   cancel-in-progress: false`,
    affectedFile: workflow.fileName,
  });

  return recommendations;
}
