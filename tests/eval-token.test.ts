import { expect, test } from "vitest";
import { POST } from "@/app/api/eval/token/route";
import { GET as getProfile } from "@/app/api/profile/route";
import { DIETS } from "@/domain/food";
import { request } from "./helpers";

const contract = {
  diet: "veg",
  allergens: ["peanut"],
  city: "Bengaluru",
  budget: 500,
};
const create = (body: unknown) => POST(request("POST", { body }));

async function profileFor(token: string) {
  const response = await getProfile(request("GET", { token }));
  expect(response.status).toBe(200);
  return response.json();
}

test.each(DIETS)("creates a user with the %s profile", async (diet) => {
  const response = await create({ ...contract, diet });
  expect(response.status).toBe(200);
  const { token } = await response.json();
  expect((await profileFor(token)).profile).toMatchObject({
    ...contract,
    diet,
  });
});

test("every call creates a fresh user", async () => {
  const [a, b] = await Promise.all([create(contract), create(contract)]);
  const first = await profileFor((await a.json()).token);
  const second = await profileFor((await b.json()).token);
  expect(first.user.id).not.toBe(second.user.id);
});

test("an allergen without dish data is kept and reported", async () => {
  const response = await create({ ...contract, allergens: ["nuts", "Mustard"] });
  const { token, warnings } = await response.json();
  expect(warnings[0]).toContain("mustard");
  expect((await profileFor(token)).profile.allergens).toEqual([
    "peanut",
    "tree_nut",
    "mustard",
  ]);
});

test("budget and allergens are optional", async () => {
  const response = await create({ diet: "jain", city: "bangalore" });
  const { token } = await response.json();
  expect((await profileFor(token)).profile).toMatchObject({
    allergens: [],
    budget: null,
    city: "Bengaluru",
  });
});

test("bad input gets a 400, not a guess", async () => {
  expect((await create({ ...contract, diet: "keto" })).status).toBe(400);
  expect((await create({ ...contract, city: "Atlantis" })).status).toBe(400);
  expect((await create(undefined)).status).toBe(400);
});
