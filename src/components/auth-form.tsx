"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { send } from "./api";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    const problem = await send("POST", `/api/auth/${mode}`, values);
    setError(problem);
    setBusy(false);
    if (!problem) {
      router.push("/profile");
      router.refresh();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {isSignup ? "Create your account" : "Log in"}
      </h1>
      {isSignup && (
        <label className="block text-sm font-medium">
          Name
          <input className="field" name="name" autoComplete="name" maxLength={80} required />
        </label>
      )}
      <label className="block text-sm font-medium">
        Email
        <input className="field" name="email" type="email" autoComplete="email" required />
      </label>
      <label className="block text-sm font-medium">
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
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="button w-full" disabled={busy}>
        {isSignup ? "Create account" : "Log in"}
      </button>
      <p className="text-sm text-stone-600">
        {isSignup ? "Already have an account? " : "New to Twiggy? "}
        <Link className="font-medium text-green-800 underline" href={isSignup ? "/login" : "/signup"}>
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}
