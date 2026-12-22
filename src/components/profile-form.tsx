"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ALLERGENS, type Diet } from "@/domain/food";
import { CITIES, type Point } from "@/domain/geo";
import type { Profile } from "@/server/profiles";
import { send } from "./api";

const DIET_LABELS: Record<Diet, string> = {
  veg: "Vegetarian (no egg)",
  jain: "Jain",
  eggetarian: "Eggetarian (veg and egg)",
  nonveg: "Non-vegetarian",
};

export function ProfileForm({ profile }: { profile: Profile | null }) {
  const [point, setPoint] = useState<Point | null>(profile);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(profile !== null);

  function locate() {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPoint({ lat: coords.latitude, lng: coords.longitude });
        setStatus({ ok: true, text: "Location added. Save to keep it" });
      },
      () => setStatus({ ok: false, text: "Could not get your location" }),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const budget = form.get("budget");
    setBusy(true);
    const problem = await send("PUT", "/api/profile", {
      diet: form.get("diet"),
      allergens: form.getAll("allergens"),
      city: form.get("city"),
      address: form.get("address"),
      budget: budget ? Number(budget) : null,
      ...(point && { lat: point.lat, lng: point.lng }),
    });
    setBusy(false);
    if (!problem) setSaved(true);
    setStatus({ ok: !problem, text: problem ?? "Profile saved" });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-6">
      <label className="block text-sm font-medium">
        Diet
        <select className="field" name="diet" defaultValue={profile?.diet ?? ""} required>
          <option value="" disabled>Choose your diet</option>
          {Object.entries(DIET_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>

      <fieldset>
        <legend className="text-sm font-medium">Allergies</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {ALLERGENS.map((allergen) => (
            <label key={allergen} className="flex items-center gap-2 capitalize">
              <input
                type="checkbox"
                name="allergens"
                value={allergen}
                defaultChecked={profile?.allergens.includes(allergen)}
                className="size-4 accent-green-800"
              />
              {allergen.replace("_", " ")}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block text-sm font-medium">
        City
        <select
          className="field"
          name="city"
          defaultValue={profile?.city ?? ""}
          onChange={() => setPoint(null)}
          required
        >
          <option value="" disabled>Choose your city</option>
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>

      <div>
        <label className="block text-sm font-medium">
          Delivery address
          <textarea className="field" name="address" rows={2} defaultValue={profile?.address} minLength={5} maxLength={300} required />
        </label>
        <button type="button" className="mt-2 text-sm text-green-800 underline" onClick={locate}>
          Use my current location for delivery times
        </button>
      </div>

      <label className="block text-sm font-medium">
        Usual budget per order (₹, optional)
        <input className="field" name="budget" type="number" min={1} max={100000} step={1} defaultValue={profile?.budget ?? ""} />
      </label>

      {status && (
        <p role="status" className={`text-sm ${status.ok ? "text-green-800" : "text-red-700"}`}>
          {status.text}
        </p>
      )}
      <button className="button w-full" disabled={busy}>Save profile</button>
      {saved && (
        <Link href="/chat" className="button-secondary block text-center">
          Order with Genie
        </Link>
      )}
    </form>
  );
}
