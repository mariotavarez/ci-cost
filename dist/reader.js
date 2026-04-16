import { readdir, readFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import yaml from 'js-yaml';
function normalizeJob(raw) {
    if (!raw || typeof raw !== 'object')
        return {};
    const j = raw;
    return {
        name: typeof j['name'] === 'string' ? j['name'] : undefined,
        needs: j['needs'],
        runsOn: j['runs-on'],
        steps: Array.isArray(j['steps'])
            ? j['steps'].map(normalizeStep)
            : [],
        strategy: j['strategy'],
        concurrency: j['concurrency'],
    };
}
function normalizeStep(raw) {
    if (!raw || typeof raw !== 'object')
        return {};
    const s = raw;
    return {
        name: typeof s['name'] === 'string' ? s['name'] : undefined,
        uses: typeof s['uses'] === 'string' ? s['uses'] : undefined,
        run: typeof s['run'] === 'string' ? s['run'] : undefined,
        with: s['with'],
        env: s['env'],
    };
}
export async function readWorkflows(dir) {
    let files;
    try {
        const entries = await readdir(dir);
        files = entries.filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
    }
    catch {
        throw new Error(`Cannot read directory: ${dir}`);
    }
    if (files.length === 0) {
        throw new Error(`No workflow files found in: ${dir}`);
    }
    const workflows = [];
    for (const file of files) {
        const filePath = join(dir, file);
        const raw = await readFile(filePath, 'utf-8');
        const parsed = yaml.load(raw);
        if (!parsed || typeof parsed !== 'object') {
            console.warn(`Warning: Skipping ${file} — failed to parse YAML`);
            continue;
        }
        const rawJobs = parsed['jobs'];
        const jobs = {};
        if (rawJobs) {
            for (const [jobId, jobData] of Object.entries(rawJobs)) {
                jobs[jobId] = normalizeJob(jobData);
            }
        }
        workflows.push({
            filePath,
            fileName: basename(file),
            name: typeof parsed['name'] === 'string' ? parsed['name'] : undefined,
            on: (parsed['on'] ?? {}),
            jobs,
            concurrency: parsed['concurrency'],
            raw,
        });
    }
    return workflows;
}
//# sourceMappingURL=reader.js.map