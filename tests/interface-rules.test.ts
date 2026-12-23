import { expect, test } from "vitest";
import { groupBySize, splitSize } from "@/domain/dish-name";
import { addTwiggy } from "@/domain/mcp-config";
import dishes from "../data/dishes.json";

const URL = "https://example.com/mcp";

test("only the size is taken off a dish name", () => {
  expect(splitSize("Masala Dosa")).toEqual({ base: "Masala Dosa", size: null });
  expect(splitSize("Fish Fry (Coastal) (Large)")).toEqual({ base: "Fish Fry (Coastal)", size: "Large" });
  expect(splitSize("Fish Fry (Coastal)")).toEqual({ base: "Fish Fry (Coastal)", size: null });
});

test("grouping keeps every dish, also two with the same name", () => {
  const menu = dishes.filter((dish) => dish.restaurant_id === "R085");
  const groups = groupBySize(menu);
  expect(groups.flatMap(({ choices }) => choices.map(({ id }) => id)).sort()).toEqual(
    menu.map(({ id }) => id).sort(),
  );
  const mysore = groups.find(({ base }) => base === "Mysore Masala Dosa");
  expect(mysore?.choices.map(({ size, price }) => [size, price])).toEqual([
    ["Regular", 272],
    ["Regular", 341],
    ["Regular", 409],
    ["Special", 341],
  ]);
});

test("a new settings file works for each app", () => {
  const claude = JSON.parse(addTwiggy("", "claude", URL, "twg_1").file!);
  expect(claude.mcpServers.twiggy).toEqual({
    command: "npx",
    args: ["-y", "mcp-remote", URL, "--header", "Authorization:${AUTH}"],
    env: { AUTH: "Bearer twg_1" },
  });
  const cursor = JSON.parse(addTwiggy("{}", "cursor", URL, "twg_1").file!);
  expect(cursor.mcpServers.twiggy).toEqual({ url: URL, headers: { Authorization: "Bearer twg_1" } });
});

test("other settings and servers are kept, and an old Twiggy entry is replaced", () => {
  const existing = `\uFEFF${JSON.stringify({
    theme: "dark",
    mcpServers: { files: { command: "x" }, twiggy: { command: "old" } },
  })}`;
  const merged = JSON.parse(addTwiggy(existing, "cursor", URL, "new").file!);
  expect(merged.theme).toBe("dark");
  expect(merged.mcpServers.files).toEqual({ command: "x" });
  expect(merged.mcpServers.twiggy.url).toBe(URL);
});

test("a file that cannot be read gives a problem, not a broken file", () => {
  for (const bad of ['{"mcpServers": {', "[]", '"text"', '{"mcpServers": []}']) {
    const { file, problem } = addTwiggy(bad, "claude", URL, "t");
    expect(file).toBeUndefined();
    expect(problem).toBeTruthy();
  }
});
