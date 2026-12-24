"use client";

import { useState, type FormEvent } from "react";
import { ALLERGENS, DIET_NAMES, DIETS, type Diet } from "@/domain/food";
import { call } from "./api";
import { Genie } from "./art/genie";
import { allergenName } from "./food-marks";
import type { Group } from "./group-order";

export type Guess = { name: string; diet: Diet | null; allergens: string[] };

/** A name and the food rules. That is all a friend needs to join. */
export function GroupJoin({
  group,
  guess,
  onJoined,
}: {
  group: Group;
  guess: Guess;
  onJoined: (group: Group) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    const { data, error } = await call<Group>("POST", `/api/groups/${group.group_id}/join`, {
      name: form.get("name"),
      diet: form.get("diet"),
      allergens: form.getAll("allergens"),
    });
    setBusy(false);
    if (data) onJoined(data);
    else setProblem(error.message);
  }

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8">
      <div className="flex items-center gap-4">
        <Genie mood="wave" className="w-24 shrink-0" />
        <div>
          <h1 className="text-3xl leading-tight">{group.host_name} is ordering from {group.restaurant.name}</h1>
          <p className="mt-1 text-muted">Add your dishes to the same order. You need no account.</p>
        </div>
      </div>
      <form onSubmit={join} className="mt-8 space-y-7">
        <label className="block text-xl font-bold">
          Your name
          <input className="field font-normal" name="name" autoComplete="given-name" maxLength={40} defaultValue={guess.name} required />
        </label>
        <fieldset>
          <legend className="text-xl font-bold">What do you eat?</legend>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {DIETS.map((diet) => (
              <label key={diet} className="choice">
                <input type="radio" name="diet" value={diet} defaultChecked={guess.diet === diet} required className="size-4 accent-accent" />
                {DIET_NAMES[diet]}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="text-xl font-bold">Anything you are allergic to?</legend>
          <div className="mt-3 flex flex-wrap gap-2">
            {ALLERGENS.map((allergen) => (
              <label key={allergen} className="choice capitalize">
                <input type="checkbox" name="allergens" value={allergen} defaultChecked={guess.allergens.includes(allergen)} className="size-4 accent-accent" />
                {allergenName(allergen)}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-base text-muted">
          The others see your name and your dishes, but not your diet or
          allergies. Everything about the group is deleted after a day.
        </p>
        {problem && <p role="alert" className="text-chilli">{problem}.</p>}
        <button className="button w-full" disabled={busy}>
          {busy ? "Joining…" : "Join and see the menu"}
        </button>
      </form>
    </main>
  );
}
