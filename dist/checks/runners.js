// GitHub-hosted runner costs (USD per minute, 2024)
export const RUNNER_COSTS = {
    'ubuntu-latest': 0.008,
    'ubuntu-22.04': 0.008,
    'ubuntu-20.04': 0.008,
    'ubuntu-24.04': 0.008,
    'windows-latest': 0.016,
    'windows-2022': 0.016,
    'windows-2019': 0.016,
    'macos-latest': 0.08,
    'macos-14': 0.08,
    'macos-13': 0.08,
    'macos-12': 0.08,
    // Large runners
    'ubuntu-latest-4-cores': 0.016,
    'ubuntu-latest-8-cores': 0.032,
    'ubuntu-latest-16-cores': 0.064,
};
export function checkRunnerSizes(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const runner = job.runsOn;
        if (!runner || typeof runner !== 'string')
            continue;
        const steps = job.steps ?? [];
        // Detect if macOS runner is used for something that doesn't need it
        if (runner.startsWith('macos-')) {
            const hasMacSpecificStep = steps.some((s) => s.run &&
                /(xcode|swift|xcrun|xcodebuild|pod install|fastlane|simulator)/.test(s.run.toLowerCase()));
            const hasMacSpecificAction = steps.some((s) => s.uses &&
                /(apple|xcode|ios|macos-app)/.test(s.uses.toLowerCase()));
            if (!hasMacSpecificStep && !hasMacSpecificAction) {
                recommendations.push({
                    id: `expensive-runner-macos-${workflow.fileName}-${jobId}`,
                    title: `Switch "${jobId}" from macOS to ubuntu runner`,
                    severity: 'HIGH',
                    estimatedSavings: `~$0.072/min saved (10x cost reduction)`,
                    explanation: `Job "${jobId}" uses \`${runner}\` (10x more expensive than ubuntu) but doesn't appear to need macOS-specific tools. macOS runners cost $0.08/min vs $0.008/min for ubuntu. Unless you're building iOS/macOS apps, switch to ubuntu.`,
                    yamlFix: `# In job "${jobId}", change:
  ${jobId}:
    runs-on: ubuntu-latest   # was: ${runner}`,
                    affectedFile: workflow.fileName,
                    affectedJob: jobId,
                });
            }
        }
        // Detect if Windows runner is used unnecessarily
        if (runner.startsWith('windows-')) {
            const hasWindowsSpecificStep = steps.some((s) => s.run &&
                /(\.exe|\.bat|\.ps1|powershell|cmd\.exe|msbuild|nuget|dotnet|\.sln|\.csproj)/.test(s.run.toLowerCase()));
            if (!hasWindowsSpecificStep) {
                recommendations.push({
                    id: `expensive-runner-windows-${workflow.fileName}-${jobId}`,
                    title: `Switch "${jobId}" from Windows to ubuntu runner`,
                    severity: 'MEDIUM',
                    estimatedSavings: `~$0.008/min saved (2x cost reduction)`,
                    explanation: `Job "${jobId}" uses \`${runner}\` (2x more expensive than ubuntu) but doesn't appear to need Windows-specific tooling. Switch to \`ubuntu-latest\` for non-Windows workloads.`,
                    yamlFix: `# In job "${jobId}", change:
  ${jobId}:
    runs-on: ubuntu-latest   # was: ${runner}`,
                    affectedFile: workflow.fileName,
                    affectedJob: jobId,
                });
            }
        }
    }
    return recommendations;
}
//# sourceMappingURL=runners.js.map