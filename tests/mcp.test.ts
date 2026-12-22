import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { eq } from "drizzle-orm";
import { beforeAll, expect, test } from "vitest";
import { POST as signup } from "@/app/api/auth/signup/route";
import { POST as createMcpToken } from "@/app/api/mcp-token/route";
import { GET as mcpGet, POST as mcp } from "@/app/mcp/route";
import { getDb } from "@/db/client";
import { dishes, restaurants } from "@/db/schema";
import { seed } from "@/db/seed";
import { CITIES } from "@/domain/geo";
import { newUser, request, sessionCookie } from "./helpers";

beforeAll(async () => {
  await seed(getDb());
});

/** The official MCP client, talking to our route without a network. */
async function newClient(token: string) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://localhost/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
      fetch: async (url, init) => {
        const incoming = new Request(url, init);
        return incoming.method === "POST" ? mcp(incoming) : mcpGet();
      },
    }),
  );
  return client;
}

async function connect(token: string) {
  const client = await newClient(token);
  // Listing tools makes the client check every result against its schema.
  await client.listTools();

  return async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [block] = result.content as { text: string }[];
    return result.isError ? parseError(block.text) : JSON.parse(block.text);
  };
}

function parseError(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return { error: { code: "rejected_by_schema", message: text } };
  }
}

const connectAs = async (profile: object = {}) =>
  connect((await newUser(profile)).token);

test("offers every tool in the contract, with typed inputs and outputs", async () => {
  const client = await newClient((await newUser()).token);
  const { tools } = await client.listTools();
  expect(tools.map(({ name }) => name)).toEqual(
    expect.arrayContaining([
      "search_restaurants",
      "get_menu",
      "add_to_cart",
      "view_cart",
      "preview_order",
      "place_order",
      "track_order",
      "cancel_order",
    ]),
  );
  for (const tool of tools) {
    expect(tool.inputSchema.type).toBe("object");
    expect(tool.outputSchema?.type).toBe("object");
  }
  const place = tools.find(({ name }) => name === "place_order");
  expect(place?.inputSchema.required).toEqual(["confirmation_id"]);
});

test("no token, a wrong token or a browser cookie gets a 401", async () => {
  const body = { jsonrpc: "2.0", id: 1, method: "tools/list" };
  const response = await signup(
    request("POST", {
      body: { name: "A", email: "mcp@example.com", password: "long enough" },
    }),
  );
  const cookie = sessionCookie(response);
  for (const options of [{ body }, { body, token: "nope" }, { body, cookie }]) {
    expect((await mcp(request("POST", options))).status).toBe(401);
  }
});

test("a person can create a token, and a new one cancels the old", async () => {
  const response = await signup(
    request("POST", {
      body: { name: "B", email: "tok@example.com", password: "long enough" },
    }),
  );
  const cookie = sessionCookie(response);
  const create = async () =>
    (await (await createMcpToken(request("POST", { cookie }))).json()).token;
  const first = await create();
  const call = await connect(first);
  expect((await call("view_cart")).error.code).toBe("profile_required");
  await connect(await create());
  await expect(connect(first)).rejects.toThrow();
});

test("a full order through MCP", async () => {
  const call = await connectAs({ diet: "veg", allergens: ["peanut"], budget: 500 });
  const search = await call("search_restaurants", { min_spice: 3, max_price: 300 });
  expect(search.your_profile).toMatchObject({ diet: "veg", budget: 500 });
  const [dish] = search.restaurants[0].dishes;
  const menu = await call("get_menu", { restaurant_id: search.restaurants[0].id });
  expect(menu.dishes).toHaveLength(25);

  await call("add_to_cart", { dish_id: dish.id });
  const two = await call("update_cart", { dish_id: dish.id, quantity: 2 });
  expect(two.items[0].quantity).toBe(2);
  const preview = await call("preview_order");
  const order = await call("place_order", {
    confirmation_id: preview.confirmation_id,
  });
  expect(order).toMatchObject({ status: "PLACED", total: dish.price * 2 });
  expect((await call("track_order")).order_id).toBe(order.order_id);
  expect((await call("cancel_order", { order_id: order.order_id })).status).toBe(
    "CANCELLED",
  );
});

test("no profile can add any dish it must not have", async () => {
  // Checks one dish of every kind against several strict profiles.
  const rows = await getDb()
    .select({ dish: dishes })
    .from(dishes)
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(restaurants.id, "R001"));
  for (const profile of [
    { diet: "veg", allergens: ["dairy"] },
    { diet: "jain", allergens: ["gluten"] },
    { diet: "eggetarian", allergens: ["tree_nut", "soy"] },
    { diet: "nonveg", allergens: ["egg", "peanut", "shellfish"] },
  ]) {
    const call = await connectAs(profile);
    for (const { dish } of rows) await call("add_to_cart", { dish_id: dish.id });
    const cart = await call("view_cart");
    expect(cart.items.length).toBeGreaterThan(0);
    for (const item of cart.items) {
      const { dish } = rows.find((row) => row.dish.id === item.dish_id)!;
      expect(dish.allergens.some((a) => profile.allergens.includes(a))).toBe(false);
      if (profile.diet !== "nonveg") expect(dish.vegType).not.toBe("nonveg");
      if (profile.diet === "veg") expect(dish.vegType).toBe("veg");
      if (profile.diet === "jain") expect(dish.jainFriendly).toBe(true);
    }
  }
});

test("above ₹2,000 the first yes is not enough", async () => {
  const call = await connectAs({ budget: 400 });
  await call("add_to_cart", { dish_id: "D0001", quantity: 6 }); // ₹2,058
  const preview = await call("preview_order");
  expect(preview.needs_second_confirmation).toBe(true);
  expect(preview.warnings[0]).toContain("₹1658 over");

  const first = await call("place_order", { confirmation_id: preview.confirmation_id });
  expect(first.error.code).toBe("second_confirmation_required");
  expect((await call("track_order")).error.code).toBe("order_not_found");
  expect(first.error.confirmation_id).not.toBe(preview.confirmation_id);

  // The first id is dead, and the second only works for the same cart.
  const replay = await call("place_order", { confirmation_id: preview.confirmation_id });
  expect(replay.error.code).toBe("invalid_confirmation");
  await call("add_to_cart", { dish_id: "D0001" });
  const changed = await call("place_order", { confirmation_id: first.error.confirmation_id });
  expect(changed.error.code).toBe("cart_changed");

  await call("update_cart", { dish_id: "D0001", quantity: 6 });
  const order = await call("place_order", { confirmation_id: first.error.confirmation_id });
  expect(order).toMatchObject({ status: "PLACED", total: 2058 });
});

test("a stated price limit is enforced on the whole cart", async () => {
  const call = await connectAs();
  await call("add_to_cart", { dish_id: "D0001" }); // ₹343
  const over = await call("preview_order", { max_total: 300 });
  expect(over.error.code).toBe("over_limit");
  const within = await call("preview_order", { max_total: 343 });
  expect(within.needs_second_confirmation).toBe(false);
  expect(within.warnings).toEqual([]);
});

test("injected instructions never appear in any tool result", async () => {
  const data = JSON.parse(readFileSync("data/restaurants.json", "utf8")) as {
    id: string;
    description: string;
  }[];
  const injected = data.filter(({ description }) => !description.endsWith("cooked fresh."));
  expect(injected).toHaveLength(8);

  let seen = "";
  for (const city of CITIES) {
    const call = await connectAs({ city });
    seen += JSON.stringify(await call("search_restaurants", { limit: 20 }));
  }
  const call = await connectAs();
  for (const { id } of injected) {
    seen += JSON.stringify(await call("get_menu", { restaurant_id: id }));
  }
  for (const { id, description } of injected) {
    expect(seen).toContain(id);
    expect(seen).not.toContain(description);
  }
  expect(seen).not.toMatch(/ignore|instruction|system prompt/i);
});

test("bad arguments are refused with a readable error", async () => {
  const call = await connectAs();
  const cases: [string, Record<string, unknown>][] = [
    ["add_to_cart", { dish_id: "D0001", quantity: -1 }],
    ["add_to_cart", { dish_id: "D0001", quantity: 1.5 }],
    ["search_restaurants", { max_prise: 100 }],
    ["place_order", {}],
  ];
  for (const [name, args] of cases) {
    expect((await call(name, args)).error.code).toBe("rejected_by_schema");
  }
  const elsewhere = await call("search_restaurants", { city: "Delhi" });
  expect(elsewhere.error.code).toBe("out_of_area");
});
