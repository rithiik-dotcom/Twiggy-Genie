import { Ban, BellRing, Bot, CircleCheck, ShieldCheck, WalletCards } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DishArt, Thali } from "@/components/art/dish-art";
import { AskForm } from "@/components/ask-form";
import { Bill } from "@/components/bill";
import { VegMark } from "@/components/food-marks";
import { Logo } from "@/components/logo";
import { LookButton } from "@/components/look";
import { Genie } from "@/components/art/genie";
import { InView } from "@/components/motion/in-view";
import { Page } from "@/components/motion/page";
import { at, nth, Words } from "@/components/motion/text";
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

/** Rolls past below the plate. */
const BELT = ["Butter Chicken", "Pani Puri", "Masala Dosa", "Hyderabadi Chicken Biryani", "Idli Sambar", "Gulab Jamun", "Veg Hakka Noodles", "Vada Pav", "Paneer Tikka Salad", "Rasmalai"];

/** Leaves and chillies that float around the plate. */
const FLOATING = [
  { place: "left-[46%] top-[16%] w-9 max-lg:hidden", leaf: true },
  { place: "right-[4%] top-[14%] w-11", leaf: false },
  { place: "right-[7%] bottom-[9%] w-10", leaf: true },
  { place: "left-[4%] bottom-[7%] w-10", leaf: false },
  { place: "left-[43%] bottom-[12%] w-8 max-lg:hidden", leaf: true },
];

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
    <Page>
      <div className="relative overflow-hidden bg-brand">
        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <Logo />
          <div className="flex items-center gap-1">
            <LookButton />
            <nav aria-label="Account" className="flex items-center gap-1">
              <Link href="/login" className="flex min-h-11 items-center rounded-xl px-4 pt-0.5 font-semibold hover:bg-ink/8">
                Log in
              </Link>
              <Link href="/signup" className="hidden min-h-11 items-center rounded-xl bg-night px-5 pt-0.5 font-semibold text-white hover:bg-black sm:flex">
                Sign up
              </Link>
            </nav>
          </div>
        </header>
        <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 pb-80 sm:px-8 sm:pb-[27rem] lg:pt-20 lg:pb-32">
          <div className="lg:max-w-[36rem]">
            <h1 className="text-[2.75rem] leading-[1.02] sm:text-6xl xl:text-7xl">
              <Words text="Order food by just asking" start={3} />
            </h1>
            <p className="rise-in mt-5 max-w-md text-xl leading-snug" style={nth(11)}>
              Genie finds it, checks it against your diet and allergies, and
              orders once you say yes.
            </p>
            <div className="rise-in mt-8" style={nth(14)}>
              <AskForm examples={EXAMPLES} />
            </div>
          </div>
        </div>
        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="absolute -bottom-60 left-1/2 w-[34rem] -translate-x-1/2 sm:-bottom-72 sm:w-[44rem] lg:top-1/2 lg:bottom-auto lg:left-[52%] lg:w-[min(58vw,52rem)] lg:translate-x-0 lg:-translate-y-[41%]"
        >
          <g className="plate-sway origin-center">
            <Thali layOut />
          </g>
        </svg>
        {FLOATING.map(({ place, leaf }, i) => (
          <svg key={place} viewBox="0 0 40 40" className={`drift absolute ${place}`} style={nth(i)} aria-hidden="true">
            {leaf ? (
              <>
                <path d="M6 34C4 16 16 5 36 5c1 19-10 31-30 29Z" fill="#1c7440" />
                <path d="M6 34 28 13" stroke="#8fd0a0" strokeWidth="2" strokeLinecap="round" />
              </>
            ) : (
              <>
                <path d="M10 9c3 12 11 22 26 24C20 40 3 28 5 11Z" fill="#cc2a1a" />
                <path d="M8 11C6 7 8 4 12 3" fill="none" stroke="#1c7440" strokeWidth="3.500" strokeLinecap="round" />
              </>
            )}
          </svg>
        ))}
      </div>

      <div className="overflow-hidden bg-band py-5" aria-hidden="true">
        <div className="belt flex">
          {[...BELT, ...BELT].map((name, i) => (
            <div key={i} className="group mr-4 flex shrink-0 items-center gap-3 rounded-full bg-white/10 py-2 pr-6 pl-2 text-lg font-semibold text-white">
              <DishArt name={name} className="size-16 rounded-full" />
              {name}
            </div>
          ))}
        </div>
      </div>

      <main className="overflow-x-clip">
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
          {/* A short play: ask, wait, see the bill, say yes. */}
          <InView>
            <figure className="rounded-3xl bg-surface p-4 sm:p-6">
              <div className="scene-step ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-night px-4 pt-2.5 pb-2 text-white" style={at(0.2)}>
                Ek masala dosa, 300 ke andar
              </div>
              <div className="mt-5 flex items-end gap-3">
                <Genie mood="wave" className="w-14 shrink-0" />
                <div className="relative">
                  <p className="scene-wait absolute bottom-1 left-0 flex gap-1.5 opacity-0" style={at(0.8)} aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <span key={i} className="size-2.5 rounded-full bg-accent" />
                    ))}
                  </p>
                  <p className="scene-step max-w-md" style={at(1.7)}>
                    Aapke liye 1 Masala Dosa, Sweet Corner 85 se. Total ₹272,
                    lagbhag 21 minute mein. Order kar doon?
                  </p>
                </div>
              </div>
              <div className="scene-step card mt-4 flex max-w-lg flex-col overflow-hidden sm:flex-row" style={at(2.1)}>
                <DishArt name="Masala Dosa" className="h-36 sm:h-auto sm:w-40" />
                <div className="flex-1 p-4">
                  <p className="mb-2 font-bold">Sweet Corner 85</p>
                  <Bill {...EXAMPLE_BILL} />
                </div>
              </div>
              <div className="scene-step mt-5 ml-auto w-fit rounded-2xl rounded-br-md bg-night px-4 pt-2.5 pb-2 text-white" style={at(3.4)}>
                Haan
              </div>
              <p className="scene-step mt-4 flex w-fit items-center gap-2 rounded-full bg-leaf-fill py-2 pr-5 pl-3 font-semibold text-white" style={at(4.1)}>
                <CircleCheck className="size-5" aria-hidden="true" /> Order placed
              </p>
              <figcaption className="mt-4 text-base text-muted">An example conversation</figcaption>
            </figure>
          </InView>
        </section>

        <section className="bg-band text-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-8 lg:py-24">
            <h2 className="max-w-2xl text-4xl leading-tight sm:text-5xl">
              Safe, even when the assistant is wrong
            </h2>
            <p className="mt-4 max-w-2xl text-lg text-white/80">
              These rules run in Twiggy itself, not in a prompt. No clever
              message can talk Genie out of them.
            </p>
            <InView className="mt-10 grid gap-10 lg:grid-cols-[1.35fr_1fr]">
              <dl className="grid gap-x-10 gap-y-8 sm:grid-cols-2">
                {RULES.map(({ Icon, title, text }, i) => (
                  <div key={title} className="rise-in" style={nth(i * 2)}>
                    <Icon className="size-7 text-accent" aria-hidden="true" />
                    <dt className="mt-3 text-xl font-bold">{title}</dt>
                    <dd className="mt-1 text-white/80">{text}</dd>
                  </div>
                ))}
              </dl>
              <div className="self-start rounded-3xl bg-paper p-5 text-ink">
                <p className="font-bold">Vegetarian, allergic to peanut</p>
                <ul className="mt-2 divide-y divide-line">
                  {BLOCKED.map(({ name, type, reason }, i) => (
                    <li key={name} className="flex items-center gap-4 py-3">
                      <div className="relative shrink-0">
                        <div className="stamped opacity-60 grayscale" style={nth(i)}>
                          <DishArt name={name} className="size-16 rounded-xl" />
                        </div>
                        <span className="stamp absolute inset-0 grid place-items-center text-chilli" style={nth(i)}>
                          <Ban className="size-12" strokeWidth={2.5} aria-hidden="true" />
                        </span>
                      </div>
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
            </InView>
          </div>
        </section>

        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-16 sm:px-8 lg:grid-cols-2 lg:items-center lg:py-24">
          <div>
            <h2 className="text-4xl leading-tight sm:text-5xl">Already use another assistant?</h2>
            <p className="mt-4 max-w-lg text-lg text-muted">
              Twiggy is also an MCP server. Connect it to Claude, Cursor or any
              MCP app with copy and paste setup, and order from there. The same
              cart, the same rules.
            </p>
            <Link href="/signup" className="button mt-6">
              Create your account
            </Link>
          </div>
          <InView>
            <div className="relative mx-auto mb-6 flex w-fit items-center gap-24 sm:gap-44" aria-hidden="true">
              <span className="rise-in grid size-20 place-items-center rounded-3xl bg-night text-white">
                <Bot className="size-10" />
              </span>
              <svg viewBox="0 0 180 40" className="absolute inset-x-20 w-24 overflow-visible sm:w-44">
                <path d="M0 20 C 60 -12, 120 52, 180 20" fill="none" stroke="var(--color-line)" strokeWidth="4" strokeLinecap="round" strokeDasharray="1 10" />
                {[0, 1, 2].map((i) => (
                  <circle key={i} r="6" className="signal" style={nth(i)} fill={["var(--action)", "var(--brand)", "#1c7440"][i]} />
                ))}
              </svg>
              <Genie className="rise-in w-20" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              {["Butter Chicken", "Pani Puri", "Hyderabadi Chicken Biryani", "Idli Sambar", "Gulab Jamun", "Veg Hakka Noodles"].map((name, i) => (
                <div key={name} className="deal-in group" style={nth(i)}>
                  <DishArt name={name} className="aspect-square w-full rounded-2xl" />
                </div>
              ))}
            </div>
          </InView>
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-base text-muted sm:px-8">
          <Logo />
          <p>A demo app. The restaurants are made up and no real food is delivered.</p>
        </div>
      </footer>
    </Page>
  );
}
