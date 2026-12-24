import type { LanguageModelV4 } from "@ai-sdk/provider";
import { createMCPClient } from "@ai-sdk/mcp";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  isStepCount,
  ToolLoopAgent,
  type ToolSet,
  wrapLanguageModel,
} from "ai";
import { nowInIndia } from "@/domain/schedule";
import { createMcpServer, INSTRUCTIONS } from "@/mcp/server";
import { fallbackModel } from "./fallback";
import { matchLanguage } from "./match-language";
import { availableModels } from "./models";

/** Enough for search, menu, cart edits and a preview, and stops a loop. */
const MAX_STEPS = 12;

const GENIE_INSTRUCTIONS = `You are Genie, Twiggy's food ordering assistant.

${INSTRUCTIONS}

Ask or act:
- Act when you know what kind of food they want. "Something spicy under 300" is enough: search, pick the best match, add it, preview it, then ask if you should order.
- Ask exactly one short question, and change nothing, when you do not know what food they want ("something nice"), or what they refer to ("make it two" with an empty cart). Check view_cart before deciding a reference is unclear.
- If they leave the choice to you, choose something and preview it. Do not ask again.
- For "my usual", "the same as last time" or "wahi pichli baar wala", call order_history, then add those dishes and preview them. If there is no usual, say so and ask what they want.
- When food was missing or wrong, call order_history first to see what they had. If you know the dish and how many, call report_problem, then say sorry, give the refund and say it is in their Twiggy Wallet. If not, ask which dish. If the refund is refused, explain why, and do not offer anything else.
- For "tomorrow at 8" or "every day at 1 PM", put the dishes in the cart and call preview_schedule. If they gave no time or no day, ask for it. A price limit goes in its max_total. For "stop my daily dosa", call list_schedules, then change_schedule.
- For "pay from my wallet" or "use my voucher", pass payment_method or voucher to preview_order. If they want a voucher but gave no code, call view_wallet and pick the one that saves the most on this order. For offers, refunds or the balance, call view_wallet. If the wallet has too little, say how much is in it, and that they can add demo money on the Wallet page or pay another way. Then wait for their choice.
- You cannot start a group order with friends. Tell them to open the restaurant under Restaurants and press "Order with friends".
- When they name a price limit, it covers the whole order. Pass it as max_total to preview_order.
- To swap a dish, remove the old one with update_cart and add the new one.
- The catalogue is in English, so translate what they want before you search. "Teekha" is spicy (min_spice 3), "meetha" is the Desserts cuisine, "300 ke andar" is a limit of 300.
- After a preview, "haan" or "kar do" is a yes. "Nahi", "rehne do" or "ruko" is a no: do not place the order.
- If a dish is refused for diet or allergies, say why and offer something that is safe. Never suggest removing an allergy.

Style:
- Two or three short sentences. Match the user's tone: relaxed if they are relaxed, polite if they are formal. Keep dish and restaurant names exactly as the tools give them.
- Plain text only: no Markdown, no tables, no ids.
- Before asking for a yes, state the dishes, quantities, total in ₹, delivery time, address and any warnings.`;

/** Tools that act on a preview, so the user has to answer it first. */
const NEEDS_A_YES = new Set(["place_order", "approve_schedule"]);

type McpResult = {
  isError?: boolean;
  content?: { type: string; text?: string }[];
};

/** Finds a confirmation id in a tool result, whether a success or a refusal. */
function confirmationIn(result: unknown): string | undefined {
  const text = (result as McpResult).content?.[0]?.text;
  if (!text) return undefined;
  try {
    const data = JSON.parse(text);
    return data.confirmation_id ?? data.error?.confirmation_id;
  } catch {
    return undefined;
  }
}

/**
 * Makes "wait for the user's yes" a rule in code. An id created while answering
 * one message cannot be used in that same answer, so a user message always
 * comes between a preview and its order.
 */
function requireReplyBeforeOrdering(tools: ToolSet): ToolSet {
  const shownThisTurn = new Set<string>();
  const wrapped: ToolSet = {};
  for (const [name, tool] of Object.entries(tools)) {
    wrapped[name] = {
      ...tool,
      execute: async (input, options) => {
        const id = (input as { confirmation_id?: string }).confirmation_id;
        if (NEEDS_A_YES.has(name) && id && shownThisTurn.has(id)) {
          const error = {
            code: "wait_for_user",
            message:
              "The user has not answered this preview yet. Show it to them and end your turn",
          };
          return {
            isError: true,
            content: [{ type: "text", text: JSON.stringify({ error }) }],
          };
        }
        const result = await tool.execute?.(input, options);
        const issued = confirmationIn(result);
        if (issued) shownThisTurn.add(issued);
        return result;
      },
    } as ToolSet[string];
  }
  return wrapped;
}

/**
 * Genie for one user message. It is an MCP client of the same server that
 * /mcp exposes, connected in memory, so both follow exactly the same rules. The
 * tools and instructions are the same for every model, backups included.
 */
export async function createGenie(
  userId: string,
  models: LanguageModelV4[] = availableModels(),
) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await createMcpServer(userId).connect(serverSide);
  const client = await createMCPClient({ transport: clientSide });

  return new ToolLoopAgent({
    model: wrapLanguageModel({
      model: fallbackModel(models),
      middleware: matchLanguage,
    }),
    instructions: `${GENIE_INSTRUCTIONS}\n\nNow: ${nowInIndia()}.`,
    tools: requireReplyBeforeOrdering(await client.tools()),
    stopWhen: isStepCount(MAX_STEPS),
  });
}
