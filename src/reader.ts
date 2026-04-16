import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import yaml from 'js-yaml';
import type { ParsedWorkflow, WorkflowJob, WorkflowStep } from './types.js';

function normalizeJob(raw: unknown): WorkflowJob {
  if (!raw || typeof raw !== 'object') return {};
  const j = raw as Record<string, unknown>;
  return {
    name: typeof j['name'] === 'string' ? j['name'] : undefined,
    needs: j['needs'] as string | string[] | undefined,
    runsOn: (j['runs-on'] as string | undefined),
    steps: Array.isArray(j['steps'])
      ? (j['steps'] as unknown[]).map(normalizeStep)
      : [],
    strategy: j['strategy'] as WorkflowJob['strategy'],
    concurrency: j['concurrency'] as WorkflowJob['concurrency'],
  };
}

function normalizeStep(raw: unknown): WorkflowStep {
  if (!raw || typeof raw !== 'object') return {};
  const s = raw as Record<string, unknown>;
  return {
    name: typeof s['name'] === 'string' ? s['name'] : undefined,
    uses: typeof s['uses'] === 'string' ? s['uses'] : undefined,
    run: typeof s['run'] === 'string' ? s['run'] : undefined,
    with: s['with'] as Record<string, unknown> | undefined,
    env: s['env'] as Record<string, string> | undefined,
  };
}

export async function readWorkflows(dir: string): Promise<ParsedWorkflow[]> {
  let files: string[];
  try {
    const entries = await readdir(dir);
    files = entries.filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
  } catch {
    throw new Error(`Cannot read directory: ${dir}`);
  }

  if (files.length === 0) {
    throw new Error(`No workflow files found in: ${dir}`);
  }

  const workflows: ParsedWorkflow[] = [];

  for (const file of files) {
    const filePath = join(dir, file);
    const raw = await readFile(filePath, 'utf-8');
    const parsed = yaml.load(raw) as Record<string, unknown>;

    if (!parsed || typeof parsed !== 'object') {
      console.warn(`Warning: Skipping ${file} — failed to parse YAML`);
      continue;
    }

    const rawJobs = parsed['jobs'] as Record<string, unknown> | undefined;
    const jobs: Record<string, WorkflowJob> = {};
    if (rawJobs) {
      for (const [jobId, jobData] of Object.entries(rawJobs)) {
        jobs[jobId] = normalizeJob(jobData);
      }
    }

    workflows.push({
      filePath,
      fileName: basename(file),
      name: typeof parsed['name'] === 'string' ? parsed['name'] : undefined,
      on: (parsed['on'] ?? {}) as ParsedWorkflow['on'],
      jobs,
      concurrency: parsed['concurrency'] as ParsedWorkflow['concurrency'],
      raw,
    });
  }

  return workflows;
}
