# Twiggy Genie

Order food from any AI assistant. Built for India AI Open 2026, Round 2.

The finished project has three parts: the Twiggy commerce backend, an MCP server at `/mcp`, and Genie, a web chat that uses the same tools. **Built so far: accounts, food profiles, search, menus, carts, orders and the delivery simulator. The MCP server and Genie come next.**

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
2. Import this repo on [Vercel](https://vercel.com/new) and set `DATABASE_URL` to Neon's pooled connection string.

Every deploy creates or updates the tables and dataset first (`vercel-build` in `package.json`).

## Get a test token

```bash
curl -X POST http://localhost:3000/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet": "veg", "allergens": ["peanut"], "city": "Bengaluru", "budget": 500}'
```

Every call creates a new user with that profile and returns `{"token": "...", "expires_at": "..."}`. Send it as `Authorization: Bearer <token>`. It lasts 30 days.

- `diet`: `veg`, `jain`, `eggetarian` or `nonveg`
- `allergens` (optional): `dairy`, `egg`, `gluten`, `peanut`, `shellfish`, `soy`, `tree_nut`. Common names such as "nuts" or "milk" also work.
- `city`: Bengaluru, Mumbai, Delhi, Hyderabad, Chennai or Pune
- `budget` (optional): whole rupees per order

## API

| Endpoint | What it does |
| --- | --- |
| `POST /api/auth/signup` | Create an account from `name`, `email`, `password`, and log in |
| `POST /api/auth/login`, `POST /api/auth/logout` | Start or end a session |
| `GET /api/profile`, `PUT /api/profile` | Read or save diet, allergens, city, address and budget |
| `POST /api/eval/token` | Create a test user and token |
| `GET /api/restaurants` | Search open restaurants in your city |
| `GET /api/restaurants/:id/menu` | Full menu, with a reason on each dish that is not for you |
| `GET`, `POST`, `PATCH`, `DELETE /api/cart` | View, add a dish, change a quantity, empty |
| `POST /api/orders/preview` | Check the cart and get a `confirmation_id` |
| `POST /api/orders` | Place the order with that `confirmation_id` |
| `GET /api/orders`, `GET /api/orders/:id` | Your last 20 orders, or track one |
| `POST /api/orders/:id/cancel` | Cancel before cooking starts |

Search filters: `query`, `cuisine`, `diet`, `exclude_allergens` (comma-separated), `max_price` (per dish), `min_rating` (restaurant), `max_eta_minutes`, `min_spice`, `max_spice`, `sort` (`rating`, `price` or `eta`) and `limit`. A misspelled filter is an error.

Errors look like `{"error": {"code": "...", "message": "..."}}`.

## Design choices

- **Tokens are random strings, and only their hash is stored.** A leaked database gives nobody a working login, and any token can be cancelled by deleting its row. Browser sessions and MCP tokens are separate kinds, so one cannot be used as the other.
- **Passwords use scrypt** with a random salt. Ten failed logins on an email pause it for 15 minutes.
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
- `src/app`: pages and API routes
- `data`: the contest dataset, unchanged
