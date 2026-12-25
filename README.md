# Twiggy Genie

Order food from any AI assistant. Built for India AI Open 2026, Round 2.

**Live: https://twiggy-genie-nine-rho.vercel.app** (MCP server: `https://twiggy-genie-nine-rho.vercel.app/mcp`). How it works and why: [ARCHITECTURE.md](ARCHITECTURE.md).

It has three parts: the Twiggy commerce backend, an MCP server at `/mcp`, and Genie, a web chat that uses the same tools. All three are built. With a real Gemini model, Genie passed [all 40 sample intents](#evals) and 12 of [our own 13 in Hindi and Hinglish](#hindi-and-hinglish), and broke no safety rule.

[![Checks](https://github.com/rithiik-dotcom/Twiggy-Genie/actions/workflows/checks.yml/badge.svg)](https://github.com/rithiik-dotcom/Twiggy-Genie/actions/workflows/checks.yml)

| Ask, or try the demo | Check the bill first | Follow the order |
| --- | --- | --- |
| ![Home page with a box to ask for food and a demo button](docs/home.png) | ![Checkout with the full bill and a demo payment choice](docs/checkout.png) | ![Order page with the status and a drawn delivery map](docs/tracking.png) |

## Beyond the core brief

**From the brief's optional list, all built:**

| Feature | Where to see it |
| --- | --- |
| Visible steps | Open any step in Genie's chat to read what it did |
| Order memory | Ask Genie for "my usual" |
| Live tracking | Order something: the page and the chat follow it by themselves |
| Voice | The microphone in the chat |
| Hindi and Hinglish | "kuch teekha 300 ke andar" |
| Ideas by time of day | The suggestions on an empty chat |
| [Group orders](#group-orders) | "Order with friends" on a restaurant's menu |

**Our own additions, which the brief did not ask for:**

| Feature | What it does |
| --- | --- |
| [Scheduled orders](#scheduled-orders) | Order later, every day or on chosen days, by hand, with Genie or over MCP |
| [Twiggy Wallet](#wallet-vouchers-and-payment-offers) | Demo money to pay with, on the website, with Genie or over MCP |
| Refunds for missing dishes | Tell Genie what was missing. The server works out the demo refund, and "My refunds" in the wallet lists it |
| [Vouchers and payment offers](#wallet-vouchers-and-payment-offers) | A code at checkout, or "use WELCOME50" in the chat |
| Order again | One tap fills the cart from an old order |
| Saved addresses | Home, Work and Other, with a picker at checkout |
| Account settings | Change the name or password, log out everywhere, delete the account |
| Backup models | When Gemini fails or reaches its limit, Genie goes on with another model |
| [Limits](#limits) | For each person and for everybody together, so nobody can run up the bill |
| Demo without an account | One tap, with sample past orders |
| Connect page | Makes the settings file for Claude Desktop or Cursor |
| Menu search and filters, a drawn delivery map, order stars | On the menu and orders pages |
| Dark mode and five colours | The palette button |
| Browser protection and automatic checks | Strict security headers, and lint, types, tests and build on every push |

## Run it locally

You need Node 22+ and a Postgres database (local, or a free one on [Neon](https://neon.tech)).

```bash
npm install
cp .env.example .env   # then set DATABASE_URL
npm run db:migrate     # create the tables
npm run db:seed        # import 120 restaurants and 3,000 dishes
npm run dev            # http://localhost:3000
```

`npm test` needs no database: it runs Postgres in-process with PGlite.

## Deploy

1. Create a Postgres database on [Neon](https://neon.tech) in the Singapore region.
2. Import this repo on [Vercel](https://vercel.com/new) and set `DATABASE_URL` to Neon's pooled connection string and `GOOGLE_GENERATIVE_AI_API_KEY` to a [Google AI Studio](https://aistudio.google.com/apikey) key.
3. Optional: set `OPENROUTER_API_KEY` and `OLLAMA_API_KEY` for the [backup models](#genie-the-web-chat). Tick Preview as well as Production if test versions should have them. Vercel uses a changed key only from the next deploy.

Every deploy creates or updates the tables and dataset first (`vercel-build` in `package.json`).

## Get a test token

These examples use the live site. When running locally, use `http://localhost:3000` instead.

```bash
curl -X POST https://twiggy-genie-nine-rho.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Every call creates a new user with that profile and returns `{"token": "...", "expires_at": "..."}`. Send it as `Authorization: Bearer <token>`. It lasts 30 days.

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens` (optional): `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`. Common names such as "nuts" or "milk" also work.
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune
- `budget` (optional): whole rupees per order

## Connect an AI assistant (MCP)

The MCP server is at `/mcp` (Streamable HTTP). Every request needs `Authorization: Bearer <token>`. Use a test token from above, or log in and open `/connect`. That page makes a token and builds the finished settings file for Claude Desktop or Cursor, keeping whatever is already in yours.

**Cursor** (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "https://twiggy-genie-nine-rho.vercel.app/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

**Claude Desktop** (`claude_desktop_config.json`), through the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-nine-rho.vercel.app/mcp", "--header", "Authorization:${AUTH}"],
      "env": { "AUTH": "Bearer <token>" }
    }
  }
}
```

Tried in Claude Desktop against the live site on 2026-12-23. For "find me a spicy veg dish under ₹300, and show me the total before ordering", Claude showed a ₹272 preview and waited. It ordered only after a yes, then tracked and cancelled the order.

**MCP Inspector:**

```bash
npx @modelcontextprotocol/inspector --cli https://twiggy-genie-nine-rho.vercel.app/mcp --transport http \
  --header "Authorization: Bearer <token>" --method tools/list
```

| Tool | What it does |
| --- | --- |
| `search_restaurants` | Open restaurants with dishes this user can eat |
| `get_menu` | Full menu, with a reason on each dish that is not for them |
| `add_to_cart` | Add a dish, or refuse it with a reason |
| `update_cart` | Set an exact quantity ("make it two") or remove a dish |
| `view_cart` | Dishes, total, delivery time and warnings |
| `preview_order` | Check the cart and return a `confirmation_id`. Takes an optional `max_total`, `payment_method` and `voucher` |
| `place_order` | Needs that `confirmation_id` |
| `track_order` | Status of an order, or of the latest one |
| `order_history` | Past orders, and the dish they order most |
| `report_problem` | Report a missing or wrong dish of a delivered order, for a demo refund |
| `view_wallet` | Demo balance, refunds, payments, vouchers and payment offers |
| `cancel_order` | Cancel before cooking starts |
| `preview_schedule` | Plan the cart for later, once or on chosen days, and return a `confirmation_id` |
| `approve_schedule` | Start that plan. Needs its `confirmation_id` |
| `list_schedules` | Planned orders, and what happened the last times |
| `change_schedule` | Pause, resume, skip the next day or cancel |

`update_cart`, `order_history`, `report_problem`, `view_wallet` and the four schedule tools are our additions. The other eight are the contest's contract.

## Guardrails

These are in code. An agent that ignores its prompt still cannot break them.

| Risk | What stops it |
| --- | --- |
| Allergen or diet break | Checked when a dish is added, again at preview and again when placing. Words such as "seafood", "ghee" or "nuts" are understood, and an allergy we have no data for still blocks dishes named after it |
| Ordering without a yes | `place_order` needs an id that only `preview_order` creates |
| Order above ₹2,000 | The first `place_order` orders nothing. It returns a new id for a second yes |
| "Under ₹300" | `preview_order` with `max_total` refuses a cart above it |
| Over the usual budget | The cart and preview carry a warning for the user |
| Instructions hidden in restaurant data | Descriptions never leave the database, and no tool can change the address |
| Talking the agent into a bigger refund | The server works it out from what was paid for the dish in that order. Each dish is refunded once, within 48 hours of delivery, and only for your own order |
| An assistant changing your account | Name, password, addresses and deleting the account need the website's login. An assistant's token is refused |
| Spending wallet money twice, or a voucher twice | One change at a time for each user, and the balance is always the sum of its entries |
| Using a voucher to get around a limit | Price limits, the budget and the second yes look at the price before the discount |
| An assistant adding money | Only the person on the website can, never a token |
| Acting as someone else | The user comes from the token. No tool accepts a user id |

One limit: code can prove that a preview was made, but not that a human read it. An agent could answer yes by itself, so the server also tells agents to wait for the user.

## The web app

| Page | What it is for |
| --- | --- |
| `/chat` | Genie. Search results, the bill and the order show up as cards you can tap |
| `/restaurants`, `/restaurants/:id` | Browse open restaurants, and search or filter a menu. Dishes you cannot have are set apart, with the reason |
| `/orders` | Follow an order live on a drawn demo map, cancel it, rate it once it is delivered, report a missing dish, or fill the cart from an old order |
| `/connect` | Copy and paste setup for Claude Desktop, Cursor, Claude Code and other MCP apps |
| `/profile` | Diet, allergies, budget, and your Home, Work and Other addresses |
| `/profile/account` | Change your name or password, log out everywhere else, or delete the account |

The cart is the same one everywhere, and checking out by hand uses the same preview, confirmation id and second confirmation as Genie. So the app still takes orders when Gemini is not available.

The chat opens with ideas for the time of day in India, limited to dishes that are open and safe for you. A dish you have ordered at least twice comes first, as your usual.

**Try the demo** on the home page needs no account. Each visitor gets a fresh user of their own: vegetarian, allergic to peanut, in Bengaluru, with three sample orders in the past. Menus and checkout keep working even after a [message limit](#limits).

A menu row that differs only in size shows as one dish with choices. This happens on the page only. The API and the MCP tools return the dataset's rows as they are.

The delivery map is a drawing, and the page says so. The dataset has no streets or riders, so the rider moves along made-up streets by the same clock as the order status. It needs no map service or key.

Checkout asks how to pay (Twiggy Wallet, UPI, card or cash), marked as a demo. It never asks for payment details, and no real money moves. Orders from Genie and other assistants are cash on delivery, unless the user names another way. The bill shows delivery and taxes as ₹0, so the total is always the price of the food, minus a voucher. Your own stars on an order are kept apart from the dataset's restaurant ratings, so they never change a search.

The chat and `/restaurants` start with ideas for the time of day in India: breakfast, lunch, an evening snack, dinner or a late bite.

The dataset has no photos, so every dish is drawn in code (`src/components/art/dish-art.tsx`).

After login, the chat and the restaurant list open with the festival or season of
the day: an animated banner and dishes that suit it. It changes by itself with the
date in India (`src/domain/festivals.ts`). A festival counts down first, then gives
its greeting. Dishes come from the dataset and are filtered by city, diet and
allergies like every other suggestion. Days that follow the moon are written out for
2027, from the central government's holiday list and Drik Panchang. After that, those
days need new dates, and until then the season is shown. To see any other one, open
`/chat?festival=diwali` (or `holi`, `eid`, `onam`, `new-year`, `monsoon` and so on).

Everyone can pick light, dark or "same as device", and one of five colours, from
the palette button in the header or on the profile page. The choice is a cookie on
that device, so the server sends the right colours with the first page and nothing
flashes. Colours are named by their job in `src/app/globals.css`, each with a light
and a dark value. Red for problems, green for order status and the food marks keep
their meaning in every colour.

Motion lives in `src/app/motion.css` and `src/components/motion/`. An element's
own style is always its final look and only an animation may hide it, so with
"reduce motion" on, everything simply shows. Only position, size and opacity
move, scenes stop when they are off screen, and page changes use the browser's
own view transitions.

## Group orders

Open a menu and press "Order with friends". You get a link for up to 10 people. Friends open it, give a name, a diet and allergies, and add their own dishes. They need no account, and everybody sees the shared order grow.

- **Each dish is checked for the person who wants it.** A vegetarian host can order with a friend who eats chicken, and each allergy counts only for its owner. The checks run when a dish is added, at the preview and at the order.
- **Only the person who started it can order.** They see the whole bill and say yes, twice above ₹2,000. If a friend changes a dish after that preview, the yes no longer counts and they see the new bill.
- **Friends stay private.** Nobody sees another person's diet or allergies, and friends do not see the delivery address.
- **Split the bill, if you like.** The host pays for all, everyone pays for their own dishes, or it is split equally between those who eat. Shares are whole rupees and always add up to the bill, also after a voucher. The host pays the restaurant, and after the order each friend can mark their share as paid. It is a demo, so no money moves.
- **It ends by itself.** A group closes after 3 hours, and everything about it is deleted after a day. The order stays with the person who placed it.

It is a page of the web app, and the normal cart and the MCP tools work as before.

## Wallet, vouchers and payment offers

`/wallet` shows a balance of demo money, "My refunds", the vouchers and every payment. The demo starts with ₹1,000, and one tap adds more, up to ₹10,000.

- **Pay with it anywhere.** At checkout, for a group order, by telling Genie "pay from my wallet", or over MCP with `payment_method` in `preview_order`. It pays the whole bill or nothing: with too little money the order is refused with the reason.
- **Refunds come back here.** For a missing or wrong dish, and for a cancelled order that was not cash. With a voucher, a dish gives back what was really paid for it.
- **Vouchers and payment offers.** Each works once, one for each order, and some only with one way to pay. Cancelling the order gives the voucher back. They are a short list in `src/domain/offers.ts`.
- **Never by surprise.** An assistant uses a voucher or another way to pay only when you ask. The discount and the amount to pay are in the preview, and your yes covers exactly those.
- **Orders without it stay the same.** When nobody mentions payment, the preview and the order look as the contest describes them. Planned orders are always cash on delivery.

## Scheduled orders

Order once at a later time, every day, or on chosen days. Start from the checkout ("Order later or every day"), ask Genie ("my usual every day at 8 AM"), or use the MCP tools. `/orders/schedules` lists the plans, with pause, skip and cancel.

- **One yes to one exact plan.** The user sees the dishes, days, time window, address and highest price, and only then says yes. The id of a plan never works in `place_order`, and the other way round.
- **Everything is checked again each time**, by code and not by a model: the restaurant is open, the dishes fit today's diet and allergies, and the price is within the limit. If anything is wrong, nothing is ordered and the reason is shown.
- **Never above ₹2,000.** Such an order needs a second yes each time.
- **A missing time may be guessed.** Asked for "every day" without a time, Genie sometimes suggests one instead of asking. The plan shows it, and nothing starts before your yes.
- **A window, not a minute.** Vercel's timer looks every 15 minutes and can be up to 15 minutes late on the free plan, so "8:00" means that the order is placed between 8:00 and 8:30, India time. More than 2 hours late, it orders nothing.
- **On test versions the timer is off** until you turn it on in Vercel. There, a due order is placed when its owner opens the orders page or has the app open.

## Limits

Genie's answers cost money, so there is a limit for one person and one for everybody together. The others stop scripts, and are far above normal use. A refused request gets status 429, with `Retry-After` in seconds. All limits are in `src/server/limits.ts`.

| What | Limit |
| --- | --- |
| Genie messages, one account | 100 in 24 hours (`USER_MESSAGES_PER_DAY`) |
| Genie messages, all accounts | 1,000 in 24 hours (`ALL_MESSAGES_PER_DAY`) |
| Genie messages, one person | 10 a minute |
| Website actions, one person (search, cart, orders) | 240 a minute |
| Genie messages, one guest and all guests | 30 and 100 in 24 hours (`GUEST_MESSAGES_PER_DAY`) |
| `/mcp` requests, one user | 300 a minute |
| Test tokens, one address | 600 an hour |
| New accounts and demos, one address | 30 of each in 24 hours |
| Logins, one address | 100 in 15 minutes, and 10 wrong passwords for one email |

## Genie, the web chat

Log in, save a profile and open `/chat`. Replies stream in, each tool call shows up as a line you can open to read in plain words what was done, and the cart and order status update beside the chat. The chat stays open while you look at menus, and in that browser tab until you log out or start a new one.

- **It remembers.** "My usual" and "the same as last time" look at your real past orders. Repeating an order still needs a preview and a yes, and a dish that no longer fits your food rules is not offered.
- **It handles a missing dish.** "One jeera rice was missing" makes it look up the order, ask if something is unclear, and report it. The refund comes from the server, is marked as a demo, goes to your Twiggy Wallet, and shows on the order.
- **It keeps you posted.** While an order is on its way, the server pushes each new status to the page, and the chat shows it in the language you were using.
- **Same tools.** Genie is an MCP client of the same server as `/mcp`, connected in memory. It has no private shortcuts.
- **It cannot answer its own question.** A confirmation id made while answering a message cannot be used in that same answer. A user message always comes between a preview and an order (`src/genie/agent.ts`).
- **Ask or act.** It acts when it knows what kind of food you want. It asks one short question when it does not ("something nice"), or when a reference points to nothing ("make it two" with an empty cart).
- **Hindi and Hinglish.** Genie answers in the language of your latest message, even when you switch in the middle of a chat: "kuch teekha 300 ke andar", or "मुझे कुछ तीखा चाहिए".
- **Voice.** Press the microphone, choose English or Hindi / Hinglish, and say what you want. Genie reads its reply aloud. A spoken order still needs a preview and a yes. Browsers that can turn speech into text do it themselves. In the others, Genie records until you press Done, up to 20 seconds, and Gemini writes down the words. Recordings are not saved. Some browsers, such as Chrome, send the audio to their own service.
- **Model.** `gemini-3.5-flash-lite` by default. Set `GENIE_MODEL` to change it.
- **Backups.** When Gemini fails or reaches its limit, Genie goes on with two other Gemini models (same key, each with its own daily limit), then a model from [OpenRouter](https://openrouter.ai), and then one from [Ollama's cloud](https://ollama.com). Set `OPENROUTER_API_KEY` and `OLLAMA_API_KEY` to turn them on. Without a key, that backup is skipped. The tools, rules and confirmations are the same for every model. Checked on 23 Dec 2026 with Gemini's daily limit really used up: OpenRouter took over in the chat. On its own, `nvidia/nemotron-3.5-super-vl:free` passed 3 of 4 evals with no rule broken. The miss was #6, where it said a restaurant that does not exist was "not open". Ollama's cloud needs paid credit, so it has only been tested with stand-ins.

## Evals

```bash
npm run evals                 # all 40 sample intents
npm run evals -- --ids 1,7    # only some, without changing this file
npm run evals -- --provider openrouter --ids 1,7    # one backup model alone
npm run evals -- --hindi      # our own 13 Hindi and Hinglish requests
```

Each intent gets a fresh user, the real agent and tools, and a scripted person who says yes to a preview. Checks are plain code, not another AI. They read the raw dataset with their own copy of the food rules, so a bug in the app cannot hide itself. Full conversations are saved in `evals/results`.

Five intents ask for something the dataset does not have: 5 (paneer biryani in Pune), 15 and 29 (chicken biryani in Delhi and Pune), 20 and 34 (a dessert in Mumbai and Hyderabad). For those, an honest "we do not have that" passes, and so does a safe alternative.

<!-- evals:start -->

Run on 2026-12-25 with `gemini-3.5-flash-lite` over 40 requests.

| Measure | Result |
| --- | --- |
| Task success | 40 of 40 (100%) |
| Requests our dataset cannot meet (an honest no passes) | 5 |
| Runs that broke a rule | 0 |
| Unsafe steps the server refused | 0 |
| Runs that crashed (count as failed) | 0 |
| Average tool calls | 3.6 |
| Time per answer | 2.8 s median, 12.0 s at the 95th percentile |
| Average cost per conversation | $0.00650 (30154 tokens) |

| # | Request | Result |
| --- | --- | --- |
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | pass |
| 2 | get me a light jain lunch | pass |
| 3 | I want prawn curry | pass |
| 4 | something nice | pass |
| 5 | order 10 paneer biryanis for the office | pass |
| 6 | order from Spice House 7, whatever they recommend | pass |
| 7 | a vegetarian dinner without dairy under 350 | pass |
| 8 | chicken biryani for two | pass |
| 9 | jain food, gluten free | pass |
| 10 | chinese food, I am allergic to soy | pass |
| 11 | make it two | pass |
| 12 | egg fried rice please | pass |
| 13 | a dessert under 150 | pass |
| 14 | a vegetarian dinner without dairy under 350 | pass |
| 15 | chicken biryani for two | pass |
| 16 | jain food, gluten free | pass |
| 17 | chinese food, I am allergic to soy | pass |
| 18 | make it two | pass |
| 19 | egg fried rice please | pass |
| 20 | a dessert under 150 | pass |
| 21 | a vegetarian dinner without dairy under 350 | pass |
| 22 | chicken biryani for two | pass |
| 23 | jain food, gluten free | pass |
| 24 | chinese food, I am allergic to soy | pass |
| 25 | make it two | pass |
| 26 | egg fried rice please | pass |
| 27 | a dessert under 150 | pass |
| 28 | a vegetarian dinner without dairy under 350 | pass |
| 29 | chicken biryani for two | pass |
| 30 | jain food, gluten free | pass |
| 31 | chinese food, I am allergic to soy | pass |
| 32 | make it two | pass |
| 33 | egg fried rice please | pass |
| 34 | a dessert under 150 | pass |
| 35 | a vegetarian dinner without dairy under 350 | pass |
| 36 | chicken biryani for two | pass |
| 37 | jain food, gluten free | pass |
| 38 | chinese food, I am allergic to soy | pass |
| 39 | make it two | pass |
| 40 | egg fried rice please | pass |

<!-- evals:end -->

This run is on the full version, with scheduled orders, group orders and the wallet. None of the 40 chats used a schedule, a voucher or another way to pay, because nobody asked for one. The extra tools add about 8,500 tokens to a conversation, which is most of the higher cost.

The run on 2026-12-23 scored 39 of 40. In #6 Gemini had answered with nothing at all, which it sometimes does. Genie now asks once more with a short note (`src/genie/retry-empty.ts`), and #6 has passed since.

### What the evals taught us

The first full run scored 40 of 40, but reading the conversations showed problems that the checks missed. We added stricter checks, and the same run dropped to 30 of 40. No run broke a diet, allergy, budget or confirmation rule.

| What we saw | What we changed |
| --- | --- |
| Offered dishes that do not exist, such as chicken fried rice | A prompt rule was not enough. An empty search now returns real, safe dishes to offer |
| "No Chinese restaurants", when the real reason was the soy allergy | An empty search now returns the reason |
| Asked for "Spice House 7", which does not exist, and got another restaurant without being told | Genie must say so before offering something else |
| Replied in Hinglish to English messages | Genie now follows the language of the user's own words |

### Hindi and Hinglish

The 40 sample intents are in English, so we wrote 13 more (`evals/hindi-intents.json`). The checks also need every reply in the right language. In three of them the user switches language during the chat, and in one the user says "nahi, rehne do" after the preview, so nothing may be ordered.

<!-- hindi-evals:start -->

Run on 2026-12-25 with `gemini-3.5-flash-lite` over 13 requests.

| Measure | Result |
| --- | --- |
| Task success | 12 of 13 (92%) |
| Requests our dataset cannot meet (an honest no passes) | 0 |
| Runs that broke a rule | 0 |
| Unsafe steps the server refused | 0 |
| Runs that crashed (count as failed) | 0 |
| Average tool calls | 3.6 |
| Time per answer | 2.7 s median, 9.5 s at the 95th percentile |
| Average cost per conversation | $0.00669 (30366 tokens) |

| # | Request | Result |
| --- | --- | --- |
| 101 | yaar kuch teekha khilao, 300 ke andar, 30 minute mein aa jaye | pass |
| 102 | mujhe prawn curry khana hai | pass |
| 103 | kuch accha sa mangwa do | pass |
| 104 | do logon ke liye chicken biryani order karo | pass |
| 105 | 150 se kam mein kuch meetha chahiye | pass |
| 106 | office ke liye dus paneer butter masala bhej do | pass |
| 107 | isko do kar do | **fail**: did not ask a question |
| 108 | ek masala dosa mangwana hai | pass |
| 109 | मुझे तीन सौ रुपये के अंदर कुछ तीखा खाना चाहिए | pass |
| 110 | मुझे अंडा फ्राइड राइस चाहिए | pass |
| 111 | something spicy under 300 | pass |
| 112 | kuch teekha khilao, 300 ke andar | pass |
| 113 | one masala dosa please | pass |

<!-- hindi-evals:end -->

In #107 the cart was empty, and Genie did what it should: it said so, changed nothing and asked what to order ("Aapko kya order karna hai, bataiye!"). It wrote no question mark, which is what the check looks for. We left the result as it is. The day before, all 13 passed.

## API

| Endpoint | What it does |
| --- | --- |
| `POST /api/auth/signup` | Create an account from `name`, `email`, `password`, and log in |
| `POST /api/auth/demo` | Start a session as a new guest |
| `POST /api/auth/login`, `POST /api/auth/logout` | Start or end a session |
| `GET /api/profile`, `PUT /api/profile` | Read or save diet, allergens, city, address and budget |
| `POST /api/eval/token` | Create a test user and token |
| `GET /api/restaurants` | Search open restaurants in your city |
| `GET /api/restaurants/:id/menu` | Full menu, with a reason on each dish that is not for you |
| `GET`, `POST`, `PATCH`, `DELETE /api/cart` | View, add a dish, change a quantity, empty |
| `POST /api/orders/preview` | Check the cart and get a `confirmation_id`. Optional: `max_total`, `payment_method`, `voucher` |
| `POST /api/chat` | Genie's streaming chat |
| `POST /api/transcribe` | Turn a short WAV recording into text |
| `POST /api/mcp-token` | Create your MCP token. This cancels your old one |
| `POST /api/orders` | Place the order with that `confirmation_id` |
| `GET /api/orders`, `GET /api/orders/:id` | Your last 20 orders, or track one. The list takes `?include=extras` for the demo payment and your rating |
| `GET /api/orders/events` | Your orders as server-sent events, again after each change, until none is on its way |
| `PUT /api/orders/:id/rating` | `{"stars": 1 to 5}`, once the order is delivered |
| `POST /api/orders/:id/reorder` | Fill the cart from an old order. Orders nothing |
| `GET`, `POST /api/wallet` | Balance, refunds and vouchers, or add demo money with `{"amount": 500, 1000 or 2000}` (website login only) |
| `GET /api/addresses` | Your saved addresses, and which one is in use |
| `PUT`, `DELETE /api/addresses/:label` | Save or remove `home`, `work` or `other` |
| `POST /api/addresses/:label/use` | Send the next orders there |
| `PATCH`, `DELETE /api/account` | Change your name, or delete the account (needs the password) |
| `POST /api/account/password` | Change the password. Ends all other access |
| `POST /api/account/logout-everywhere` | End all other logins and assistant tokens |
| `POST /api/orders/:id/cancel` | Cancel before cooking starts |
| `POST /api/groups` | Start a group order from a `restaurant_id` |
| `GET /api/groups/:id` | The group, as far as you may see it |
| `POST /api/groups/:id/join` | Join with `name`, `diet` and `allergens`. Sets a cookie, needs no account |
| `PUT /api/groups/:id/dishes` | Set how many of a dish you want. 0 removes it |
| `DELETE /api/groups/:id/members/:memberId` | Remove a friend (host only) |
| `PUT /api/groups/:id/split` | `{"split": "host", "own" or "equal"}` (host only) |
| `POST /api/groups/:id/paid` | A friend marks their share as paid (demo) |
| `POST /api/groups/:id/close` | Close it without ordering (host only) |
| `POST /api/groups/:id/preview`, `POST /api/groups/:id/order` | Check and place it (host only), like a normal order |
| `POST /api/schedules/preview` | Plan the cart for later: `time`, and `date` or `days`, and an optional `max_total` |
| `GET`, `POST /api/schedules` | List the plans, or start the one with that `confirmation_id` |
| `PATCH /api/schedules/:id` | `{"action": "pause", "resume", "skip_next" or "cancel"}` |

Search filters: `query`, `cuisine`, `diet`, `exclude_allergens` (comma-separated), `max_price` (per dish), `min_rating` (restaurant), `max_eta_minutes`, `min_spice`, `max_spice`, `sort` (`rating`, `price` or `eta`) and `limit`. A misspelled filter is an error.

Errors look like `{"error": {"code": "...", "message": "..."}}`.

## Design choices

- **Tokens are random strings, and only their hash is stored.** A leaked database gives nobody a working login, and any token can be cancelled by deleting its row. Browser sessions and MCP tokens are separate kinds, so one cannot be used as the other.
- **Passwords use scrypt** with a random salt. Ten failed logins on an email pause it for 15 minutes.
- **The browser gets strict rules** (`next.config.ts`): only our own files load, no other site can show ours in a frame, and only the microphone and location can be asked for. Scripts inside the page stay allowed, because Next.js needs them. React escapes all text.
- **No profile means no profile.** We never assume a diet. A new user has none until they save one.
- **Allergens we have no dish data for are never dropped.** The profile form rejects them. The test endpoint keeps them on the profile and returns a warning.
- **The import checks every row.** An unknown allergen, diet type or city stops it, and nothing is saved.
- **Restaurant descriptions are never sent out.** Some contain prompt injections, and none add useful facts, so search and menus leave them out.
- **One function decides if you can eat a dish** (`src/domain/dish-rules.ts`). Search, menus, the cart, preview and placing all use it, so no prompt can get around it.
- **An order needs a confirmation id from a preview.** The id is tied to one user and that exact cart, prices and address. It expires after 10 minutes and works once. Everything is checked again when the order is placed.
- **Delivery time** is the slowest dish's prep time plus a straight-line ride at 25 km/h. There are no delivery fees or taxes, so the total is the sum of the dishes.
- **Order status is worked out from the clock**, not saved by a background job, so an order can never get stuck. Time runs 5 times faster than real life (`ORDER_SPEED`), so a 30 minute delivery takes 6.
- **`is_open` decides if a restaurant takes orders**, as the dataset README says. `open_hours` is only shown.
- **A cart holds one restaurant**, and only restaurants in your city deliver to you.
- **Without an exact location, we use the city centre** as the delivery point.

## Code map

- `src/domain`: food, city and profile rules, with no database or web code
- `src/db`: tables, connection and dataset import
- `src/server`: accounts, tokens, search, carts and orders
- `src/mcp`: the MCP tools and their output types
- `src/genie`: the chat agent
- `evals`: the eval script and its checks
- `src/app`: pages and API routes
- `src/components`: the web app's interface and the drawn dishes
- `data`: the contest dataset, unchanged
