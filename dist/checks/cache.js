const PACKAGE_MANAGERS = [
    {
        name: 'npm',
        patterns: [/npm (ci|install|i\b)/, /npm run/],
        cacheKey: 'node-modules',
        cachePath: 'node_modules',
        lockFile: 'package-lock.json',
        setupAction: 'actions/setup-node',
        cacheYaml: `      - name: Cache node_modules
        uses: actions/cache@v4
        with:
          path: node_modules
          key: \${{ runner.os }}-node-\${{ hashFiles('**/package-lock.json') }}
          restore-keys: |
            \${{ runner.os }}-node-`,
        savingsMin: 4,
    },
    {
        name: 'yarn',
        patterns: [/yarn (install|add)/, /yarn run/],
        cacheKey: 'yarn-cache',
        cachePath: '$(yarn config get cacheFolder)',
        lockFile: 'yarn.lock',
        setupAction: 'actions/setup-node',
        cacheYaml: `      - name: Get yarn cache directory
        id: yarn-cache-dir
        run: echo "dir=$(yarn config get cacheFolder)" >> $GITHUB_OUTPUT
      - name: Cache yarn dependencies
        uses: actions/cache@v4
        with:
          path: \${{ steps.yarn-cache-dir.outputs.dir }}
          key: \${{ runner.os }}-yarn-\${{ hashFiles('**/yarn.lock') }}
          restore-keys: |
            \${{ runner.os }}-yarn-`,
        savingsMin: 4,
    },
    {
        name: 'pnpm',
        patterns: [/pnpm (install|add|i\b)/],
        cacheKey: 'pnpm-cache',
        cachePath: '~/.local/share/pnpm/store',
        lockFile: 'pnpm-lock.yaml',
        setupAction: 'pnpm/action-setup',
        cacheYaml: `      - name: Cache pnpm store
        uses: actions/cache@v4
        with:
          path: ~/.local/share/pnpm/store
          key: \${{ runner.os }}-pnpm-\${{ hashFiles('**/pnpm-lock.yaml') }}
          restore-keys: |
            \${{ runner.os }}-pnpm-`,
        savingsMin: 4,
    },
    {
        name: 'pip',
        patterns: [/pip3? install/, /python -m pip/],
        cacheKey: 'pip-cache',
        cachePath: '~/.cache/pip',
        lockFile: 'requirements.txt',
        setupAction: 'actions/setup-python',
        cacheYaml: `      - name: Cache pip packages
        uses: actions/cache@v4
        with:
          path: ~/.cache/pip
          key: \${{ runner.os }}-pip-\${{ hashFiles('**/requirements*.txt') }}
          restore-keys: |
            \${{ runner.os }}-pip-`,
        savingsMin: 3,
    },
    {
        name: 'cargo',
        patterns: [/cargo (build|test|install|check)/],
        cacheKey: 'cargo-cache',
        cachePath: '~/.cargo/registry',
        lockFile: 'Cargo.lock',
        setupAction: 'actions-rs/toolchain',
        cacheYaml: `      - name: Cache cargo registry
        uses: actions/cache@v4
        with:
          path: |
            ~/.cargo/registry
            ~/.cargo/git
            target
          key: \${{ runner.os }}-cargo-\${{ hashFiles('**/Cargo.lock') }}
          restore-keys: |
            \${{ runner.os }}-cargo-`,
        savingsMin: 8,
    },
    {
        name: 'gradle',
        patterns: [/gradle(w)? (build|test|assemble)/, /\.\/gradlew/],
        cacheKey: 'gradle-cache',
        cachePath: '~/.gradle/caches',
        lockFile: 'build.gradle',
        setupAction: 'actions/setup-java',
        cacheYaml: `      - name: Cache Gradle packages
        uses: actions/cache@v4
        with:
          path: |
            ~/.gradle/caches
            ~/.gradle/wrapper
          key: \${{ runner.os }}-gradle-\${{ hashFiles('**/*.gradle*', '**/gradle-wrapper.properties') }}
          restore-keys: |
            \${{ runner.os }}-gradle-`,
        savingsMin: 5,
    },
    {
        name: 'maven',
        patterns: [/mvn(w)? (install|package|compile|test)/, /\.\/mvnw/],
        cacheKey: 'maven-cache',
        cachePath: '~/.m2',
        lockFile: 'pom.xml',
        setupAction: 'actions/setup-java',
        cacheYaml: `      - name: Cache Maven packages
        uses: actions/cache@v4
        with:
          path: ~/.m2
          key: \${{ runner.os }}-m2-\${{ hashFiles('**/pom.xml') }}
          restore-keys: |
            \${{ runner.os }}-m2-`,
        savingsMin: 5,
    },
];
function hasCacheStep(steps) {
    return steps.some((s) => s.uses?.startsWith('actions/cache') ||
        s.uses?.startsWith('actions/setup-node') && s.with?.['cache'] !== undefined ||
        s.uses?.startsWith('actions/setup-python') && s.with?.['cache'] !== undefined ||
        s.uses?.startsWith('actions/setup-java') && s.with?.['cache'] !== undefined);
}
function detectSetupActionWithCache(steps, pm) {
    return steps.some((s) => s.uses?.startsWith(pm.setupAction) &&
        s.with?.['cache'] !== undefined);
}
export function checkMissingCache(workflow) {
    const recommendations = [];
    for (const [jobId, job] of Object.entries(workflow.jobs)) {
        const steps = job.steps ?? [];
        if (hasCacheStep(steps))
            continue;
        for (const pm of PACKAGE_MANAGERS) {
            if (detectSetupActionWithCache(steps, pm))
                continue;
            const hasInstallStep = steps.some((s) => s.run && pm.patterns.some((p) => p.test(s.run)));
            if (!hasInstallStep)
                continue;
            recommendations.push({
                id: `missing-cache-${pm.name}-${workflow.fileName}-${jobId}`,
                title: `Add ${pm.name} dependency cache to "${jobId}" job`,
                severity: 'HIGH',
                estimatedSavings: `~${pm.savingsMin} min per run`,
                explanation: `Job "${jobId}" installs ${pm.name} dependencies without caching. Add \`actions/cache\` before the install step to restore the ${pm.name} cache across runs. This is one of the highest-impact optimizations for most CI workflows.`,
                yamlFix: `# Add before your ${pm.name} install step in job "${jobId}":\n${pm.cacheYaml}`,
                affectedFile: workflow.fileName,
                affectedJob: jobId,
            });
            break; // only one recommendation per job
        }
    }
    return recommendations;
}
//# sourceMappingURL=cache.js.map