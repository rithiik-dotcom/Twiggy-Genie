"use client";

import { useState } from "react";
import type { previewGroup } from "@/server/groups";
import { call } from "./api";
import { Bill } from "./bill";
import { Dialog } from "./dialog";
import { FIRST_CHOICE, PaymentChoice, type PayChoice } from "./payment-choice";

type Preview = Awaited<ReturnType<typeof previewGroup>>;

/** Only the host sees this: the whole bill, then one yes, or two above ₹2,000. */
export function GroupCheckout({ groupId, onOrdered }: { groupId: string; onOrdered: () => Promise<void> }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  /** The id for the second yes, once the server has asked for it. */
  const [secondId, setSecondId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [choice, setChoice] = useState<PayChoice>(FIRST_CHOICE);
  /** Why another way to pay or a voucher did not work. */
  const [payProblem, setPayProblem] = useState<string | null>(null);
  const toPay = preview?.payment?.to_pay ?? preview?.total;
  const [busy, setBusy] = useState(false);

  function close() {
    setPreview(null);
    setSecondId(null);
    setProblem(null);
  }

  const load = (pay: PayChoice) =>
    call<Preview>("POST", `/api/groups/${groupId}/preview`, pay);

  async function check() {
    close();
    setChoice(FIRST_CHOICE);
    setPayProblem(null);
    setBusy(true);
    const { data, error } = await load(FIRST_CHOICE);
    setBusy(false);
    if (data) setPreview(data);
    else setProblem(error.message);
  }

  /** After a refusal the bill on the screen still counts. */
  async function pay(wanted: PayChoice) {
    setBusy(true);
    const { data, error } = await load(wanted);
    setBusy(false);
    setPayProblem(error?.message ?? null);
    if (!data) return;
    setChoice(wanted);
    // Null means the dialog was closed in the meantime.
    setPreview((now) => now && data);
  }

  async function place(id: string) {
    setBusy(true);
    const { error } = await call("POST", `/api/groups/${groupId}/order`, {
      confirmation_id: id,
    });
    if (!error) {
      await onOrdered();
      close();
    } else if (error.code === "second_confirmation_required" && error.confirmation_id) {
      setSecondId(error.confirmation_id);
    } else {
      setPreview(null);
      setProblem(error.message);
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="button w-full" disabled={busy} onClick={() => void check()}>
        Check the group order
      </button>
      {problem && (
        <Dialog title="Not ordered yet" onClose={close}>
          <p role="alert" className="text-muted">{problem}.</p>
          <button type="button" className="button mt-6 w-full" onClick={() => void check()}>
            Check the order again
          </button>
        </Dialog>
      )}
      {preview && (
        <Dialog
          key={secondId}
          title={secondId ? `Spend ₹${toPay}?` : "Check the group order"}
          onClose={close}
        >
          {secondId ? (
            <p className="text-muted">
              Nothing is ordered yet. Orders above ₹2,000 need a second yes.
            </p>
          ) : (
            <>
              <p className="mb-3 font-semibold">{preview.restaurant.name}</p>
              <Bill {...preview} warnings={[]} />
              {preview.split !== "host" && (
                <div className="mt-5 border-t border-line pt-4 text-base">
                  <p className="font-semibold">
                    {preview.split === "equal" ? "Split equally" : "Each pays for their own dishes"}
                  </p>
                  <ul className="mt-1">
                    {preview.shares.map(({ member_id, name, share }) => (
                      <li key={member_id ?? "host"} className="flex justify-between gap-4">
                        <span>{member_id ? name : `${name} (you)`}</span>
                        <span className="tabular-nums">₹{share}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1 text-muted">You pay the whole bill now, and your friends pay you back.</p>
                </div>
              )}
              <PaymentChoice choice={choice} total={preview.total} busy={busy} problem={payProblem} onChange={(wanted) => void pay(wanted)} />
            </>
          )}
          <button
            type="button"
            className="button mt-6 w-full"
            disabled={busy}
            onClick={() => void place(secondId ?? preview.confirmation_id)}
          >
            {busy ? "Placing the order…" : secondId ? "Yes, order it" : `Place order, ₹${toPay}`}
          </button>
        </Dialog>
      )}
    </>
  );
}
