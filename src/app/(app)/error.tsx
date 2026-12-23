"use client";

import { useEffect } from "react";
import { Genie } from "@/components/art/genie";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-0 max-w-md flex-1 flex-col items-center justify-center px-4 text-center">
      <Genie mood="lost" className="mb-5 w-36" />
      <h1 className="text-3xl leading-tight">This page did not load</h1>
      <p className="mt-2 text-muted">Your cart and orders are safe. Try once more in a moment.</p>
      <button type="button" className="button mt-6" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
