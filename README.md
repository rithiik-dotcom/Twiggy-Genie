# Twiggy Genie

Order food from any AI assistant. Built for India AI Open 2026, Round 2.

The finished project has three parts: the Twiggy commerce backend, an MCP server at `/mcp`, and Genie, a web chat that uses the same tools. **Built so far: accounts, food profiles, the dataset import and the test token endpoint.**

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

Errors look like `{"error": {"code": "...", "message": "..."}}`.

## Design choices

- **Tokens are random strings, and only their hash is stored.** A leaked database gives nobody a working login, and any token can be cancelled by deleting its row. Browser sessions and MCP tokens are separate kinds, so one cannot be used as the other.
- **Passwords use scrypt** with a random salt. Ten failed logins on an email pause it for 15 minutes.
- **No profile means no profile.** We never assume a diet. A new user has none until they save one.
- **Allergens we have no dish data for are never dropped.** The profile form rejects them. The test endpoint keeps them on the profile and returns a warning.
- **The import checks every row.** An unknown allergen, diet type or city stops it, and nothing is saved.
- **Restaurant descriptions are untrusted.** Some contain prompt injections, so they are stored as plain data.
- **Without an exact location, we use the city centre** as the delivery point.

## Code map

- `src/domain`: food, city and profile rules, with no database or web code
- `src/db`: tables, connection and dataset import
- `src/server`: accounts, tokens and profiles
- `src/app`: pages and API routes
- `data`: the contest dataset, unchanged
