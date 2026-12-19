export function phi(z: number): number;
export function twoSided(z: number): number;
export function passAtK(probs: number[], k: number): number;
export function passHatK(probs: number[], k: number): number;
export function exactPairP(b: number, c: number): number;

export interface CompareResult {
  delta: number;
  zU: number;
  pU: number;
  zP: number;
  pP: number;
  exact: boolean;
  b: number;
  c: number;
  both: number;
  neither: number;
  nU: number;
  nP: number;
  psi: number;
}

export function compare(
  n: number,
  pa: number,
  pb: number,
  d: number,
): CompareResult;

export interface PairedOutcome {
  aPassed: boolean;
  bPassed: boolean;
}

export interface PairedOutcomesComparison extends CompareResult {
  n: number;
  pa: number;
  pb: number;
}

export function comparePairedOutcomes(
  pairs: PairedOutcome[],
): PairedOutcomesComparison | null;
