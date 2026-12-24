"use client";

import { BriefcaseBusiness, House, LocateFixed, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ADDRESS_LABELS, ADDRESS_NAMES, type AddressLabel } from "@/domain/addresses";
import { CITIES, type Point } from "@/domain/geo";
import type { listAddresses } from "@/server/addresses";
import { call } from "./api";
import { Dialog } from "./dialog";
import { useShop } from "./shop";

export type SavedAddress = Awaited<ReturnType<typeof listAddresses>>[number];

export const ADDRESS_ICONS = { home: House, work: BriefcaseBusiness, other: MapPin };

/** Asks the browser where the user is. The reason is shown when it fails. */
export const locate = (onFound: (point: Point) => void, onFailed: (reason: string) => void) => {
  if (!("geolocation" in navigator)) return onFailed("This browser cannot share your location");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => onFound({ lat: coords.latitude, lng: coords.longitude }),
    () => onFailed("Could not get your location"),
  );
};

function AddressForm({
  label,
  saved,
  onSave,
}: {
  label: AddressLabel;
  saved?: SavedAddress;
  onSave: (body: object) => Promise<string | null>;
}) {
  const [point, setPoint] = useState<Point | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNote(await onSave({ city: form.get("city"), address: form.get("address"), ...point }));
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block font-semibold">
        City
        <select className="field" name="city" defaultValue={saved?.city ?? ""} onChange={() => setPoint(null)} required>
          <option value="" disabled>Choose</option>
          {CITIES.map((city) => (
            <option key={city}>{city}</option>
          ))}
        </select>
      </label>
      <label className="block font-semibold">
        Address
        <input className="field" name="address" autoComplete="street-address" defaultValue={saved?.address} minLength={5} maxLength={300} required />
      </label>
      <button
        type="button"
        className="button-quiet"
        onClick={() =>
          locate((found) => {
            setPoint(found);
            setNote("Location added. Save to keep it");
          }, setNote)
        }
      >
        <LocateFixed className="size-4" aria-hidden="true" /> Use my location for better delivery times
      </button>
      {note && <p role="status" className="font-semibold">{note}.</p>}
      <button className="button w-full" disabled={busy}>
        {busy ? "Saving…" : `Save ${ADDRESS_NAMES[label]}`}
      </button>
    </form>
  );
}

/** Home, Work and Other. The chosen one is where the next order goes. */
export function Addresses({ addresses }: { addresses: SavedAddress[] }) {
  const router = useRouter();
  const { refresh } = useShop();
  const [editing, setEditing] = useState<AddressLabel | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  async function change(method: "PUT" | "POST" | "DELETE", url: string, body?: object) {
    const { error } = await call(method, `/api/addresses/${url}`, body);
    if (!error) {
      setEditing(null);
      // The city decides which restaurants and carts still work.
      void refresh();
      router.refresh();
    }
    return error?.message ?? null;
  }

  return (
    <section id="addresses">
      <h2 className="text-xl">Your addresses</h2>
      <p className="mt-1 text-muted">Pick where your next order goes. You can also change it at checkout.</p>
      <ul className="mt-3 divide-y divide-line rounded-2xl border border-line">
        {ADDRESS_LABELS.map((label) => {
          const saved = addresses.find((one) => one.label === label);
          const Icon = ADDRESS_ICONS[label];
          return (
            <li key={label} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3">
              <label className={`flex min-w-0 flex-1 basis-56 items-center gap-3 ${saved ? "cursor-pointer" : ""}`}>
                <input
                  type="radio"
                  name="address-in-use"
                  className="size-4 shrink-0 accent-ink"
                  checked={saved?.in_use ?? false}
                  disabled={!saved}
                  onChange={async () => setProblem(await change("POST", `${label}/use`))}
                />
                <Icon className="size-5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 leading-snug">
                  <span className="block font-semibold">{ADDRESS_NAMES[label]}</span>
                  <span className="block text-base break-words text-muted">
                    {saved ? `${saved.address}, ${saved.city}` : "Not added yet"}
                  </span>
                </span>
              </label>
              <span className="flex gap-4 max-sm:pl-7">
                <button type="button" className="button-quiet" onClick={() => setEditing(label)}>
                  {saved ? "Edit" : "Add"}<span className="sr-only"> {ADDRESS_NAMES[label]}</span>
                </button>
                {saved && !saved.in_use && (
                  <button type="button" className="button-quiet" onClick={async () => setProblem(await change("DELETE", label))}>
                    Remove<span className="sr-only"> {ADDRESS_NAMES[label]}</span>
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {problem && <p role="alert" className="mt-2 text-chilli">{problem}.</p>}
      {editing && (
        <Dialog title={`${ADDRESS_NAMES[editing]} address`} onClose={() => setEditing(null)}>
          <AddressForm
            label={editing}
            saved={addresses.find(({ label }) => label === editing)}
            onSave={(body) => change("PUT", editing, body)}
          />
        </Dialog>
      )}
    </section>
  );
}
