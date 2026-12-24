"use client";

import { Plus, Wallet as WalletIcon } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { TOP_UPS } from "@/domain/wallet";
import type { Wallet } from "@/server/wallet";
import { call } from "./api";
import { Digits, nth } from "./motion/text";
import { VoucherCode, voucherRules } from "./voucher";

type Entry = Wallet["entries"][number];

const when = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});
const KIND_NAMES: Record<Entry["kind"], string> = {
  added: "Added",
  paid: "Paid",
  refund: "Refund",
  cancelled: "Money back",
};

/** Coins that jump out of the card when money comes in. */
const COINS = Array.from({ length: 12 }, (_, i) => ({
  x: (i - 5.5) * 1.4,
  y: -(3 + ((i * 5) % 4)),
}));

function Entries({ entries, showKind = false }: { entries: Entry[]; showKind?: boolean }) {
  return (
    <ul className="mt-2 divide-y divide-line">
      {entries.map((entry, i) => (
        <li key={`${entry.at}-${entry.order_id}-${entry.kind}`} style={nth(Math.min(i, 8))} className="rise-in flex items-start justify-between gap-4 py-3 leading-snug">
          <span className="min-w-0">
            <span className="block font-semibold break-words">
              {showKind && entry.kind !== "added" && `${KIND_NAMES[entry.kind]}: `}
              {entry.note}
            </span>
            <span className="block text-base text-muted">{when.format(new Date(entry.at))}</span>
          </span>
          <span className={`shrink-0 font-bold tabular-nums ${entry.amount < 0 ? "" : "text-leaf"}`}>
            {entry.amount < 0 ? "−" : "+"}₹{Math.abs(entry.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function WalletView({ initial }: { initial: Wallet }) {
  const [wallet, setWallet] = useState(initial);
  const [added, setAdded] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Money back for a cancelled order is a refund too.
  const refunds = wallet.entries.filter(({ kind }) => kind === "refund" || kind === "cancelled");

  async function add(amount: number) {
    setBusy(true);
    setProblem(null);
    const { data, error } = await call<Wallet>("POST", "/api/wallet", { amount });
    setBusy(false);
    if (!data) return setProblem(error.message);
    setWallet(data);
    setAdded((times) => times + 1);
  }

  return (
    <>
      <section className="rise-in relative mt-6 rounded-3xl bg-brand p-6 shadow-card sm:p-8">
        <p className="flex items-center gap-2 font-semibold">
          <WalletIcon key={added} className={`size-5 ${added ? "animate-pop" : ""}`} aria-hidden="true" /> Balance
        </p>
        <p className="mt-1 text-5xl font-bold tabular-nums" role="status">
          <Digits text={`₹${wallet.balance}`} />
        </p>
        {added > 0 && (
          <span key={added} aria-hidden="true">
            {COINS.map(({ x, y }, i) => (
              <span
                key={i}
                className="confetti absolute top-16 left-24 size-4 rounded-full border-2 border-ink/20 bg-accent"
                style={{ ...nth(i), "--x": `${x}rem`, "--y": `${y}rem` } as CSSProperties}
              />
            ))}
          </span>
        )}
        <p className="mt-5 font-semibold">Add demo money</p>
        <div className="mt-2 grid grid-cols-3 gap-2 sm:max-w-sm">
          {TOP_UPS.map((amount) => (
            <button key={amount} type="button" className="button-secondary px-2" disabled={busy} onClick={() => void add(amount)}>
              <Plus className="size-4" aria-hidden="true" />₹{amount}
            </button>
          ))}
        </div>
        {problem && <p role="alert" className="mt-3 font-semibold">{problem}.</p>}
        <p className="mt-3 text-base">This is a demo. No real money is added or taken.</p>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl">My refunds</h2>
        {refunds.length > 0 ? (
          <Entries entries={refunds} />
        ) : (
          <p className="mt-1 text-muted">
            Nothing yet. If a dish is missing or wrong, tell Genie, and the refund comes here.
          </p>
        )}
      </section>

      <section className="mt-10">
        <h2 className="text-2xl">Vouchers and payment offers</h2>
        <p className="mt-1 text-muted">Pick one at checkout, or tell Genie the code. Each works once.</p>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {wallet.vouchers.map((voucher, i) => (
            <li key={voucher.code} style={nth(i)} className={`card deal-in p-4 leading-snug ${voucher.used ? "text-muted" : ""}`}>
              <VoucherCode code={voucher.code} />
              <p className="mt-3 font-bold">{voucher.title}</p>
              <p className="text-base text-muted">{voucher.used ? "Already used" : voucherRules(voucher)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl">All payments</h2>
        {wallet.entries.length > 0 ? (
          <Entries entries={wallet.entries} showKind />
        ) : (
          <p className="mt-1 text-muted">Nothing yet.</p>
        )}
      </section>
    </>
  );
}
