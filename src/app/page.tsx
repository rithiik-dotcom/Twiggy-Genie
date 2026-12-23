import { Ban, BellRing, ShieldCheck, WalletCards } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DishArt, Thali } from "@/components/art/dish-art";
import { AskForm } from "@/components/ask-form";
import { Bill } from "@/components/bill";
import { VegMark } from "@/components/food-marks";
import { Logo } from "@/components/logo";
import { CITIES } from "@/domain/geo";
import { getPageUser } from "@/server/page-user";

const EXAMPLES = [
  "Something spicy under ₹300 in 30 minutes",
  "Mujhe kuch meetha chahiye",
  "Masala dosa, no peanuts",
];

const RULES = [
  {
    Icon: Ban,
    title: "Allergies are blocked",
    text: "A dish with your allergen cannot enter your cart, even if you or an assistant asks for it.",
  },
  {
    Icon: ShieldCheck,
    title: "Your diet is kept",
    text: "Vegetarian, Jain, eggetarian or non-vegetarian. Set it once and every search follows it.",
  },
  {
    Icon: WalletCards,
    title: "Nothing is ordered without your yes",
    text: "You always see the dishes, the total and the address first. A changed cart needs a new yes.",
  },
  {
    Icon: BellRing,
    title: "Big orders are asked twice",
    text: "Above ₹2,000, one yes is not enough. Genie checks with you again.",
  },
];

const BLOCKED = [
  { name: "Peanut Chikki", type: "veg", reason: "Contains peanut" },
  { name: "Egg Biryani", type: "egg", reason: "Has egg, and you are vegetarian" },
  { name: "Prawn Curry", type: "nonveg", reason: "Not vegetarian" },
] as const;

const EXAMPLE_BILL = {
  items: [
    { dish_id: "example", name: "Masala Dosa", price: 272, quantity: 1, line_total: 272, problem: null },
  ],
  total: 272,
  eta_minutes: 21,
  warnings: [],
  address: "12 MG Road, Bengaluru",
};

export default async function Home() {
  if (await getPageUser()) redirect("/chat");
  return (
    <>
      <div className="relative overflow-hidden bg-turmeric">
        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Logo />
          <nav aria-label="Account" className="flex items-center gap-1">
            <Link href="/login" className="flex min-h-11 items-center rounded-xl px-4 pt-0.5 font-semibold hover:bg-ink/8">
              Log in
            </Link>
            <Link href="/signup" className="hidden min-h-11 items-center rounded-xl bg-ink px-5 pt-0.5 font-semibold text-white hover:bg-black sm:flex">
              Sign up
            </Link>
          </nav>
        </header>
        <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 pb-80 sm:px-8 sm:pb-[27rem] lg:pt-20 lg:pb-32">
          <div className="lg:max-w-[36rem]">
            <h1 className="text-[2.75rem] leading-[1.02] sm:text-6xl xl:text-7xl">
              Order food by just asking
            </h1>
            <p className="mt-5 max-w-md text-xl leading-snug">
              Genie finds it, checks it against your diet and allergies, and
              orders once you say yes.
            </p>
            <div className="mt-8">
              <AskForm examples={EXAMPLES} />
            </div>
          </div>
        </div>
        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="absolute -bottom-60 left-1/2 w-[34rem] -translate-x-1/2 sm:-bottom-72 sm:w-[44rem] lg:top-1/2 lg:bottom-auto lg:left-[52%] lg:w-[min(58vw,52rem)] lg:translate-x-0 lg:-translate-y-[41%]"
        >
          <Thali />
        </svg>
      </div>

      <main>
        <section className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-24">
          <div>
            <h2 className="text-4xl leading-tight sm:text-5xl">Say it once. See the bill. Say yes.</h2>
            <p className="mt-4 max-w-lg text-lg text-muted">
              Type or talk, in English, Hindi or Hinglish. Change your mind as
              you go: “make it two”, “swap it for something less spicy”. Then
              follow the order until it reaches your door.
            </p>
            <p className="mt-6 text-lg">
              Delivering in {CITIES.slice(0, -1).join(", ")} and {CITIES.at(-1)}.
            </p>
          </div>
          <figure className="rounded-3xl bg-surface p-4 sm:p-6">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 pt-2.5 pb-2 text-white">
              Ek masala dosa, 300 ke andar
            </div>
            <p className="mt-5 max-w-md">
              Aapke liye 1 Masala Dosa, Sweet Corner 85 se. Total ₹272, lagbhag
              21 minute mein. Order kar doon?
            </p>
            <div className="card mt-4 flex max-w-lg flex-col overflow-hidden sm:flex-row">
              <DishArt name="Masala Dosa" className="h-36 sm:h-auto sm:w-40" />
              <div className="flex-1 p-4">
                <p className="mb-2 font-bold">Sweet Corner 85</p>
                <Bill {...EXAMPLE_BILL} />
              </div>
            </div>
            <figcaption className="mt-4 text-base text-muted">An example conversation</figcaption>
          </figure>
        </section>

        <section className="bg-ink text-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8 lg:py-24">
            <h2 className="max-w-2xl text-4xl leading-tight sm:text-5xl">
              Safe, even when the assistant is wrong
            </h2>
            <p className="mt-4 max-w-2xl text-lg text-white/80">
              These rules run in Twiggy itself, not in a prompt. No clever
              message can talk Genie out of them.
            </p>
            <div className="mt-10 grid gap-10 lg:grid-cols-[1.35fr_1fr]">
              <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
                {RULES.map(({ Icon, title, text }) => (
                  <div key={title}>
                    <Icon className="size-7 text-turmeric" aria-hidden="true" />
                    <dt className="mt-3 text-xl font-bold">{title}</dt>
                    <dd className="mt-1 text-white/80">{text}</dd>
                  </div>
                ))}
              </dl>
              <div className="self-start rounded-3xl bg-white p-5 text-ink">
                <p className="font-bold">Vegetarian, allergic to peanut</p>
                <ul className="mt-2 divide-y divide-line">
                  {BLOCKED.map(({ name, type, reason }) => (
                    <li key={name} className="flex items-center gap-4 py-3">
                      <DishArt name={name} className="size-16 shrink-0 rounded-xl opacity-60 grayscale" />
                      <div className="leading-snug">
                        <p className="flex items-center gap-2 font-semibold">
                          <VegMark type={type} /> {name}
                        </p>
                        <p className="text-base text-chilli">{reason}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-24">
          <div>
            <h2 className="text-4xl leading-tight sm:text-5xl">Already use another assistant?</h2>
            <p className="mt-4 max-w-lg text-lg text-muted">
              Twiggy is also an MCP server. Create a token on your profile page,
              add it to Claude, Cursor or any MCP app, and order from there. The
              same cart, the same rules.
            </p>
            <Link href="/signup" className="button mt-6">
              Create your account
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {["Butter Chicken", "Pani Puri", "Hyderabadi Chicken Biryani", "Idli Sambar", "Gulab Jamun", "Veg Hakka Noodles"].map((name) => (
              <DishArt key={name} name={name} className="aspect-square w-full rounded-2xl" />
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-base text-muted sm:px-8">
          <Logo />
          <p>A demo app. The restaurants are made up and no real food is delivered.</p>
        </div>
      </footer>
    </>
  );
}
