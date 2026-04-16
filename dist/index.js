#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { join, resolve } from 'node:path';
import { readWorkflows } from './reader.js';
import { analyzeWorkflows } from './analyzer.js';
import { renderText, renderMarkdown } from './reporter.js';
import { generateOptimizedWorkflows } from './optimizer.js';
import { fetchWorkflowRunStats } from './github.js';
const VERSION = '1.0.0';
function printHelp() {
    console.log(`
ci-cost v${VERSION} — Analyze GitHub Actions workflows and cut CI time & cost

USAGE
  npx ci-cost [options]
  ci-cost [options]

OPTIONS
  --dir=<path>       Workflows directory (default: .github/workflows)
  --token=<token>    GitHub token for live run data (or set GITHUB_TOKEN env var)
  --repo=<owner/repo> GitHub repository for API calls (e.g. --repo=acme/myapp)
  --fix              Generate optimized workflow files in .github/workflows/optimized/
  --format=<fmt>     Output format: text (default) or markdown
  --version          Print version
  --help             Show this help

EXAMPLES
  npx ci-cost
  npx ci-cost --dir=.github/workflows
  npx ci-cost --token=\$GITHUB_TOKEN --repo=acme/myapp
  npx ci-cost --fix
  npx ci-cost --format=markdown > ci-report.md

ENVIRONMENT
  GITHUB_TOKEN       GitHub personal access token (repos scope)
  CI_COST_DIR        Default workflows directory
`);
}
async function main() {
    let args;
    try {
        args = parseArgs({
            args: process.argv.slice(2),
            options: {
                dir: { type: 'string', default: process.env['CI_COST_DIR'] ?? '.github/workflows' },
                token: { type: 'string', default: process.env['GITHUB_TOKEN'] },
                repo: { type: 'string' },
                fix: { type: 'boolean', default: false },
                format: { type: 'string', default: 'text' },
                version: { type: 'boolean', default: false },
                help: { type: 'boolean', default: false },
            },
            allowPositionals: false,
        });
    }
    catch (err) {
        console.error(`Error: ${err.message}`);
        process.exit(1);
    }
    const { values } = args;
    if (values.help) {
        printHelp();
        process.exit(0);
    }
    if (values.version) {
        console.log(`ci-cost v${VERSION}`);
        process.exit(0);
    }
    const options = {
        dir: resolve(values.dir),
        token: values.token,
        repo: values.repo,
        fix: values.fix,
        format: values.format === 'markdown' ? 'markdown' : 'text',
    };
    if (options.format === 'text') {
        process.stdout.write(`\x1b[2mAnalyzing workflows in ${options.dir}...\x1b[0m\n`);
    }
    let workflows;
    try {
        workflows = await readWorkflows(options.dir);
    }
    catch (err) {
        console.error(`\x1b[31mError:\x1b[0m ${err.message}`);
        console.error('\x1b[2mRun ci-cost from your project root, or use --dir to specify the workflows directory.\x1b[0m');
        process.exit(1);
    }
    if (options.format === 'text') {
        process.stdout.write(`\x1b[2mFound ${workflows.length} workflow file${workflows.length !== 1 ? 's' : ''}\x1b[0m\n`);
    }
    // Optionally fetch live run data
    if (options.token && options.repo) {
        const [owner, repoName] = options.repo.split('/');
        if (owner && repoName) {
            if (options.format === 'text') {
                process.stdout.write('\x1b[2mFetching live run data from GitHub API...\x1b[0m\n');
            }
            try {
                const runStats = await fetchWorkflowRunStats(owner, repoName, options.token);
                if (runStats.length > 0 && options.format === 'text') {
                    process.stdout.write(`\x1b[2mFetched run data for ${runStats.length} workflow${runStats.length !== 1 ? 's' : ''}\x1b[0m\n`);
                }
            }
            catch (err) {
                process.stderr.write(`\x1b[33mWarning:\x1b[0m Could not fetch GitHub API data: ${err.message}\n`);
            }
        }
    }
    const result = analyzeWorkflows(workflows);
    // Render output
    if (options.format === 'markdown') {
        console.log(renderMarkdown(result));
    }
    else {
        console.log(renderText(result));
    }
    // Generate optimized files if --fix is passed
    if (options.fix) {
        const optimizedDir = join(options.dir, 'optimized');
        if (options.format === 'text') {
            process.stdout.write(`\x1b[2mGenerating optimized workflow files in ${optimizedDir}...\x1b[0m\n`);
        }
        try {
            const generated = await generateOptimizedWorkflows(result, optimizedDir);
            if (generated.length > 0) {
                if (options.format === 'text') {
                    console.log(`\x1b[32mGenerated ${generated.length} optimized workflow file${generated.length !== 1 ? 's' : ''}:\x1b[0m`);
                    for (const f of generated) {
                        console.log(`  \x1b[36m${f}\x1b[0m`);
                    }
                }
            }
            else {
                if (options.format === 'text') {
                    console.log('\x1b[2mNo workflows needed optimization.\x1b[0m');
                }
            }
        }
        catch (err) {
            console.error(`\x1b[31mError generating optimized files:\x1b[0m ${err.message}`);
        }
    }
    // Exit with non-zero code if HIGH severity issues found
    if (result.summary.highSeverityCount > 0) {
        process.exit(1);
    }
}
main().catch((err) => {
    console.error('\x1b[31mUnexpected error:\x1b[0m', err);
    process.exit(1);
});
//# sourceMappingURL=index.js.map