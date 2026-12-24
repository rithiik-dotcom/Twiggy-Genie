"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { call } from "./api";
import { useConversation } from "./conversation";
import { Dialog } from "./dialog";

type Result = { ok: boolean; text: string };

function Status({ result }: { result: Result | null }) {
  return result && (
    <p role="status" className={`font-semibold ${result.ok ? "text-leaf" : "text-chilli"}`}>
      {result.text}.
    </p>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-2xl">{title}</h2>
      {note && <p className="mt-1 text-muted">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function PasswordField({ label, name, isNew = false }: { label: string; name: string; isNew?: boolean }) {
  return (
    <label className="block font-semibold">
      {label}
      <input
        className="field"
        name={name}
        type="password"
        autoComplete={isNew ? "new-password" : "current-password"}
        minLength={isNew ? 8 : undefined}
        maxLength={128}
        required
      />
      {isNew && <span className="mt-1.5 block text-base font-normal text-muted">At least 8 characters</span>}
    </label>
  );
}

/** Guests have no name, email or password of their own to change. */
export function AccountSettings({ name, email }: { name: string; email: string | null }) {
  const router = useRouter();
  const { clear } = useConversation();
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Record<string, Result>>({});
  const [deleting, setDeleting] = useState(false);
  const isGuest = email === null;

  /** Runs one change and shows its result beside the button that started it. */
  async function run(section: string, done: string, request: () => ReturnType<typeof call>) {
    setBusy(true);
    const { error } = await request();
    setBusy(false);
    setResults((old) => ({ ...old, [section]: { ok: !error, text: error?.message ?? done } }));
    return !error;
  }

  const submit =
    (section: string, done: string, request: (values: Record<string, FormDataEntryValue>) => ReturnType<typeof call>) =>
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      if (!(await run(section, done, () => request(Object.fromEntries(new FormData(form)))))) return;
      if (section === "password") form.reset();
      if (section === "delete") {
        clear();
        router.push("/");
      }
      router.refresh();
    };

  return (
    <div className="space-y-6">
      {!isGuest && (
        <>
          <Section title="Name" note={email}>
            <form onSubmit={submit("name", "Saved", (values) => call("PATCH", "/api/account", values))} className="space-y-4">
              <label className="block font-semibold">
                Your name
                <input className="field" name="name" autoComplete="name" defaultValue={name} maxLength={80} required />
              </label>
              <div className="flex flex-wrap items-center gap-4">
                <button className="button" disabled={busy}>Save name</button>
                <Status result={results.name ?? null} />
              </div>
            </form>
          </Section>
          <Section title="Password" note="Changing it logs out your other devices and disconnects your AI assistants.">
            <form onSubmit={submit("password", "Password changed", (values) => call("POST", "/api/account/password", values))} className="space-y-4">
              <PasswordField label="Current password" name="current_password" />
              <PasswordField label="New password" name="new_password" isNew />
              <div className="flex flex-wrap items-center gap-4">
                <button className="button" disabled={busy}>Change password</button>
                <Status result={results.password ?? null} />
              </div>
            </form>
          </Section>
        </>
      )}
      <Section
        title="Log out everywhere else"
        note="Ends every other login and disconnects Claude, Cursor and other assistants. You stay logged in here."
      >
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            className="button-secondary"
            disabled={busy}
            onClick={() => run("devices", "Everything else is logged out", () => call("POST", "/api/account/logout-everywhere"))}
          >
            Log out everywhere else
          </button>
          <Status result={results.devices ?? null} />
        </div>
      </Section>
      <Section
        title={isGuest ? "Delete this demo" : "Delete account"}
        note="Your profile, addresses and orders are deleted for good."
      >
        <button type="button" className="button-secondary" onClick={() => setDeleting(true)}>
          {isGuest ? "Delete this demo" : "Delete my account"}
        </button>
      </Section>
      {deleting && (
        <Dialog title="Delete everything?" onClose={() => setDeleting(false)}>
          <form onSubmit={submit("delete", "Deleted", (values) => call("DELETE", "/api/account", values))} className="space-y-4">
            <p className="text-muted">Nobody can bring it back, and an order on its way disappears from Twiggy too.</p>
            {!isGuest && <PasswordField label="Your password" name="password" />}
            <Status result={results.delete ?? null} />
            <div className="grid gap-2 sm:grid-cols-2">
              <button type="button" className="button-secondary" onClick={() => setDeleting(false)}>
                Keep it
              </button>
              <button className="button" disabled={busy}>Delete for good</button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
