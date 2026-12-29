#!/usr/bin/env npx tsx
/**
 * Minimal Jev-fit audit against root JEV_RULES.md (v1.1).
 * Also soft-checks plans/jev-candidates.json when present.
 */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());
const rulesPath = join(root, "JEV_RULES.md");

if (!existsSync(rulesPath)) {
  console.error("FAIL: missing JEV_RULES.md");
  process.exit(1);
}

const text = readFileSync(rulesPath, "utf8");
const required = [
  "架构落位边界",
  "前置拦截",
  "SKIP_JEV",
  "编码 7 条硬规",
  "runJevDecision",
  "gate:ui",
  "gate:eng",
  "filter:context",
  "filtered-context.md",
  "Phase 1",
];
const missing = required.filter((k) => !text.includes(k));
if (missing.length) {
  console.error(`FAIL: JEV_RULES.md missing sections/keywords: ${missing.join(", ")}`);
  process.exit(1);
}

const candidatesPath = join(root, "plans", "jev-candidates.json");
if (existsSync(candidatesPath)) {
  try {
    const raw = JSON.parse(readFileSync(candidatesPath, "utf8"));
    const nodes = Array.isArray(raw) ? raw : Array.isArray(raw?.nodes) ? raw.nodes : null;
    if (!nodes) {
      console.error("FAIL: plans/jev-candidates.json must be an array or { nodes: [] }");
      process.exit(1);
    }
    const tooLong = nodes.filter((n: unknown) => JSON.stringify(n).length > 400);
    // ~100 Chinese chars ≈ soft check via JSON length; warn only
    if (tooLong.length) {
      console.log(`WARN: ${tooLong.length} candidate card(s) look oversized; keep each node ≤100 chars`);
    }
    const hit = nodes.some((n: any) => {
      const key = String(n?.id ?? n?.key ?? n?.jev_key ?? "");
      const score = Number(n?.Score ?? n?.score ?? 0);
      return (key.includes("jev_") || String(n?.tag ?? "").includes("jev_")) && score >= 4;
    });
    if (nodes.length > 0 && !hit) {
      console.log("SKIP_JEV");
      console.log("- No candidate hits jev_* with Score >= 4; do not introduce Jev SDK");
    } else if (hit) {
      console.log("JEV FIT: candidates include jev_* Score>=4 — promote only those into plans/spec.md after human confirm");
    }
  } catch (e) {
    console.error(`FAIL: cannot parse plans/jev-candidates.json: ${(e as Error).message}`);
    process.exit(1);
  }
} else {
  console.log("- No plans/jev-candidates.json yet (ok for non-greenfield tasks)");
}

console.log("JEV FIT AUDIT PASSED");
console.log("- JEV_RULES.md present with v1.1 architecture / intercept / 7 hard rules / gates");
console.log("- Reminder: judgments via Choice/Score/Noul; decisions in code; no dangerouslyAllowBrowser");
