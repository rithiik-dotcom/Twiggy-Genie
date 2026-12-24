"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { DAY_KEYS, DAY_NAMES, indiaDate, WINDOW_MINUTES, type DayKey } from "@/domain/schedule";
import { call } from "./api";
import { SchedulePlan } from "./schedule-card";
import { useShop } from "./shop";
import type { ToolOutputs } from "./tool-trace";

type Plan = ToolOutputs["preview_schedule"];
const REPEATS = { once: "Once", daily: "Every day", days: "Chosen days" };
const DAY_MS = 24 * 60 * 60_000;
/** The highest price one plan can have. */
const MOST = 2000;

/** Plans the cart for later: first the details, then one yes to the exact plan. */
export function ScheduleForm({ total, onClose }: { total: number; onClose: () => void }) {
  const { refresh } = useShop();
  const [repeat, setRepeat] = useState<keyof typeof REPEATS>("once");
  const [dates] = useState(() => {
    const now = Date.now();
    return {
      first: indiaDate(new Date(now)),
      tomorrow: indiaDate(new Date(now + DAY_MS)),
      last: indiaDate(new Date(now + 30 * DAY_MS)),
    };
  });
  const [plan, setPlan] = useState<Plan | null>(null);
  const [started, setStarted] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const days = repeat === "daily" ? [...DAY_KEYS] : (form.getAll("days") as DayKey[]);
    if (repeat === "days" && days.length === 0) return setProblem("Choose at least one day");
    setBusy(true);
    const { data, error } = await call<Plan>("POST", "/api/schedules/preview", {
      time: form.get("time"),
      max_total: Number(form.get("max_total")),
      ...(repeat === "once" ? { date: form.get("date") } : { days }),
    });
    setBusy(false);
    setProblem(error?.message ?? null);
    if (data) setPlan(data);
  }

  async function approve(id: string) {
    setBusy(true);
    const { error } = await call("POST", "/api/schedules", { confirmation_id: id });
    await refresh();
    setBusy(false);
    setProblem(error?.message ?? null);
    if (error) setPlan(null);
    else setStarted(true);
  }

  const alert = problem && <p role="alert" className="mt-4 text-chilli">{problem}.</p>;

  if (started && plan) {
    return (
      <div role="status">
        <SchedulePlan {...plan} />
        <p className="mt-4 rounded-xl bg-leaf-soft px-4 pt-3 pb-2 font-semibold text-leaf">
          Scheduled. You can pause, skip or cancel it at any time.
        </p>
        <Link href="/orders/schedules" className="button mt-5 w-full" onClick={onClose}>
          See my schedules
        </Link>
      </div>
    );
  }
  if (plan) {
    return (
      <>
        <SchedulePlan {...plan} />
        <p className="mt-4 rounded-xl bg-brand-soft px-3 pt-2.5 pb-2 text-base">
          Say yes once and Twiggy orders this by itself. Each time it checks the
          restaurant, your food rules and the price first. If something is wrong,
          it orders nothing and tells you why.
        </p>
        {alert}
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button type="button" className="button-secondary" onClick={() => setPlan(null)}>
            Change it
          </button>
          <button type="button" className="button" disabled={busy} onClick={() => void approve(plan.confirmation_id)}>
            Yes, schedule it
          </button>
        </div>
      </>
    );
  }
  return (
    <form onSubmit={preview} className="space-y-5">
      <fieldset>
        <legend className="font-semibold">How often?</legend>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {Object.entries(REPEATS).map(([key, name]) => (
            <label key={key} className="choice justify-center px-2 text-center text-base leading-tight">
              <input
                type="radio"
                name="repeat"
                className="sr-only"
                checked={repeat === key}
                onChange={() => setRepeat(key as keyof typeof REPEATS)}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>
      {repeat === "days" && (
        <fieldset>
          <legend className="font-semibold">Which days?</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {DAY_KEYS.map((key, i) => (
              <label key={key} className="choice px-3 text-base">
                <input type="checkbox" name="days" value={key} className="sr-only" />
                <span aria-hidden="true">{DAY_NAMES[i].slice(0, 3)}</span>
                <span className="sr-only">{DAY_NAMES[i]}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className={repeat === "once" ? "grid grid-cols-2 gap-3" : ""}>
        {repeat === "once" && (
          <label className="block font-semibold">
            Date
            <input className="field" type="date" name="date" min={dates.first} max={dates.last} defaultValue={dates.tomorrow} required />
          </label>
        )}
        <label className="block font-semibold">
          Time in India
          <input className="field" type="time" name="time" defaultValue="08:00" required />
        </label>
      </div>
      <p className="text-base text-muted">
        The order is placed within {WINDOW_MINUTES} minutes after this time. Delivery comes on top.
      </p>
      <label className="block font-semibold">
        Never order above
        <span className="relative block max-w-48">
          <span aria-hidden="true" className="absolute top-3 left-4 text-[17px] font-normal">₹</span>
          <input className="field pl-9" type="number" name="max_total" inputMode="numeric" min={total} max={MOST} defaultValue={Math.min(MOST, Math.ceil((total + 1) / 50) * 50)} required />
        </span>
      </label>
      {alert}
      <button className="button w-full" disabled={busy}>
        {busy ? "Checking…" : "Check the plan"}
      </button>
    </form>
  );
}
