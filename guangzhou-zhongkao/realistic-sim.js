// Stress test only: same eligibility, order, counts and evidence as the main engine.
// A single point estimate is expanded by ±12 marks; the mapped score also
// varies by up to 0.8%. These are sensitivity assumptions, not measured noise.
import {simulateOutcomes} from './engine.js?v=20261025-flow-r2';

export function simulateOutcomesRealistic(profile, plan, dataset, {seed=20260722,iterations=10000}={}) {
  return simulateOutcomes(profile,plan,dataset,seed,iterations,true);
}
