"use client";

import { Share2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { OrderStatus } from "@/domain/order-status";
import { SPLITS, type Split } from "@/domain/split";
import type { menuFor } from "@/server/catalogue";
import type { viewGroup } from "@/server/groups";
import { call } from "./api";
import { CopyButton } from "./copy-button";
import { Dialog } from "./dialog";
import { GroupCheckout } from "./group-checkout";
import { GroupJoin, type Guess } from "./group-join";
import { Menu } from "./menu-list";
import { ShopContext, type Cart } from "./shop";

export type Group = Awaited<ReturnType<typeof viewGroup>>;
type Dishes = Awaited<ReturnType<typeof menuFor>>["dishes"];

/** Friends see each other's dishes this often. */
const REFRESH_MS = 4000;

const STATUS_TEXT: Record<OrderStatus, string> = {
  PLACED: "The order was sent to the restaurant",
  ACCEPTED: "The restaurant accepted the order",
  PREPARING: "The food is being cooked",
  OUT_FOR_DELIVERY: "The food is on its way",
  DELIVERED: "The food was delivered",
  CANCELLED: "The order was cancelled",
};

const never = () => () => undefined;

function ShareLink({ group }: { group: Group }) {
  // Only the browser knows the address it is on.
  const origin = useSyncExternalStore(never, () => location.origin, () => "");
  const link = `${origin}/group/${group.group_id}`;
  const share = () =>
    navigator
      .share({ title: "Group order", text: `Add your dishes to our order from ${group.restaurant.name}`, url: link })
      .catch(() => undefined);
  return (
    <div className="mt-4">
      <p className="font-semibold">Send this link to your friends</p>
      <p className="mt-1 rounded-xl bg-surface px-3 pt-2.5 pb-2 text-base break-all select-all">
        {link}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <CopyButton text={link} label="Copy link" />
        <button type="button" className="button-secondary sm:hidden" onClick={() => void share()}>
          <Share2 className="size-4" aria-hidden="true" /> Share
        </button>
      </div>
      <p className="mt-2 text-base text-muted">
        Anyone with the link can join, up to 10 people. It closes after 3 hours.
      </p>
    </div>
  );
}

function People({ group, onRemove }: { group: Group; onRemove: (id: string) => void }) {
  return (
    <ul className="mt-5 divide-y divide-line border-y border-line" aria-label="Who is in the order">
      {group.people.map(({ member_id, name, is_host, is_you, items, total, share, has_paid }) => (
        <li key={member_id ?? "host"} className="py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 font-semibold break-words">
              {name}
              <span className="font-normal text-muted">
                {is_you ? " (you)" : ""}
                {is_host ? ", will place the order" : ""}
              </span>
            </p>
            <span className="flex shrink-0 items-center gap-1 tabular-nums">
              ₹{total}
              {group.you?.is_host && member_id && group.status === "open" && (
                <button type="button" aria-label={`Remove ${name}`} onClick={() => onRemove(member_id)} className="grid size-9 place-items-center rounded-full hover:bg-surface">
                  <X className="size-4" />
                </button>
              )}
            </span>
          </div>
          {items.length === 0 ? (
            <p className="text-base text-muted">No dishes yet</p>
          ) : (
            <ul className="text-base text-muted">
              {items.map(({ dish_id, name: dish, quantity, line_total }) => (
                <li key={dish_id} className="flex justify-between gap-3">
                  <span>{quantity} × {dish}</span>
                  <span className="tabular-nums">₹{line_total}</span>
                </li>
              ))}
            </ul>
          )}
          {group.split !== "host" && share > 0 && group.order?.status !== "CANCELLED" && (
            <p className="flex justify-between gap-3 text-base font-semibold">
              <span>
                {is_you ? "You pay" : "Pays"}
                {group.status === "ordered" && !is_host && (
                  <span className={has_paid ? "text-leaf" : "font-normal text-muted"}>
                    {has_paid ? ", paid" : ", not paid yet"}
                  </span>
                )}
              </span>
              <span className="tabular-nums">₹{share}</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

const SPLIT_CHOICES: Record<Split, { label: string; hint: string }> = {
  host: { label: "I pay for all", hint: "Nobody owes you anything" },
  own: { label: "Each their own", hint: "Everyone pays for their dishes" },
  equal: { label: "Split equally", hint: "The same for everyone who eats" },
};

function SplitChoice({ split, onChange }: { split: Split; onChange: (split: Split) => void }) {
  return (
    <fieldset className="mb-4">
      <legend className="font-semibold">Who pays?</legend>
      <div className="mt-2 space-y-2">
        {SPLITS.map((one) => (
          <label key={one} className="choice w-full leading-snug">
            <input type="radio" name="split" className="size-4 shrink-0 accent-accent" checked={split === one} onChange={() => onChange(one)} />
            <span>
              <span className="font-semibold">{SPLIT_CHOICES[one].label}</span>
              <span className="block text-base">{SPLIT_CHOICES[one].hint}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-base text-muted">
        {split !== "host" && "You pay the restaurant, and your friends pay you back. "}
        This is a demo, so no real money moves.
      </p>
    </fieldset>
  );
}

/** Before the order it can still change, and after it a friend can say "paid". */
function YourShare({ group, onPaid }: { group: Group; onPaid: () => void }) {
  const mine = group.people.find(({ is_you }) => is_you);
  if (!mine || mine.is_host || group.status === "closed") return null;
  if (group.order?.status === "CANCELLED") return null;
  const how = {
    host: `${group.host_name} pays for everyone.`,
    own: "Everyone pays for their own dishes.",
    equal: "The bill is split equally between everyone who eats.",
  }[group.split];
  return (
    <div className="mb-4 rounded-xl border border-line px-4 pt-3 pb-3">
      <p className="flex justify-between text-lg font-bold">
        <span>Your share</span>
        <span className="tabular-nums">₹{mine.share}</span>
      </p>
      <p className="text-base text-muted">{how}</p>
      {group.status === "ordered" && mine.share > 0 &&
        (mine.has_paid ? (
          <p role="status" className="mt-1 font-semibold text-leaf">Marked as paid</p>
        ) : (
          <>
            <button type="button" className="button mt-3 w-full" onClick={onPaid}>
              I paid {group.host_name} ₹{mine.share}
            </button>
            <p className="mt-2 text-base text-muted">This is a demo, so no real money moves.</p>
          </>
        ))}
    </div>
  );
}

export function GroupOrder({
  initial,
  dishes,
  guess,
}: {
  initial: Group;
  /** The menu with this person's food rules. Null until they have joined. */
  dishes: Dishes | null;
  guess: Guess;
}) {
  const router = useRouter();
  const [group, setGroup] = useState(initial);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const url = `/api/groups/${group.group_id}`;
  const { you, status, order } = group;

  const refresh = useCallback(async () => {
    const { data } = await call<Group>("GET", url);
    if (data) setGroup(data);
  }, [url]);

  const moving =
    status === "open" ||
    (order !== null && order.status !== "DELIVERED" && order.status !== "CANCELLED");
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [moving, refresh]);

  const send = useCallback(async (method: "PUT" | "POST" | "DELETE", path: string, body?: object) => {
    const { data, error } = await call<Group>(method, `${url}${path}`, body);
    if (data) setGroup(data);
    else setProblem(error.message);
  }, [url]);

  // The menu works with "the cart", so it gets this person's part of the group.
  const mine = group.people.find(({ is_you }) => is_you);
  const shop = useMemo(() => {
    const setQuantity = async (dish_id: string, quantity: number) => {
      setPending((old) => new Set(old).add(dish_id));
      await send("PUT", "/dishes", { dish_id, quantity });
      setPending((old) => new Set([...old].filter((id) => id !== dish_id)));
    };
    const cart: Cart = {
      restaurant: group.restaurant,
      items: (mine?.items ?? []).map((item) => ({ ...item, problem: null })),
      total: mine?.total ?? 0,
      eta_minutes: null,
      budget: null,
      warnings: [],
    };
    return {
      cart,
      orders: null,
      failed: false,
      pending,
      refresh,
      onStatusChange: () => () => undefined,
      add: (dishId: string) => setQuantity(dishId, 1),
      setQuantity,
    };
  }, [group.restaurant, mine, pending, refresh, send]);

  if (!you) {
    if (status === "open") {
      return (
        <GroupJoin
          group={group}
          guess={guess}
          onJoined={(joined) => {
            setGroup(joined);
            router.refresh();
          }}
        />
      );
    }
    return (
      <main className="mx-auto max-w-xl flex-1 px-4 py-12 text-center">
        <h1 className="text-3xl">This group order is closed</h1>
        <p className="mt-2 text-muted">Ask {group.host_name} to start a new one.</p>
        <Link href="/" className="button mt-6">Go to Twiggy Genie</Link>
      </main>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col lg:flex-row-reverse lg:gap-10 lg:px-8">
      <aside
        className={
          status === "open"
            ? "px-4 pt-6 lg:sticky lg:top-0 lg:max-h-dvh lg:w-96 lg:shrink-0 lg:overflow-y-auto lg:px-0 lg:pb-8"
            : "mx-auto w-full max-w-xl px-4 py-6"
        }
      >
        <h1 className="text-3xl leading-tight">
          {you.is_host ? "Your group order" : `${group.host_name}'s group order`}
        </h1>
        <p className="mt-1 text-muted">{group.restaurant.name}</p>
        {order && (
          <p role="status" className="mt-4 rounded-xl bg-leaf-soft px-4 pt-3 pb-2 font-semibold text-leaf">
            {STATUS_TEXT[order.status]}
            {order.minutes_left !== null && `, about ${order.minutes_left} minutes left`}.
          </p>
        )}
        {status === "closed" && (
          <p role="status" className="mt-4 rounded-xl bg-brand-soft px-4 pt-3 pb-2 font-semibold">
            This group order is closed, and nothing was ordered.
          </p>
        )}
        {status === "open" && you.is_host && <ShareLink group={group} />}
        <div data-cart>
          <People group={group} onRemove={(id) => void send("DELETE", `/members/${id}`)} />
          <p className="flex justify-between py-3 text-lg font-bold">
            <span>Total</span>
            <span className="tabular-nums">₹{(group.total ?? 0) - group.discount}</span>
          </p>
          {group.discount > 0 && (
            <p className="-mt-3 pb-3 text-base text-leaf">After ₹{group.discount} off with a voucher</p>
          )}
        </div>
        <YourShare group={group} onPaid={() => void send("POST", "/paid")} />
        {status === "open" && !you.is_host && (
          <p className="rounded-xl bg-brand-soft px-4 pt-3 pb-2 text-base">
            Add your dishes below. {group.host_name} places the order when everybody is ready.
          </p>
        )}
        {status === "open" && you.is_host && (
          <>
            <SplitChoice split={group.split} onChange={(split) => void send("PUT", "/split", { split })} />
            <GroupCheckout groupId={group.group_id} onOrdered={refresh} />
            <div className="mt-1 text-center">
              {asking ? (
                <>
                  <button type="button" className="button-quiet mr-5" onClick={() => void send("POST", "/close")}>
                    Yes, close it
                  </button>
                  <button type="button" className="button-quiet" onClick={() => setAsking(false)}>
                    Keep it open
                  </button>
                </>
              ) : (
                <button type="button" className="button-quiet" onClick={() => setAsking(true)}>
                  Close without ordering
                </button>
              )}
            </div>
          </>
        )}
        {status === "ordered" && you.is_host && (
          <Link href="/orders" className="button w-full">Track your order</Link>
        )}
      </aside>

      {status === "open" && (
        <main className="min-w-0 flex-1 px-4 pb-16 lg:px-0">
          {dishes ? (
            <ShopContext value={shop}>
              <Menu dishes={dishes} canOrder />
            </ShopContext>
          ) : (
            <p className="mt-8 text-muted" role="status">Loading the menu…</p>
          )}
        </main>
      )}

      {problem && (
        <Dialog title="That did not work" onClose={() => setProblem(null)}>
          <p className="text-muted">{problem}.</p>
          <button type="button" className="button mt-6 w-full" onClick={() => setProblem(null)}>OK</button>
        </Dialog>
      )}
    </div>
  );
}
