import type { DynamicToolUIPart } from "ai";
import { Check, ChevronDown, LoaderCircle, TriangleAlert } from "lucide-react";
import { errorText, stepFacts, type ToolOutputs } from "./step-facts";

const LABELS: Record<string, [running: string, done: string]> = {
  search_restaurants: ["Searching restaurants", "Searched restaurants"],
  get_menu: ["Reading the menu", "Read the menu"],
  add_to_cart: ["Adding to cart", "Added to cart"],
  update_cart: ["Updating the cart", "Updated the cart"],
  view_cart: ["Checking the cart", "Checked the cart"],
  preview_order: ["Preparing the preview", "Prepared the preview"],
  place_order: ["Placing the order", "Placed the order"],
  track_order: ["Checking the order", "Checked the order"],
  order_history: ["Looking at past orders", "Looked at past orders"],
  report_problem: ["Checking what went wrong", "Reported the problem"],
  view_wallet: ["Looking at your wallet", "Looked at your wallet"],
  preview_schedule: ["Planning the order", "Planned the order"],
  approve_schedule: ["Starting the schedule", "Started the schedule"],
  list_schedules: ["Looking at your schedules", "Looked at your schedules"],
  change_schedule: ["Changing the schedule", "Changed the schedule"],
  cancel_order: ["Cancelling the order", "Cancelled the order"],
};

type ToolResult = {
  error?: { code: string; message: string };
  total_restaurants?: number;
  restaurant?: { name: string } | null;
  total?: number;
  status?: string;
  refund?: number;
  balance?: number;
  payment?: { to_pay: number };
  when?: string;
};

export const isTool = (part: { type: string }): part is DynamicToolUIPart =>
  part.type === "dynamic-tool";

/** The JSON our MCP tools return, or null while the call is still running. */
export function toolResult(part: DynamicToolUIPart): ToolResult | null {
  if (part.state === "output-error") {
    return { error: { code: "failed", message: part.errorText } };
  }
  if (part.state !== "output-available") return null;
  const text = (part.output as { content?: { text?: string }[] }).content?.[0]
    ?.text;
  try {
    return JSON.parse(text ?? "{}");
  } catch {
    return { error: { code: "failed", message: text ?? "" } };
  }
}

/** The result of one named tool, or null if it failed or was another tool. */
export function outputOf<Name extends keyof ToolOutputs>(
  part: DynamicToolUIPart | undefined,
  ...names: Name[]
): ToolOutputs[Name] | null {
  if (!part || !names.includes(part.toolName as Name)) return null;
  const result = toolResult(part);
  return result && !result.error ? (result as ToolOutputs[Name]) : null;
}

function summary(result: ToolResult) {
  if (result.error) return errorText(result.error);
  if (result.total_restaurants !== undefined) {
    return `${result.total_restaurants} ${result.total_restaurants === 1 ? "match" : "matches"}`;
  }
  return [
    result.when,
    result.restaurant?.name,
    result.total !== undefined && `₹${result.payment?.to_pay ?? result.total}`,
    result.balance !== undefined && `₹${result.balance}`,
    result.refund !== undefined && `₹${result.refund} demo refund`,
    result.status?.toLowerCase().replaceAll("_", " "),
  ]
    .filter(Boolean)
    .join(", ");
}

/** What Genie did, one line per tool call. Each line opens to the details in plain words. */
export function ToolTrace({ part }: { part: DynamicToolUIPart }) {
  const result = toolResult(part);
  const [running, done] = LABELS[part.toolName] ?? [part.toolName, part.toolName];
  const label = !result ? running : result.error ? `${running}: stopped` : done;
  const Icon = !result ? LoaderCircle : result.error ? TriangleAlert : Check;
  return (
    <details className="group text-base text-muted">
      <summary className="flex min-h-8 list-none items-center gap-2 rounded-lg hover:text-ink [&::-webkit-details-marker]:hidden">
        <Icon
          aria-hidden="true"
          className={`size-4 shrink-0 ${!result ? "animate-spin" : result.error ? "text-honey" : "text-leaf"}`}
        />
        <span className="min-w-0 truncate pt-0.5 group-open:whitespace-normal">
          <span className="font-medium">{label}</span>
          {result && summary(result) && <span>: {summary(result)}</span>}
        </span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <dl className="my-2 grid max-h-72 gap-x-5 gap-y-2 overflow-y-auto rounded-xl bg-surface px-4 py-3 sm:grid-cols-[auto_1fr]">
        {stepFacts(part.toolName, part.input, result).map(([name, ...lines], i) => (
          <div key={i} className="sm:contents">
            <dt className="font-medium text-ink">{name}</dt>
            <dd className="min-w-0">
              {lines.map((line, j) => (
                <p key={j} className="wrap-break-word">{line}</p>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
