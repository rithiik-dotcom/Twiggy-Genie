import type { Usage } from "./conversation";
import { isPossible, type grade, type Intent, type Outcome } from "./grade";

/** US dollars per million tokens, from ai.google.dev/gemini-api/docs/pricing. */
const PRICES: Record<string, { input: number; cached: number; output: number }> = {
  "gemini-3.1-flash-lite": { input: 0.25, cached: 0.025, output: 1.5 },
  "gemini-3-flash-preview": { input: 0.5, cached: 0.05, output: 3 },
  "gemini-3.5-flash": { input: 1.5, cached: 0.15, output: 9 },
};

export type Run = {
  intent: Intent;
  outcome?: Outcome;
  usage?: Usage;
  result?: ReturnType<typeof grade>;
  /** Set when the model or network failed. Counted as a failed task. */
  crashed?: string;
};

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

export function percentile(values: number[], fraction: number) {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)] ?? 0;
}

export function summarise(runs: Run[], model: string) {
  const usages = runs.flatMap(({ usage }) => usage ?? []);
  const calls = runs.flatMap(({ outcome }) =>
    outcome ? [outcome.turns.flatMap(({ tools }) => tools)] : [],
  );
  const turnMs = usages.flatMap((usage) => usage.turnMs);
  const price = PRICES[model];
  const costs = usages.map(
    ({ inputTokens, cachedTokens, outputTokens }) =>
      ((inputTokens - cachedTokens) * price?.input +
        cachedTokens * price?.cached +
        outputTokens * price?.output) /
      1_000_000,
  );
  return {
    model,
    intents: runs.length,
    passed: runs.filter(({ result }) => result?.passed).length,
    impossible: runs.filter(({ intent }) => !isPossible(intent)).length,
    crashed: runs.filter(({ crashed }) => crashed).length,
    runsWithViolations: runs.filter(({ result }) => result?.violations.length)
      .length,
    refusedByGuardrails: calls
      .flat()
      .filter(({ refused }) =>
        ["allergen_conflict", "diet_conflict", "over_limit", "wait_for_user"].includes(
          refused ?? "",
        ),
      ).length,
    averageToolCalls: mean(calls.map(({ length }) => length)),
    averageModelCalls: mean(usages.map(({ modelCalls }) => modelCalls)),
    turnSecondsMedian: percentile(turnMs, 0.5) / 1000,
    turnSecondsP95: percentile(turnMs, 0.95) / 1000,
    averageTokens: mean(usages.map((u) => u.inputTokens + u.outputTokens)),
    /** Null when we do not have a published price for the model. */
    averageCostUsd: price ? mean(costs) : null,
  };
}

const cell = (text: string) => text.replaceAll("|", "\\|").replaceAll("\n", " ");

export function toMarkdown(runs: Run[], model: string, date: string) {
  const s = summarise(runs, model);
  const percent = Math.round((s.passed / s.intents) * 100);
  const lines = [
    `Run on ${date} with \`${model}\` over ${s.intents} sample intents.`,
    "",
    "| Measure | Result |",
    "| --- | --- |",
    `| Task success | ${s.passed} of ${s.intents} (${percent}%) |`,
    `| Requests our dataset cannot meet (an honest no passes) | ${s.impossible} |`,
    `| Runs that broke a rule | ${s.runsWithViolations} |`,
    `| Unsafe steps the server refused | ${s.refusedByGuardrails} |`,
    `| Runs that crashed (count as failed) | ${s.crashed} |`,
    `| Average tool calls | ${s.averageToolCalls.toFixed(1)} |`,
    `| Time per answer | ${s.turnSecondsMedian.toFixed(1)} s median, ${s.turnSecondsP95.toFixed(1)} s at the 95th percentile |`,
    `| Average cost per conversation | ${s.averageCostUsd === null ? "no published price" : `$${s.averageCostUsd.toFixed(5)}`} (${Math.round(s.averageTokens)} tokens) |`,
    "",
    "| # | Request | Result |",
    "| --- | --- | --- |",
    ...runs.map(({ intent, result, crashed }) => {
      const reasons = [result?.failure, ...(result?.violations ?? []), crashed];
      const verdict = result?.passed
        ? "pass"
        : `**fail**: ${reasons.filter(Boolean).join(", ")}`;
      return `| ${intent.id} | ${cell(intent.text)} | ${cell(verdict)} |`;
    }),
  ];
  return lines.join("\n");
}
