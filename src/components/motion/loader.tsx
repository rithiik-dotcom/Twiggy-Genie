import { Genie } from "../art/genie";
import { Page } from "./page";

/** Genie at the stove, while a page is on its way. */
export function Loader({ label, text }: { label: string; text: string }) {
  return (
    <Page>
      <main className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-4" role="status" aria-label={label}>
        <Genie mood="cook" className="w-36" />
        <p className="mt-5 text-xl font-bold">{text}</p>
        <div className="shimmer mt-4 h-1.5 w-44 rounded-full bg-turmeric" />
      </main>
    </Page>
  );
}
