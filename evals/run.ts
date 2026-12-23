import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { getDb } from "../src/db/client";
import { seed } from "../src/db/seed";
import { PROVIDERS, type Provider } from "../src/genie/models";
import { runIntent } from "./conversation";
import { grade, hindiIntents, intents } from "./grade";
import { pacedModel } from "./paced-model";
import { summarise, toMarkdown, type Run } from "./report";

if (existsSync(".env")) process.loadEnvFile(".env");


const { values } = parseArgs({
  options: {
    ids: { type: "string" },
    /** Runs our own Hindi and Hinglish requests instead of the 40 samples. */
    hindi: { type: "boolean", default: false },
    /** Tests one model alone, so a backup cannot hide its failures. */
    provider: { type: "string", default: "gemini" },
    /** Model calls per minute. Google's free tier allows 15. */
    rpm: { type: "string", default: "13" },
  },
});

/** Puts the numbers into the README, so they are never copied by hand. */
function updateReadme(report: string) {
  const readme = readFileSync("README.md", "utf8");
  const name = values.hindi ? "hindi-evals" : "evals";
  const marker = `<!-- ${name}:start -->`;
  const start = readme.indexOf(marker);
  const end = readme.indexOf(`<!-- ${name}:end -->`);
  if (start === -1 || end === -1) throw new Error("README has no evals section");
  writeFileSync(
    "README.md",
    `${readme.slice(0, start + marker.length)}\n\n${report}\n\n${readme.slice(end)}`,
  );
}

async function main() {
  if (!Object.hasOwn(PROVIDERS, values.provider)) {
    throw new Error(`Use one of: ${Object.keys(PROVIDERS).join(", ")}`);
  }
  const tested = PROVIDERS[values.provider as Provider]();
  if (!tested) throw new Error(`Set the API key for ${values.provider} in .env first`);
  const ids = values.ids?.split(",").map(Number);
  const all = values.hindi ? hindiIntents : intents;
  const chosen = all.filter(({ id }) => !ids || ids.includes(id));
  await seed(getDb());

  const { model, waitedMs } = pacedModel(tested, Number(values.rpm));
  const runs: Run[] = [];
  mkdirSync("evals/results", { recursive: true });
  const file = `evals/results/${new Date().toISOString().replaceAll(":", "-")}.json`;
  for (const intent of chosen) {
    try {
      const { outcome, usage } = await runIntent(intent, model, waitedMs);
      runs.push({ intent, outcome, usage, result: grade(intent, outcome) });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      // The rest would fail for the same reason, and that says nothing about
      // Genie. Stop, and leave the README as it was.
      if (/per day/i.test(message)) throw error;
      runs.push({ intent, crashed: message.slice(0, 200) });
    }
    // Saved after every intent, so a stopped run is not lost.
    writeFileSync(
      file,
      JSON.stringify({ summary: summarise(runs, tested.modelId), runs }, null, 2),
    );
    const { result, crashed } = runs[runs.length - 1];
    const detail = crashed ?? [result?.failure, ...(result?.violations ?? [])].filter(Boolean).join(", ");
    console.log(`${result?.passed ? "pass" : "FAIL"} #${intent.id} ${intent.text}${detail && ` (${detail})`}`);
  }

  const date = new Date().toISOString().slice(0, 10);
  console.log(summarise(runs, tested.modelId), `\nFull conversations: ${file}`);

  // Only a full run of the main model may replace the real numbers.
  if (ids || values.provider !== "gemini") console.log("The README was not changed");
  else updateReadme(toMarkdown(runs, tested.modelId, date));
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
