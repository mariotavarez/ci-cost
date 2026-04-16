import { mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import yaml from 'js-yaml';
import type { ParsedWorkflow, Recommendation, AnalysisResult } from './types.js';

function injectCacheStep(
  content: string,
  pmName: string,
  cacheYaml: string
): string {
  // Find the install step and inject cache before it
  const patterns: Record<string, RegExp> = {
    npm: /^(\s+)-\s*(name:.*\n\s+run:.*npm\s+(ci|install))/m,
    yarn: /^(\s+)-\s*(name:.*\n\s+run:.*yarn\s+install)/m,
    pnpm: /^(\s+)-\s*(name:.*\n\s+run:.*pnpm\s+install)/m,
    pip: /^(\s+)-\s*(name:.*\n\s+run:.*pip.*install)/m,
    cargo: /^(\s+)-\s*(name:.*\n\s+run:.*cargo\s+(build|test))/m,
  };

  const pattern = patterns[pmName];
  if (!pattern) return content;

  return content.replace(pattern, `${cacheYaml}\n$1- $2`);
}

function addConcurrencyGroup(content: string, workflowName: string): string {
  // Add after the 'on:' block
  const concurrencyBlock = `
concurrency:
  group: \${{ github.workflow }}-\${{ github.ref }}
  cancel-in-progress: true
`;

  // Find position after 'on:' block (look for next top-level key)
  const onMatch = content.match(/^on:\n([\s\S]*?)(?=^\w)/m);
  if (onMatch && onMatch.index !== undefined) {
    const insertPos = onMatch.index + onMatch[0].length;
    return content.slice(0, insertPos) + concurrencyBlock + content.slice(insertPos);
  }

  return content;
}

function addShallowClone(content: string): string {
  return content.replace(
    /(uses:\s*actions\/checkout@v\d+)(\s*\n)(?!\s+with:)/g,
    `$1$2        with:\n          fetch-depth: 1\n`
  );
}

function enableFailFast(content: string): string {
  return content.replace(/(\s+fail-fast:\s*false)/g, '$1  # TODO: consider removing this');
}

export async function generateOptimizedWorkflows(
  result: AnalysisResult,
  outputDir: string
): Promise<string[]> {
  await mkdir(outputDir, { recursive: true });

  const generatedFiles: string[] = [];
  const recsByFile = new Map<string, Recommendation[]>();

  for (const rec of result.recommendations) {
    const existing = recsByFile.get(rec.affectedFile) ?? [];
    existing.push(rec);
    recsByFile.set(rec.affectedFile, existing);
  }

  for (const workflow of result.workflows) {
    const fileRecs = recsByFile.get(workflow.fileName);
    if (!fileRecs || fileRecs.length === 0) continue;

    let optimizedContent = workflow.raw;

    for (const rec of fileRecs) {
      if (rec.id.startsWith('missing-cache-npm-')) {
        optimizedContent = injectCacheStep(
          optimizedContent,
          'npm',
          `      - name: Cache node_modules
        uses: actions/cache@v4
        with:
          path: node_modules
          key: \${{ runner.os }}-node-\${{ hashFiles('**/package-lock.json') }}
          restore-keys: |
            \${{ runner.os }}-node-`
        );
      } else if (rec.id.startsWith('missing-cache-yarn-')) {
        optimizedContent = injectCacheStep(optimizedContent, 'yarn', rec.yamlFix.split('\n').slice(1).join('\n'));
      } else if (rec.id.startsWith('missing-concurrency-')) {
        optimizedContent = addConcurrencyGroup(optimizedContent, workflow.name ?? '');
      } else if (rec.id.startsWith('shallow-clone-')) {
        optimizedContent = addShallowClone(optimizedContent);
      } else if (rec.id.startsWith('fail-fast-disabled-')) {
        optimizedContent = enableFailFast(optimizedContent);
      }
    }

    // Add optimization header comment
    const header = `# Optimized by ci-cost (https://github.com/mariotavarez/ci-cost)
# Applied ${fileRecs.length} optimization${fileRecs.length !== 1 ? 's' : ''}:
${fileRecs.map((r) => `# - [${r.severity}] ${r.title}`).join('\n')}
# Estimated savings: ~${fileRecs.reduce((acc, r) => {
  const m = r.estimatedSavings.match(/~(\d+)\s*min/);
  return acc + (m?.[1] ? parseInt(m[1], 10) : 0);
}, 0)} min/run
#
`;

    const outputPath = join(outputDir, workflow.fileName);
    await writeFile(outputPath, header + optimizedContent, 'utf-8');
    generatedFiles.push(outputPath);
  }

  return generatedFiles;
}
