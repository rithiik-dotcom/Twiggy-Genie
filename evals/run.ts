import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { getDb } from "../src/db/client";
import { seed } from "../src/db/seed";
import { modelId } from "../src/genie/agent";
import { runIntent } from "./conversation";
import { grade, intents } from "./grade";
import { summarise, toMarkdown, type Run } from "./report";

if (existsSync(".env")) process.loadEnvFile(".env");

const START = "<!-- evals:start -->";
const END = "<!-- evals:end -->";

const { values } = parseArgs({
  options: {
    ids: { type: "string" },
    /** Seconds between intents. Raise it when the free tier says "slow down". */
    pause: { type: "string", default: "15" },
  },
});

const wait = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Puts the numbers into the README, so they are never copied by hand. */
function updateReadme(report: string) {
  const readme = readFileSync("README.md", "utf8");
  const start = readme.indexOf(START);
  const end = readme.indexOf(END);
  if (start === -1 || end === -1) throw new Error("README has no evals section");
  writeFileSync(
    "README.md",
    `${readme.slice(0, start + START.length)}\n\n${report}\n\n${readme.slice(end)}`,
  );
}

async function main() {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    throw new Error("Set GOOGLE_GENERATIVE_AI_API_KEY in .env first");
  }
  const ids = values.ids?.split(",").map(Number);
  const chosen = intents.filter(({ id }) => !ids || ids.includes(id));
  await seed(getDb());

  const runs: Run[] = [];
  for (const intent of chosen) {
    if (runs.length > 0) await wait(Number(values.pause));
    try {
      const { outcome, usage } = await runIntent(intent);
      runs.push({ intent, outcome, usage, result: grade(intent, outcome) });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      runs.push({ intent, crashed: message.slice(0, 200) });
    }
    const { result, crashed } = runs[runs.length - 1];
    const detail = crashed ?? [result?.failure, ...(result?.violations ?? [])].filter(Boolean).join(", ");
    console.log(`${result?.passed ? "pass" : "FAIL"} #${intent.id} ${intent.text}${detail && ` (${detail})`}`);
  }

  const model = modelId();
  const date = new Date().toISOString().slice(0, 10);
  mkdirSync("evals/results", { recursive: true });
  const file = `evals/results/${new Date().toISOString().replaceAll(":", "-")}.json`;
  writeFileSync(file, JSON.stringify({ summary: summarise(runs, model), runs }, null, 2));
  console.log(summarise(runs, model), `\nFull conversations: ${file}`);

  // A partial run is for debugging and must not replace the real numbers.
  if (ids) console.log("Partial run, so the README was not changed");
  else updateReadme(toMarkdown(runs, model, date));
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
