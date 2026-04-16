export interface WorkflowRunStats {
    workflowName: string;
    averageDurationMinutes: number;
    totalRuns: number;
    totalBillableMinutes: number;
}
export declare function fetchWorkflowRunStats(owner: string, repo: string, token: string): Promise<WorkflowRunStats[]>;
export declare function fetchRepoBillingInfo(owner: string, token: string): Promise<{
    totalMinutesUsed: number;
    includedMinutes: number;
    minutesUsedBreakdown: Record<string, number>;
} | null>;
//# sourceMappingURL=github.d.ts.map