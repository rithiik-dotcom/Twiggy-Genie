"use client";

import Link from "next/link";
import { useState } from "react";
import type { listSchedules } from "@/server/schedules";
import { call } from "./api";
import { Genie } from "./art/genie";
import { SchedulePlan } from "./schedule-card";

type Listed = Awaited<ReturnType<typeof listSchedules>>;
type Schedule = Listed["schedules"][number];
type Action = "pause" | "resume" | "skip_next" | "cancel";

const moment = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

function stateText({ status, next_order_at }: Schedule) {
  if (status === "paused") return "Paused";
  if (status === "ended" || !next_order_at) return "Finished";
  return `Next: ${moment.format(new Date(next_order_at))}`;
}

function ScheduleItem({
  schedule,
  onChange,
}: {
  schedule: Schedule;
  onChange: (action: Action) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { status, repeats, recent_runs } = schedule;

  async function change(action: Action) {
    setBusy(true);
    setProblem(await onChange(action));
    setBusy(false);
    setAsking(false);
  }

  return (
    <li className="card rise-in p-5">
      <p className={`mb-3 w-fit rounded-full px-3 pt-1 pb-0.5 text-base font-semibold ${status === "active" ? "bg-leaf-soft text-leaf" : "bg-surface text-muted"}`}>
        {stateText(schedule)}
      </p>
      <SchedulePlan {...schedule} />
      {recent_runs.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-line pt-3 text-base" aria-label="What happened before">
          {recent_runs.map((run) => (
            <li key={run.planned_for}>
              <span className="font-semibold">{moment.format(new Date(run.planned_for))}:</span>{" "}
              {run.problem ? (
                <span className="text-chilli">Nothing ordered. {run.problem}</span>
              ) : (
                <Link href="/orders" className="text-leaf underline underline-offset-2">ordered</Link>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-5">
        {asking ? (
          <>
            <span className="font-semibold">Cancel this schedule?</span>
            <button type="button" className="button-quiet" disabled={busy} onClick={() => change("cancel")}>
              Yes, cancel it
            </button>
            <button type="button" className="button-quiet" onClick={() => setAsking(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            {status === "active" && repeats && (
              <button type="button" className="button-quiet" disabled={busy} onClick={() => change("skip_next")}>
                Skip the next one
              </button>
            )}
            {status === "active" && (
              <button type="button" className="button-quiet" disabled={busy} onClick={() => change("pause")}>
                Pause
              </button>
            )}
            {status === "paused" && (
              <button type="button" className="button-quiet" disabled={busy} onClick={() => change("resume")}>
                Start again
              </button>
            )}
            {status === "ended" ? (
              <button type="button" className="button-quiet" disabled={busy} onClick={() => change("cancel")}>
                Remove from the list
              </button>
            ) : (
              <button type="button" className="button-quiet" onClick={() => setAsking(true)}>
                Cancel schedule
              </button>
            )}
          </>
        )}
      </div>
      {problem && <p role="alert" className="text-chilli">{problem}.</p>}
    </li>
  );
}

export function ScheduleList({ schedules: first }: { schedules: Schedule[] }) {
  const [schedules, setSchedules] = useState(first);

  if (schedules.length === 0) {
    return (
      <div className="rise-in mt-8 flex flex-col items-center rounded-3xl bg-surface px-6 py-10 text-center">
        <Genie mood="wave" className="w-36" />
        <h2 className="mt-5 text-2xl">No planned orders yet</h2>
        <p className="mt-2 max-w-md text-muted">
          Tell Genie “my usual every day at 8 AM”, or choose “Order later or
          every day” when you check out.
        </p>
        <Link href="/chat" className="button mt-5">
          Ask Genie
        </Link>
      </div>
    );
  }
  return (
    <ul className="mt-6 space-y-4">
      {schedules.map((schedule) => (
        <ScheduleItem
          key={schedule.schedule_id}
          schedule={schedule}
          onChange={async (action) => {
            const { data, error } = await call<Listed>("PATCH", `/api/schedules/${schedule.schedule_id}`, { action });
            if (data) setSchedules(data.schedules);
            return error?.message ?? null;
          }}
        />
      ))}
    </ul>
  );
}
