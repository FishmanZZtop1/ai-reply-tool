#!/usr/bin/env npx tsx
/**
 * Minimal UI/Eng preflight gate (v1.1).
 * Prefers plans/ui-preflight.md or plans/eng-preflight.md for the stage,
 * but still accepts any plans/*-preflight.md (backward compatible).
 * Success: prints GATE PASSED and writes .gate-passed.<stage>.json
 * Failure: non-zero exit (fail closed).
 */
import { existsSync, readdirSync, writeFileSync, statSync, readFileSync } from "node:fs";
import { join, resolve, basename } from "node:path";

function parseStage(): "ui" | "eng" {
  const joined = process.argv.join(" ");
  const m = joined.match(/--stage(?:=|\s+)(ui|eng)/);
  if (!m) {
    console.error("FAIL: missing --stage=ui|eng");
    process.exit(1);
  }
  return m[1] as "ui" | "eng";
}

function findPreflightPlans(root: string): string[] {
  const plansDir = join(root, "plans");
  if (!existsSync(plansDir) || !statSync(plansDir).isDirectory()) return [];
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      const st = statSync(p);
      if (st.isDirectory()) walk(p);
      else if (name.endsWith("-preflight.md")) out.push(p);
    }
  };
  walk(plansDir);
  return out;
}

const root = resolve(process.cwd());
const stage = parseStage();
const preferred = join(root, "plans", `${stage}-preflight.md`);
const plans = findPreflightPlans(root);

if (plans.length === 0) {
  console.error(
    `FAIL: no plans/*-preflight.md found under ${join(root, "plans")}. Phase 1 must produce plans/${stage}-preflight.md (or another *-preflight.md) before coding.`,
  );
  process.exit(1);
}

const stagePlans = plans.filter((p) => basename(p) === `${stage}-preflight.md` || basename(p).includes(`-${stage}-`));
const selected = existsSync(preferred) ? [preferred] : stagePlans.length ? stagePlans : plans;

const jevRules = join(root, "JEV_RULES.md");
if (!existsSync(jevRules)) {
  console.error("FAIL: missing root JEV_RULES.md");
  process.exit(1);
}

// Soft content check: prefer 500–800 chars of substance and a -> mapping marker
for (const p of selected) {
  const body = readFileSync(p, "utf8");
  const substantive = body.replace(/\s+/g, "").length;
  if (substantive < 200) {
    console.error(`FAIL: ${p.replace(root + "/", "")} too short for a structured preflight (need ~500–800 字 with -> mappings)`);
    process.exit(1);
  }
  if (!body.includes("->") && !body.includes("→")) {
    console.error(`FAIL: ${p.replace(root + "/", "")} missing concrete -> / → state or contract mappings`);
    process.exit(1);
  }
}

const artifact = join(root, `.gate-passed.${stage}.json`);
const payload = {
  stage,
  status: "GATE PASSED",
  checkedAt: new Date().toISOString(),
  root,
  preferredPlan: existsSync(preferred) ? `plans/${stage}-preflight.md` : null,
  preflightPlans: selected.map((p) => p.replace(root + "/", "")),
  jevRules: "JEV_RULES.md",
};
writeFileSync(artifact, JSON.stringify(payload, null, 2) + "\n", "utf8");
console.log("GATE PASSED");
console.log(`wrote ${artifact}`);
