import type { DynamicToolUIPart } from "ai";
import { Check, ChevronDown, LoaderCircle, TriangleAlert } from "lucide-react";
import type { z } from "zod";
import type {
  cartOutput,
  menuOutput,
  orderOutput,
  previewOutput,
  problemOutput,
  scheduleOutput,
  schedulePreviewOutput,
  searchOutput,
} from "@/mcp/schemas";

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
  preview_schedule: ["Planning the order", "Planned the order"],
  approve_schedule: ["Starting the schedule", "Started the schedule"],
  list_schedules: ["Looking at your schedules", "Looked at your schedules"],
  change_schedule: ["Changing the schedule", "Changed the schedule"],
  cancel_order: ["Cancelling the order", "Cancelled the order"],
};

export type ToolOutputs = {
  search_restaurants: z.infer<typeof searchOutput>;
  get_menu: z.infer<typeof menuOutput>;
  view_cart: z.infer<typeof cartOutput>;
  preview_order: z.infer<typeof previewOutput>;
  place_order: z.infer<typeof orderOutput>;
  track_order: z.infer<typeof orderOutput>;
  cancel_order: z.infer<typeof orderOutput>;
  report_problem: z.infer<typeof problemOutput>;
  preview_schedule: z.infer<typeof schedulePreviewOutput>;
  approve_schedule: z.infer<typeof scheduleOutput>;
};

type ToolResult = {
  error?: { code: string; message: string };
  total_restaurants?: number;
  restaurant?: { name: string } | null;
  total?: number;
  status?: string;
  refund?: number;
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
  if (result.error) return result.error.message;
  if (result.total_restaurants !== undefined) {
    return `${result.total_restaurants} ${result.total_restaurants === 1 ? "match" : "matches"}`;
  }
  return [
    result.when,
    result.restaurant?.name,
    result.total !== undefined && `₹${result.total}`,
    result.refund !== undefined && `₹${result.refund} demo refund`,
    result.status?.toLowerCase().replaceAll("_", " "),
  ]
    .filter(Boolean)
    .join(", ");
}

/** What Genie did, one line per tool call. Each line opens to the raw data. */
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
      <pre className="my-2 max-h-60 overflow-auto rounded-xl bg-surface p-3 font-mono text-[13px] leading-normal">
        {JSON.stringify({ tool: part.toolName, input: part.input, result }, null, 2)}
      </pre>
    </details>
  );
}
