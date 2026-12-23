const FLIGHT_MS = 620;

const visible = (element: Element) => element.getBoundingClientRect().width > 0;

/**
 * Throws a copy of the dish next to `button` into the cart. Only for show: the
 * cart itself is changed by the server's answer.
 */
export function flyToCart(button: Element) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const picture = button.closest("[data-dish]")?.querySelector("svg[data-art]");
  // On a phone with an empty cart, the cart bar will come up from the bottom.
  const target = [...document.querySelectorAll("[data-cart]")].find(visible);
  if (!picture || !visible(picture)) return;
  const from = picture.getBoundingClientRect();
  const to = target?.getBoundingClientRect() ?? new DOMRect(innerWidth / 2, innerHeight - 90, 0, 0);

  const copy = document.createElement("div");
  copy.append(picture.cloneNode(true));
  const size = Math.min(from.width, from.height, 112);
  copy.className = "fly";
  copy.style.width = copy.style.height = `${size}px`;
  copy.style.left = `${from.left + (from.width - size) / 2}px`;
  copy.style.top = `${from.top + (from.height - size) / 2}px`;
  document.body.append(copy);
  // The top layer, or an open dialog would cover it.
  if ("showPopover" in copy) {
    copy.popover = "manual";
    copy.showPopover();
  }

  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + Math.min(to.height / 2, 60) - (from.top + from.height / 2);
  copy
    .animate(
      [
        { transform: "none", opacity: 1, easing: "cubic-bezier(0.2, 0.7, 0.5, 1)" },
        { transform: `translate(${x * 0.45}px, ${Math.min(y * 0.3, 0) - 90}px) rotate(140deg) scale(0.8)`, opacity: 1, offset: 0.5, easing: "cubic-bezier(0.5, 0, 0.8, 0.5)" },
        { transform: `translate(${x}px, ${y}px) rotate(330deg) scale(0.22)`, opacity: 0.5 },
      ],
      FLIGHT_MS,
    )
    .finished.catch(() => undefined)
    .finally(() => copy.remove());
}
