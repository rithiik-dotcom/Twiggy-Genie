"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isActive } from "@/domain/order-status";
import type { viewCart } from "@/server/carts";
import type { listOrdersForPage } from "@/server/orders";
import { call } from "./api";
import { Dialog } from "./dialog";

export type Cart = Awaited<ReturnType<typeof viewCart>>;
export type Order = Awaited<ReturnType<typeof listOrdersForPage>>[number];

/** Only used when the browser cannot keep the live connection. */
const REFRESH_MS = 5000;

type StatusListener = (order: Order) => void;

type Shop = {
  /** Null until the first load, or when it failed. */
  cart: Cart | null;
  orders: Order[] | null;
  failed: boolean;
  /** Dishes with a change on its way to the server. */
  pending: ReadonlySet<string>;
  refresh: () => Promise<void>;
  /** Calls back when a known order gets a new status. Returns how to stop. */
  onStatusChange: (listener: StatusListener) => () => void;
  add: (dishId: string) => Promise<void>;
  setQuantity: (dishId: string, quantity: number) => Promise<void>;
};

/** A group order gives the menus its own small cart through this. */
export const ShopContext = createContext<Shop | null>(null);

export function useShop() {
  const shop = useContext(ShopContext);
  if (!shop) throw new Error("useShop needs a ShopProvider");
  return shop;
}

/** One copy of the cart and orders, shared by the chat, the menus and the panel. */
export function ShopProvider({
  hasProfile,
  children,
}: {
  /** Without a profile there are no food rules yet, so there is no cart. */
  hasProfile: boolean;
  children: ReactNode;
}) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  /** A dish from another restaurant, waiting for the user to choose. */
  const [conflict, setConflict] = useState<{ dishId: string; message: string } | null>(null);

  const statuses = useRef(new Map<string, Order["status"]>());
  const listeners = useRef(new Set<StatusListener>());

  const receive = useCallback((latest: Order[]) => {
    setOrders(latest);
    for (const order of latest) {
      const before = statuses.current.get(order.order_id);
      statuses.current.set(order.order_id, order.status);
      if (before === undefined || before === order.status) continue;
      for (const listener of listeners.current) listener(order);
    }
  }, []);
  const onStatusChange = useCallback((listener: StatusListener) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);

  const refresh = useCallback(async () => {
    const [newCart, history] = await Promise.all([
      call<Cart>("GET", "/api/cart"),
      call<{ orders: Order[] }>("GET", "/api/orders?include=extras"),
    ]);
    if (newCart.data) setCart(newCart.data);
    if (history.data) receive(history.data.orders);
    setFailed(Boolean(newCart.error ?? history.error));
  }, [receive]);

  const active = orders?.some(isActive) ?? false;
  useEffect(() => {
    if (!hasProfile) return;
    const load = () => void refresh();
    load();
    // Orders can also come from another assistant, so look again on return.
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, [refresh, hasProfile]);

  // While an order is on its way, the server pushes every change.
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const updates = new EventSource("/api/orders/events");
    updates.onmessage = ({ data }) => receive(JSON.parse(data).orders);
    updates.onerror = () => {
      // After a lost connection the browser tries again by itself. It gives up
      // only when the server refused, and then we ask instead.
      if (updates.readyState !== EventSource.CLOSED) return;
      timer ??= setInterval(() => void refresh(), REFRESH_MS);
    };
    return () => {
      updates.close();
      clearInterval(timer);
    };
  }, [active, receive, refresh]);

  const change = useCallback(
    async (dishId: string, method: "POST" | "PATCH", body: object) => {
      setPending((old) => new Set(old).add(dishId));
      const { data, error } = await call<Cart>(method, "/api/cart", {
        dish_id: dishId,
        ...body,
      });
      setPending((old) => new Set([...old].filter((id) => id !== dishId)));
      if (data) setCart(data);
      else if (error.code === "different_restaurant") {
        setConflict({ dishId, message: error.message });
      } else setProblem(error.message);
    },
    [],
  );

  const shop = useMemo<Shop>(
    () => ({
      cart,
      orders,
      failed,
      pending,
      refresh,
      onStatusChange,
      add: (dishId) => change(dishId, "POST", {}),
      setQuantity: (dishId, quantity) => change(dishId, "PATCH", { quantity }),
    }),
    [cart, orders, failed, pending, refresh, onStatusChange, change],
  );

  return (
    <ShopContext value={shop}>
      {children}
      {conflict && (
        <Dialog title="Start a new cart?" onClose={() => setConflict(null)}>
          <p className="text-muted">{conflict.message}.</p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" className="button-secondary" onClick={() => setConflict(null)}>
              Keep my cart
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                setConflict(null);
                void change(conflict.dishId, "POST", { replace_cart: true });
              }}
            >
              Start new cart
            </button>
          </div>
        </Dialog>
      )}
      {problem && (
        <Dialog title="That did not work" onClose={() => setProblem(null)}>
          <p className="text-muted">{problem}.</p>
          <button type="button" className="button mt-6 w-full" onClick={() => setProblem(null)}>
            OK
          </button>
        </Dialog>
      )}
    </ShopContext>
  );
}
