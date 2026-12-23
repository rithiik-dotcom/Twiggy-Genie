import { ViewTransition, type ReactNode } from "react";

/** How a page arrives. Links set the direction with `transitionTypes`. */
export const FORWARD = ["page-forward"];
export const BACK = ["page-back"];

/**
 * Goes around the content of every page and loading screen. It has no element
 * of its own, so layouts do not change.
 */
export function Page({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ "page-forward": "page-forward", "page-back": "page-back", default: "page-in" }}
      exit={{ "page-forward": "page-forward", "page-back": "page-back", default: "page-out" }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
