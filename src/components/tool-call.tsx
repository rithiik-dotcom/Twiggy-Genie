import type { DynamicToolUIPart } from "ai";

const LABELS: Record<string, [running: string, done: string]> = {
  search_restaurants: ["Searching restaurants", "Searched restaurants"],
  get_menu: ["Reading the menu", "Read the menu"],
  add_to_cart: ["Adding to cart", "Added to cart"],
  update_cart: ["Updating the cart", "Updated the cart"],
  view_cart: ["Checking the cart", "Checked the cart"],
  preview_order: ["Preparing the preview", "Prepared the preview"],
  place_order: ["Placing the order", "Placed the order"],
  track_order: ["Checking the order", "Checked the order"],
  cancel_order: ["Cancelling the order", "Cancelled the order"],
};

type ToolData = {
  error?: { code: string; message: string };
  total_restaurants?: number;
  restaurant?: { name: string } | null;
  total?: number;
  status?: string;
};

/** The JSON our MCP tools return, or null while the call is still running. */
export function toolData(part: DynamicToolUIPart): ToolData | null {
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

function summary(data: ToolData) {
  if (data.error) return data.error.message;
  if (data.total_restaurants !== undefined) {
    return `${data.total_restaurants} ${data.total_restaurants === 1 ? "match" : "matches"}`;
  }
  return [
    data.restaurant?.name,
    data.total !== undefined && `₹${data.total}`,
    data.status?.toLowerCase().replaceAll("_", " "),
  ]
    .filter(Boolean)
    .join(", ");
}

export function ToolCall({ part }: { part: DynamicToolUIPart }) {
  const data = toolData(part);
  const [running, done] = LABELS[part.toolName] ?? [part.toolName, part.toolName];
  const label = !data ? running : data.error ? `${running}: stopped` : done;
  return (
    <details className="my-1 text-sm text-stone-600">
      <summary className="cursor-pointer">
        <span className={data?.error ? "text-amber-800" : ""}>{label}</span>
        {data && <span className="text-stone-500"> · {summary(data)}</span>}
      </summary>
      <pre className="mt-1 max-h-60 overflow-auto rounded-lg bg-stone-100 p-3 text-xs">
        {JSON.stringify({ tool: part.toolName, input: part.input, result: data }, null, 2)}
      </pre>
    </details>
  );
}
