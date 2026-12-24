"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { withAsk } from "@/domain/ask";
import { call } from "./api";
import { DemoButton } from "./demo-button";

export function AuthForm({ mode, ask }: { mode: "login" | "signup"; ask: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(null);
    const reply = await call("POST", `/api/auth/${mode}`, values);
    if (reply.error) {
      setError(reply.error.message);
      setBusy(false);
      return;
    }
    // Stays busy, so the button cannot be pressed again while the page changes.
    router.push(withAsk("/chat", ask));
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div>
        <h1 className="text-4xl leading-tight">
          {isSignup ? "Create your account" : "Welcome back"}
        </h1>
        {ask && (
          <p className="mt-2 text-muted">
            Then Genie can get started on “{ask}”.
          </p>
        )}
      </div>
      {isSignup && (
        <label className="block font-semibold">
          Name
          <input className="field" name="name" autoComplete="name" maxLength={80} required />
        </label>
      )}
      <label className="block font-semibold">
        Email
        <input className="field" name="email" type="email" autoComplete="email" required />
      </label>
      <label className="block font-semibold">
        Password
        <input
          className="field"
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          minLength={isSignup ? 8 : undefined}
          maxLength={128}
          required
        />
        {isSignup && <span className="mt-1.5 block text-base font-normal text-muted">At least 8 characters</span>}
      </label>
      {error && (
        <p role="alert" className="rounded-xl bg-chilli-soft px-4 pt-3 pb-2">
          {error}
        </p>
      )}
      <button className="button w-full" disabled={busy}>
        {isSignup
          ? busy ? "Creating your account…" : "Create account"
          : busy ? "Logging in…" : "Log in"}
      </button>
      <p className="text-muted">
        {isSignup ? "Already have an account? " : "New to Twiggy? "}
        <Link
          className="font-semibold text-action-text underline underline-offset-2"
          href={withAsk(isSignup ? "/login" : "/signup", ask)}
        >
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
      <div className="border-t border-line pt-5">
        <DemoButton className="button-secondary w-full" ask={ask} />
        <p className="mt-2 text-center text-base text-muted">No account needed</p>
      </div>
    </form>
  );
}
