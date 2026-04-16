export type Severity = 'HIGH' | 'MEDIUM' | 'LOW';
export interface Recommendation {
    id: string;
    title: string;
    severity: Severity;
    estimatedSavings: string;
    explanation: string;
    yamlFix: string;
    affectedFile: string;
    affectedJob?: string;
}
export interface WorkflowJob {
    name?: string;
    needs?: string | string[];
    runsOn?: string;
    steps?: WorkflowStep[];
    strategy?: {
        matrix?: Record<string, unknown>;
        failFast?: boolean;
    };
    concurrency?: string | {
        group: string;
        cancelInProgress?: boolean;
    };
}
export interface WorkflowStep {
    name?: string;
    uses?: string;
    run?: string;
    with?: Record<string, unknown>;
    env?: Record<string, string>;
}
export interface WorkflowTrigger {
    push?: unknown;
    pull_request?: unknown;
    workflow_dispatch?: unknown;
    [key: string]: unknown;
}
export interface ParsedWorkflow {
    filePath: string;
    fileName: string;
    name?: string;
    on: WorkflowTrigger;
    jobs: Record<string, WorkflowJob>;
    concurrency?: string | {
        group: string;
        cancelInProgress?: boolean;
    };
    raw: string;
}
export interface AnalysisResult {
    workflows: ParsedWorkflow[];
    recommendations: Recommendation[];
    totalEstimatedMonthlyCost: number;
    projectedSavingsPercent: number;
    summary: {
        totalWorkflows: number;
        totalJobs: number;
        highSeverityCount: number;
        mediumSeverityCount: number;
        lowSeverityCount: number;
        estimatedMinutesSavedPerRun: number;
        estimatedMonthlySavings: number;
    };
}
export interface CLIOptions {
    dir: string;
    token?: string;
    repo?: string;
    fix: boolean;
    format: 'text' | 'markdown';
}
export interface RunnerCost {
    name: string;
    pricePerMinute: number;
    cores: number;
}
//# sourceMappingURL=types.d.ts.map