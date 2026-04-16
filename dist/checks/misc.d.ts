import type { ParsedWorkflow, Recommendation } from '../types.js';
export declare function checkFailFast(workflow: ParsedWorkflow): Recommendation[];
export declare function checkShallowClone(workflow: ParsedWorkflow): Recommendation[];
export declare function checkRedundantCheckouts(workflow: ParsedWorkflow): Recommendation[];
export declare function checkNpmInstallWithoutCi(workflow: ParsedWorkflow): Recommendation[];
//# sourceMappingURL=misc.d.ts.map