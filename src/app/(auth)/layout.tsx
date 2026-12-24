import type { ReactNode } from "react";
import { Thali } from "@/components/art/dish-art";
import { Logo } from "@/components/logo";
import { LookButton } from "@/components/look";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-2">
      <div className="relative h-44 shrink-0 overflow-hidden bg-brand lg:h-auto">
        <div className="relative z-10 flex items-center justify-between p-4 sm:p-8">
          <Logo />
          <LookButton />
        </div>
        <svg
          viewBox="0 0 200 200"
          aria-hidden="true"
          className="absolute top-14 left-1/2 w-[28rem] -translate-x-1/2 lg:top-[67%] lg:left-[42%] lg:w-[54rem] lg:-translate-y-1/2"
        >
          <g className="plate-sway origin-center">
            <Thali layOut />
          </g>
        </svg>
      </div>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        {children}
      </main>
    </div>
  );
}
