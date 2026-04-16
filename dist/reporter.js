// ANSI color codes
const colors = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    green: '\x1b[32m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    bgRed: '\x1b[41m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m',
    gray: '\x1b[90m',
};
function severityColor(severity) {
    switch (severity) {
        case 'HIGH': return colors.red;
        case 'MEDIUM': return colors.yellow;
        case 'LOW': return colors.blue;
    }
}
function severityBadge(severity) {
    const color = severityColor(severity);
    return `${color}${colors.bold}${severity.padEnd(6)}${colors.reset}`;
}
function formatSavings(savings) {
    return `${colors.green}${savings}${colors.reset}`;
}
export function renderText(result) {
    const lines = [];
    const { summary, recommendations } = result;
    lines.push('');
    lines.push(`${colors.bold}${colors.cyan}ci-cost${colors.reset} — GitHub Actions Cost Analyzer`);
    lines.push('');
    // Summary header
    lines.push(`${colors.dim}Analyzed ${summary.totalWorkflows} workflow${summary.totalWorkflows !== 1 ? 's' : ''}` +
        ` · ${summary.totalJobs} job${summary.totalJobs !== 1 ? 's' : ''}` +
        ` · ${recommendations.length} recommendation${recommendations.length !== 1 ? 's' : ''}${colors.reset}`);
    lines.push('');
    if (recommendations.length === 0) {
        lines.push(`${colors.green}${colors.bold} No issues found! Your workflows look well-optimized.${colors.reset}`);
        lines.push('');
        return lines.join('\n');
    }
    // Column header
    lines.push(`${colors.bold}${'SEVERITY'.padEnd(8)}  ${'RECOMMENDATION'.padEnd(52)}  ESTIMATED SAVINGS${colors.reset}`);
    lines.push(colors.dim + '─'.repeat(80) + colors.reset);
    // Show top 10 recommendations
    const topRecs = recommendations.slice(0, 10);
    for (const rec of topRecs) {
        const title = rec.title.length > 52 ? rec.title.substring(0, 49) + '...' : rec.title;
        lines.push(`${severityBadge(rec.severity)}  ${title.padEnd(52)}  ${formatSavings(rec.estimatedSavings)}`);
    }
    if (recommendations.length > 10) {
        lines.push(`${colors.dim}  ... and ${recommendations.length - 10} more recommendations${colors.reset}`);
    }
    lines.push('');
    lines.push(colors.dim + '─'.repeat(80) + colors.reset);
    // Detailed recommendations
    lines.push('');
    lines.push(`${colors.bold}Recommendations:${colors.reset}`);
    lines.push('');
    topRecs.forEach((rec, i) => {
        lines.push(`${colors.bold}${i + 1}. ${severityColor(rec.severity)}[${rec.severity}]${colors.reset}${colors.bold} ${rec.title}${colors.reset}`);
        lines.push(`   ${colors.dim}File: ${rec.affectedFile}${rec.affectedJob ? ` · Job: ${rec.affectedJob}` : ''}${colors.reset}`);
        lines.push(`   ${rec.explanation}`);
        lines.push('');
        lines.push(`   ${colors.cyan}Fix:${colors.reset}`);
        const fixLines = rec.yamlFix.split('\n');
        for (const line of fixLines) {
            lines.push(`   ${colors.dim}${line}${colors.reset}`);
        }
        lines.push('');
    });
    // Summary box
    lines.push(colors.dim + '─'.repeat(80) + colors.reset);
    lines.push('');
    lines.push(`${colors.bold}Summary${colors.reset}`);
    lines.push('');
    const costLine = result.totalEstimatedMonthlyCost > 0
        ? `  Estimated monthly cost:   ${colors.yellow}~$${result.totalEstimatedMonthlyCost.toFixed(2)}/month${colors.reset}`
        : '';
    if (costLine)
        lines.push(costLine);
    lines.push(`  Time savings per run:     ${colors.green}~${summary.estimatedMinutesSavedPerRun} min/run${colors.reset}`);
    if (summary.estimatedMonthlySavings > 0) {
        lines.push(`  Estimated monthly savings: ${colors.green}~$${summary.estimatedMonthlySavings.toFixed(2)}/month${colors.reset}`);
    }
    lines.push('');
    const breakdown = [
        summary.highSeverityCount > 0
            ? `${colors.red}${summary.highSeverityCount} HIGH${colors.reset}`
            : '',
        summary.mediumSeverityCount > 0
            ? `${colors.yellow}${summary.mediumSeverityCount} MEDIUM${colors.reset}`
            : '',
        summary.lowSeverityCount > 0
            ? `${colors.blue}${summary.lowSeverityCount} LOW${colors.reset}`
            : '',
    ]
        .filter(Boolean)
        .join('  ');
    if (breakdown) {
        lines.push(`  Issues:  ${breakdown}`);
    }
    lines.push('');
    lines.push(`  ${colors.dim}Run with ${colors.reset}${colors.cyan}--fix${colors.reset}${colors.dim} to generate optimized workflow files${colors.reset}`);
    lines.push('');
    return lines.join('\n');
}
export function renderMarkdown(result) {
    const lines = [];
    const { summary, recommendations } = result;
    lines.push('## CI Cost Analysis');
    lines.push('');
    lines.push(`> Analyzed **${summary.totalWorkflows} workflow${summary.totalWorkflows !== 1 ? 's' : ''}** · ` +
        `**${summary.totalJobs} job${summary.totalJobs !== 1 ? 's' : ''}** · ` +
        `**${recommendations.length} recommendation${recommendations.length !== 1 ? 's' : ''}**`);
    lines.push('');
    if (recommendations.length === 0) {
        lines.push('No issues found. Your workflows look well-optimized.');
        return lines.join('\n');
    }
    // Summary table
    lines.push('### Summary');
    lines.push('');
    lines.push('| Metric | Value |');
    lines.push('|--------|-------|');
    if (result.totalEstimatedMonthlyCost > 0) {
        lines.push(`| Estimated monthly cost | ~$${result.totalEstimatedMonthlyCost.toFixed(2)}/month |`);
    }
    lines.push(`| Time savings per run | ~${summary.estimatedMinutesSavedPerRun} min/run |`);
    if (summary.estimatedMonthlySavings > 0) {
        lines.push(`| Estimated monthly savings | ~$${summary.estimatedMonthlySavings.toFixed(2)}/month |`);
    }
    lines.push(`| HIGH severity | ${summary.highSeverityCount} |`);
    lines.push(`| MEDIUM severity | ${summary.mediumSeverityCount} |`);
    lines.push(`| LOW severity | ${summary.lowSeverityCount} |`);
    lines.push('');
    // Recommendations table
    lines.push('### Recommendations');
    lines.push('');
    lines.push('| Severity | Recommendation | Savings | File |');
    lines.push('|----------|----------------|---------|------|');
    for (const rec of recommendations) {
        const badge = rec.severity === 'HIGH'
            ? '🔴 HIGH'
            : rec.severity === 'MEDIUM'
                ? '🟡 MEDIUM'
                : '🔵 LOW';
        lines.push(`| ${badge} | ${rec.title} | ${rec.estimatedSavings} | \`${rec.affectedFile}\` |`);
    }
    lines.push('');
    // Detailed recommendations
    lines.push('### Details');
    lines.push('');
    recommendations.forEach((rec, i) => {
        const badge = rec.severity === 'HIGH' ? '🔴' : rec.severity === 'MEDIUM' ? '🟡' : '🔵';
        lines.push(`#### ${i + 1}. ${badge} ${rec.title}`);
        lines.push('');
        lines.push(`**File:** \`${rec.affectedFile}\`${rec.affectedJob ? ` · **Job:** \`${rec.affectedJob}\`` : ''}`);
        lines.push(`**Savings:** ${rec.estimatedSavings}`);
        lines.push('');
        lines.push(rec.explanation);
        lines.push('');
        lines.push('**Fix:**');
        lines.push('```yaml');
        lines.push(rec.yamlFix);
        lines.push('```');
        lines.push('');
    });
    lines.push('---');
    lines.push('*Generated by [ci-cost](https://github.com/mariotavarez/ci-cost)*');
    return lines.join('\n');
}
//# sourceMappingURL=reporter.js.map