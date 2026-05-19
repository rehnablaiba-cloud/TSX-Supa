// src/components/TestExecution/constants.ts
import type React from "react";

/** Stable empty array to avoid re-renders when no image URLs exist */
export const EMPTY_URLS: string[] = [];

/** Max queued writes before an immediate flush is triggered */
export const FLUSH_BATCH_SIZE = 5;

/** Idle delay (ms) before the write queue is flushed automatically */
export const FLUSH_DELAY_MS = 10_000;

/** Desktop divider row style map keyed by level (1 = top, 3 = deepest) */
export const DIVIDER_LEVELS: Record<number, {
  dot:    string;
  text:   string;
  bgStyle: React.CSSProperties;
  border: string;
  indent: string;
  size:   string;
}> = {
  1: {
    dot:     "bg-c-brand",
    text:    "text-c-brand",
    bgStyle: { backgroundColor: "var(--color-brand-bg)" },
    border:  "border-l-[3px] border-c-brand",
    indent:  "px-4",
    size:    "text-xs font-bold tracking-widest uppercase",
  },
  2: {
    dot:     "bg-divider-2",
    text:    "text-divider-2",
    bgStyle: { backgroundColor: "color-mix(in srgb, var(--color-divider-2) 5%, transparent)" },
    border:  "border-l-2 border-divider-2",
    indent:  "px-8",
    size:    "text-xs font-semibold tracking-wider uppercase",
  },
  3: {
    dot:     "bg-divider-3",
    text:    "text-divider-3",
    bgStyle: { backgroundColor: "color-mix(in srgb, var(--color-divider-3) 5%, transparent)" },
    border:  "border-l-2 border-divider-3",
    indent:  "px-12",
    size:    "text-[11px] font-medium tracking-wide",
  },
};

/** Mobile divider card style map keyed by level */
export const MOBILE_DIVIDER_LEVELS: Record<number, {
  bgStyle:     React.CSSProperties;
  borderStyle: React.CSSProperties;
  textClass:  string;
  dotClass:   string;
  dotSize:    number;
  fontSize:   string;
  ml:         string;
  py:         string;
}> = {
  1: {
    bgStyle:     { backgroundColor: "color-mix(in srgb, var(--color-divider-1) 10%, transparent)" },
    borderStyle: { borderLeft: "3px solid var(--color-divider-1)" },
    textClass:   "text-divider-1",
    dotClass:    "bg-divider-1",
    dotSize:     7,
    fontSize:    "text-[14px] font-bold tracking-widest uppercase",
    ml:          "ml-0",
    py:          "py-2.5",
  },
  2: {
    bgStyle:     { backgroundColor: "color-mix(in srgb, var(--color-divider-2) 10%, transparent)" },
    borderStyle: { borderLeft: "2px solid var(--color-divider-2)" },
    textClass:   "text-divider-2",
    dotClass:    "bg-divider-2",
    dotSize:     5,
    fontSize:    "text-[12px] font-semibold tracking-wide uppercase",
    ml:          "ml-4",
    py:          "py-2",
  },
  3: {
    bgStyle:     { backgroundColor: "color-mix(in srgb, var(--color-divider-3) 10%, transparent)" },
    borderStyle: { borderLeft: "2px solid var(--color-divider-3)" },
    textClass:   "text-divider-3",
    dotClass:    "bg-divider-3",
    dotSize:     4,
    fontSize:    "text-[11px] font-medium tracking-wide",
    ml:          "ml-8",
    py:          "py-1.5",
  },
};
