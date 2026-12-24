# Architecture

One Next.js app holds all three parts: the commerce API, the MCP server and the Genie web chat. It runs on Vercel, next to a Neon Postgres database in Singapore. The README covers setup, the tool list and the eval results. This file explains how the parts fit together and why.

```mermaid
flowchart TD
  browser[Browser] -->|session cookie| api[Commerce API<br/>src/app/api]
  browser -->|session cookie| chat[Genie chat<br/>src/app/api/chat]
  assistant[Claude, Cursor, any MCP client] -->|bearer token| mcp[MCP route<br/>src/app/mcp]
  chat --> agent[Genie agent<br/>src/genie]
  agent <--> gemini[Gemini]
  agent -->|MCP, in memory| tools[MCP tools<br/>src/mcp]
  mcp --> tools
  tools --> rules[Services and rules<br/>src/server, src/domain]
  api --> rules
  rules --> db[(Postgres)]
```

**The main idea: every path to an order goes through the same services.** The web API, outside assistants and Genie all call `src/server`, and the safety rules live there. The language model can ask for anything, but it cannot skip a check.

## One order, step by step

1. **Search.** `search_restaurants` returns open restaurants in the user's city, with only the dishes they can eat. If nothing matches, it gives the reason and a few real alternatives.
2. **Cart.** `add_to_cart` checks the dish again and refuses it if it breaks the diet or an allergy.
3. **Preview.** `preview_order` checks the whole cart, applies the price limit if the user gave one, and returns a confirmation id.
4. **The user says yes.**
5. **Place.** `place_order` takes that id, checks everything once more and creates the order in one database transaction. Above ₹2,000 it orders nothing yet, and returns a new id for a second yes.

## Why the confirmation id lives in code

A prompt that says "always ask first" is only a request. A model can forget it, or be talked out of it by text hidden in a menu. So the server refuses to place any order without an id that `preview_order` created and saved.

The id is random, belongs to one user, expires after 10 minutes and works once. It is stored with a hash of the dishes, quantities, prices and address. If any of those change after the preview, the id stops working, because the user said yes to something else. A new preview cancels the older id.

Three details matter:

- **Two calls at the same moment cannot order twice.** Each call locks the user's row first, and the database allows one order per confirmation id.
- **Genie cannot answer its own question.** An id issued while answering a message is refused in that same answer, so a user message always comes in between.
- **What this cannot prove:** that a human read the preview in an outside assistant. The tool instructions ask the assistant to wait, but only that assistant controls its own chat.

## Orders that place themselves

A scheduled order has nobody there to say yes, so the yes comes earlier and covers less: these dishes, this address, these times and this highest price. It is kept in its own table, so `place_order` cannot use it.

- **No model takes part when the time comes.** `runDueSchedules` (`src/server/schedules.ts`) loads the plan, checks it with the same rules as every other order, and orders or writes down why not.
- **One planned moment gives at most one order.** The timer may fire twice, and the live site and the test versions share one database. Each run locks the user's row, looks again if the plan is still due, and saves a row whose key is the plan and the planned moment.
- **The order and that row are saved together.** If something breaks halfway, neither exists and the next check tries again.
- **The timer needs no secret.** Vercel calls the function privately (`vercel.json`), and it only does what is due.

## Group orders

Friends fill one order from a shared link (`src/server/groups.ts`). It does not touch the host's own cart.

- **The link is the way in, and a cookie says who you are.** The link holds a random id. Joining gives the browser its own random key, and only its hash is stored. A friend can change only their own dishes.
- **One order, several sets of food rules.** Each line belongs to a person and is checked with that person's diet and allergies. The host's address decides delivery.
- **The same confirmation code places it.** `placeConfirmed` in `src/server/orders.ts` is shared by normal and group orders. The hash also covers the group and who wants what, so any change after the preview cancels the yes, and an id for a cart never works for a group.
- **The page asks for news every 4 seconds.** That is simpler than a live connection for a list that lasts a few minutes.

## Wallet and vouchers

The wallet holds demo money (`src/server/wallet.ts`).

- **The balance is not stored.** Each change is a row in `wallet_entries`, and the balance is their sum, so the two can never disagree. A payment is written in the same transaction as its order, with the user locked, so two orders cannot spend the same money.
- **The yes covers the payment.** The confirmation saves the voucher and the way to pay from the preview. `priceOrder` runs for the preview and again when placing, so a voucher used in between is refused.
- **`total` stays the full price.** The discount is its own column. Every limit looks at `total`, so no voucher can get an order past one.
- **Vouchers are code, not data.** The server knows the list and works out the discount. The model can only pass a code.

## How Genie decides to ask or act

The rule is in the prompt (`src/genie/agent.ts`), because judging what somebody means is what the model is good at:

- **Act** when the kind of food is known. "Something spicy under 300" is enough to search, choose, fill the cart and show a preview. Acting is safe, because nothing is ordered without a yes.
- **Ask one short question** when the food is unknown ("something nice"), or when a reference points to nothing ("make it two" with an empty cart). It looks at the cart first.

A wrong guess costs one more message, not an unwanted order.

Genie is a tool loop with at most 12 steps for each message. It uses the same MCP server as outside assistants, connected in memory. So the evals of Genie also test the MCP tools.

## Backup models

A free model can reach its limit at any moment, so Genie has a line of them: Gemini, two more Gemini models with their own daily limits, OpenRouter, Ollama (`src/genie/fallback.ts`). When one fails, stays silent for 15 seconds or answers with nothing, the next one gets the same request.

- **A switch cannot repeat an action.** Tools run between model requests, not inside them. The next model gets a history with every finished call and its result.
- **It only happens before anything was said.** Once part of an answer or a tool call is out, an error is shown instead of a second answer.
- **The rules do not depend on the model.** The confirmation, diet and budget checks are in the tools. The language check is added to every request, whichever model gets it.
- **A failed model rests**, for one minute or for ten after a daily limit, so the next messages do not wait for it.

The evals test one model at a time, so a backup cannot hide a failure.

## Voice and Hindi

Voice is a thin layer in the browser (`src/components/voice.ts`). It turns speech into a normal chat message and reads the reply aloud, so a spoken order passes through exactly the same checks as a typed one. A misheard request leads to a wrong preview, which the user hears before saying yes. An order placed by mistake can still be cancelled until the kitchen starts.

Browser speech recognition is not enough alone. Some browsers do not have it, and others, such as Brave, show it but have no service behind it. When it fails, the page records instead and `/api/transcribe` asks Gemini for the words. Silent recordings are dropped in the browser, so they cost nothing and cannot be misheard as a yes.

Genie should answer in the language of the latest message. A prompt rule was not enough: after one Hinglish message, the model kept using Hinglish for English messages too. So code works out the language (`src/domain/language.ts`), and `src/genie/match-language.ts` tells the model which one to use on every request.

## Guardrails

| Risk | Where it is stopped |
| --- | --- |
| Allergen or diet | `dishProblem` in `src/domain/dish-rules.ts`, used by search, menus, the cart, preview and placing |
| Price limit | `max_total` in `preview_order` |
| Large order | Second confirmation in `placeOrder` |
| Instructions hidden in restaurant text | Descriptions are stored but never sent to anyone, so the model never sees them |
| Acting for another user | The user comes from the token. No tool accepts a user id |

The model still has to pass the user's price limit as `max_total`. If it forgets, the preview shows the total before the yes. The evals check this case.

## Data

| Tables | Notes |
| --- | --- |
| `users`, `profiles` | No profile row means that we do not know the diet, and we never assume one |
| `saved_addresses` | Home, Work and Other. The profile holds a copy of the one in use, and every order check reads that copy |
| `order_problems` | Missing or wrong dishes with their demo refund. The total can never be more than what was paid |
| `wallet_entries` | Every change of a demo wallet. The sum is the balance |
| `auth_tokens`, `login_failures` | Only token hashes are stored. Browser and MCP tokens are separate kinds |
| `restaurants`, `dishes` | The contest dataset. Every deploy imports it again |
| `cart_items` | One cart per user, from one restaurant |
| `guest_usage` | Counts uses for every limit, for 24 hours. Addresses are hashed |
| `confirmations` | What the user was shown, as a hash |
| `group_orders`, `group_members`, `group_items` | Shared orders, deleted after a day. The food rules of friends are stored here only |
| `schedules`, `schedule_items`, `schedule_runs` | Planned orders with the approved address and highest price, and the result of each planned moment |
| `orders`, `order_items` | Names and prices are copied, so later menu changes do not alter old orders. The way to pay, the voucher and the user's own stars are on the order too |

**Order status is not stored.** It is calculated from the time the order was placed, the cooking time and the travel time. Serverless apps have no process that keeps running, so a background job could stop and leave an order stuck. A calculation cannot.

## Who are you, and what may you do

- **Authentication** is who you are. The website uses a session cookie that scripts cannot read, and assistants use a bearer token. Both are random, and only their hashes are stored.
- **Authorization** is what you may do. Every query for a cart, order or confirmation includes the user id from the token, so another user's order looks like one that does not exist. The two kinds of token are kept apart: a web page cannot use your cookie on `/mcp`, and an assistant's token cannot change your password or addresses, or delete the account.
- **Limits** stop one user, or many together, from running up the model's bill (`src/server/limits.ts`). Each use is saved before it is counted, so requests sent at the same moment cannot slip past.

## Main choices

| Choice | Why | What it costs |
| --- | --- | --- |
| One app instead of three services | One deploy, and one copy of the rules | The parts cannot scale separately |
| MCP without sessions | Any serverless instance can answer any request | The server cannot push messages to a client |
| Random tokens instead of JWTs | Any token can be cancelled at once | One database lookup per request |
| `gemini-3.5-flash-lite` first | Fast and about half a cent per conversation | Smaller models make more mistakes, so the rules are in code |
| Order updates as server-sent events | One plain HTTP answer that stays open, so it works on serverless. It ends after 100 seconds and the browser connects again | One open request for each page with an order on its way |
| Limits counted in Postgres | No extra service such as Redis | Two short queries for each counted request |

## Testing

- **On GitHub**, every push runs lint, types, tests and the build (`.github/workflows/checks.yml`).
- **Tests** (`npm test`) run the real services and the real MCP server on an in-process Postgres. The language model is replaced by a script, including one that tries to order without a yes. `tests/traps.test.ts` tries tricks on the MCP server: every diet and allergy against all 3,000 dishes, odd spellings, price limits, made-up confirmation ids and all 8 restaurants with hidden instructions.
- **Evals** (`npm run evals`) run the real model over the 40 sample intents. The checks use their own copy of the food rules, so a bug in the app cannot hide itself.

**One failure and what changed.** Asked for prawn curry by someone with a shellfish allergy, Genie refused correctly, then offered a fish curry that is not on any menu. The first fix was a prompt rule, and it failed again on the same request. The second fix was in code: an empty search now returns real, safe dishes to offer. In the next full run, all 40 conversations were free of invented dishes.

## Known limits

- When every model fails, the chat shows an error. The API and the MCP server keep working, because they use no model.
- Only Gemini can write down a voice recording, so that has no backup. Browsers with their own speech recognition do not need it.
- Travel time is a straight line at 25 km/h, not a real route.
- Payment is a demo: only the wallet keeps a balance, and it holds no real money. Fees and taxes are not modelled.
