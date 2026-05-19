// src/components/TestExecution/utils.ts
import type { ExecutionStep } from "./types";

/**
 * Assigns sequential display serial numbers to non-divider steps.
 * Divider rows receive the serial number of the *next* non-divider step
 * so that the virtualizer estimateSize helper can reference them consistently.
 */
export function computeDisplaySerials(steps: { is_divider: boolean }[]): number[] {
  const result = new Array<number>(steps.length).fill(0);
  let counter  = 0;

  for (let i = 0; i < steps.length; i++) {
    if (!steps[i].is_divider) result[i] = ++counter;
  }

  // Back-fill dividers with the next step's serial
  let nextSn = counter + 1;
  for (let i = steps.length - 1; i >= 0; i--) {
    if (!steps[i].is_divider) nextSn = result[i];
    else result[i] = nextSn;
  }

  return result;
}

/**
 * Reads the divider level (1–3) encoded in the step's expected_result field.
 * Falls back to 1 for non-divider rows or when the value is out of range.
 */
export const getDividerLevel = (step: ExecutionStep): number =>
  !step.is_divider
    ? 1
    : Math.min(Math.max(parseInt(step.expected_result, 10) || 1, 1), 3);

/**
 * Strips leading non-alphanumeric Unicode characters from a divider label
 * (e.g. "──── Section 1" → "Section 1").
 */
export const cleanDividerLabel = (action: string): string =>
  action.replace(/^[^\p{L}\p{N}]+/u, "");
