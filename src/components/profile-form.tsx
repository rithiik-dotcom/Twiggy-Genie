"use client";

import { LocateFixed } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { withAsk } from "@/domain/ask";
import { ALLERGENS, DIETS, type Diet } from "@/domain/food";
import { CITIES, type Point } from "@/domain/geo";
import type { Profile } from "@/server/profiles";
import { locate } from "./addresses";
import { call } from "./api";
import { DishArt } from "./art/dish-art";
import { allergenName } from "./food-marks";
import { nth } from "./motion/text";
import { useShop } from "./shop";

const DIET_CHOICES: Record<Diet, { label: string; hint: string; dish: string }> = {
  veg: { label: "Vegetarian", hint: "No egg", dish: "Paneer Butter Masala" },
  jain: { label: "Jain", hint: "Jain-friendly dishes only", dish: "Idli Sambar" },
  eggetarian: { label: "Eggetarian", hint: "Veg and egg", dish: "Egg Biryani" },
  nonveg: { label: "Non-vegetarian", hint: "Everything", dish: "Butter Chicken" },
};

export function ProfileForm({ profile, ask }: { profile: Profile | null; ask: string }) {
  const router = useRouter();
  const { refresh } = useShop();
  const [point, setPoint] = useState<Point | null>(null);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const budget = form.get("budget");
    setBusy(true);
    const { error } = await call("PUT", "/api/profile", {
      diet: form.get("diet"),
      allergens: form.getAll("allergens"),
      budget: budget ? Number(budget) : null,
      // Later changes to the address are made in the list of addresses.
      ...(profile
        ? { city: profile.city, address: profile.address, lat: profile.lat, lng: profile.lng }
        : { city: form.get("city"), address: form.get("address"), ...point }),
    });
    setBusy(false);
    setStatus({ ok: !error, text: error?.message ?? "Saved" });
    if (error) return;
    if (profile) void refresh();
    else router.push(withAsk("/chat", ask));
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-8">
      <fieldset>
        <legend className="text-xl font-bold">What do you eat?</legend>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {DIETS.map((diet, i) => {
            const { label, hint, dish } = DIET_CHOICES[diet];
            return (
              <label
                key={diet}
                style={nth(i + 3)}
                className="deal-in group cursor-pointer overflow-hidden rounded-2xl border-2 border-line leading-snug transition-[border-color,background-color,scale] has-checked:scale-[1.03] hover:border-ink/50 has-checked:border-ink has-checked:bg-turmeric-soft has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
              >
                <DishArt name={dish} className="h-20 w-full" />
                <span className="block px-3 pt-2.5 pb-2">
                  <span className="flex items-center gap-2 font-semibold">
                    <input type="radio" name="diet" value={diet} defaultChecked={profile?.diet === diet} required className="size-4 shrink-0 accent-ink" />
                    {label}
                  </span>
                  <span className="block text-base text-muted">{hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-xl font-bold">Anything you are allergic to?</legend>
        <p className="mt-1 text-muted">Dishes with these can never be added to your cart.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {ALLERGENS.map((allergen, i) => (
            <label key={allergen} className="choice deal-in capitalize" style={nth(i + 5)}>
              <input
                type="checkbox"
                name="allergens"
                value={allergen}
                defaultChecked={profile?.allergens.includes(allergen)}
                className="size-4 accent-turmeric"
              />
              {allergenName(allergen)}
            </label>
          ))}
        </div>
      </fieldset>

      {!profile && (
        <fieldset>
          <legend className="text-xl font-bold">Where should it go?</legend>
          <div className="mt-3 grid gap-4 sm:grid-cols-[13rem_1fr]">
            <label className="block font-semibold">
              City
              <select className="field" name="city" defaultValue="" onChange={() => setPoint(null)} required>
                <option value="" disabled>Choose</option>
                {CITIES.map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
            </label>
            <label className="block font-semibold">
              Address
              <input className="field" name="address" autoComplete="street-address" minLength={5} maxLength={300} required />
            </label>
          </div>
          <button type="button" className="button-quiet mt-1" onClick={() =>
              locate(
                (found) => {
                  setPoint(found);
                  setStatus({ ok: true, text: "Location added. Save to keep it" });
                },
                (text) => setStatus({ ok: false, text }),
              )
            }>
            <LocateFixed className="size-4" aria-hidden="true" /> Use my location for better delivery times
          </button>
        </fieldset>
      )}

      <label className="block text-xl font-bold">
        Usual budget for one order
        <span className="block text-[17px] font-normal text-muted">Optional. Genie warns you when a cart goes over it.</span>
        <span className="relative mt-3 block max-w-52">
          <span aria-hidden="true" className="absolute top-3 left-4 text-[17px] font-normal">₹</span>
          <input className="field mt-0 pl-9" name="budget" type="number" inputMode="numeric" min={1} max={100000} step={1} defaultValue={profile?.budget ?? ""} />
        </span>
      </label>

      <div className="flex flex-wrap items-center gap-4">
        <button className="button max-sm:w-full" disabled={busy}>
          {busy ? "Saving…" : profile ? "Save changes" : "Save and start ordering"}
        </button>
        {status && (
          <p role="status" className={`font-semibold ${status.ok ? "text-leaf" : "text-chilli"}`}>
            {status.text}
          </p>
        )}
      </div>
    </form>
  );
}
