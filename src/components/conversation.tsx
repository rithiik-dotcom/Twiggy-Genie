"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { replyLanguage } from "@/domain/language";
import { orderNews } from "@/domain/order-news";
import type { OrderStatus } from "@/domain/order-status";
import { useShop } from "./shop";
import { isTool, toolResult } from "./tool-trace";
import { speak, stopSpeaking } from "./voice";

/**
 * A line Genie adds by itself when an order moves on, one for each order. It is
 * not a chat message: the model never sees it, and it cannot come between a
 * preview and its yes.
 */
export type News = {
  orderId: string;
  /** The message it is shown under. */
  after: string;
  status: OrderStatus;
  text: string;
};

function useConversationState(userId: string) {
  const { refresh, onStatusChange } = useShop();
  const [news, setNews] = useState<News[]>([]);
  /** Only a spoken message gets a spoken reply. */
  const spoken = useRef(false);
  const saved = `genie-chat-${userId}`;

  const chat = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message, messages, isAbort, isError }) => {
      save(saved, messages);
      if (!spoken.current || isAbort || isError) return;
      const reply = textOf(message);
      if (reply.trim()) speak(reply);
    },
  });
  const { messages, setMessages, sendMessage, stop, status } = chat;
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => stopSpeaking, []);
  useEffect(() => {
    const earlier = load(saved);
    if (earlier) setMessages(earlier);
  }, [saved, setMessages]);

  // Read only when an order changes, so a new message does not subscribe again.
  const latest = useRef(messages);
  useEffect(() => {
    latest.current = messages;
  }, [messages]);
  useEffect(
    () =>
      onStatusChange((order) => {
        const after = latest.current.at(-1)?.id;
        const language = replyLanguage(
          latest.current.filter(({ role }) => role === "user").map(textOf),
        );
        const text = orderNews(order.status, language, {
          restaurant: order.restaurant.name,
          minutesLeft: order.minutes_left,
        });
        // An empty chat stays empty. The cart panel shows the status there.
        if (!after || !text) return;
        const item = { orderId: order.order_id, after, status: order.status, text };
        setNews((old) => [...old.filter(({ orderId }) => orderId !== item.orderId), item]);
      }),
    [onStatusChange],
  );

  // Every finished tool call may have changed the cart or an order.
  const finishedCalls = messages
    .flatMap(({ parts }) => parts.filter(isTool))
    .filter((part) => toolResult(part)).length;
  useEffect(() => {
    if (finishedCalls > 0) void refresh();
  }, [finishedCalls, refresh]);

  return {
    messages,
    news,
    status,
    busy,
    error: chat.error,
    regenerate: chat.regenerate,
    send(text: string, bySpeech = false) {
      if (busy || !text.trim()) return;
      if (!bySpeech) stopSpeaking();
      spoken.current = bySpeech;
      void sendMessage({ text: text.trim() });
    },
    stop() {
      spoken.current = false;
      stopSpeaking();
      void stop();
    },
    clear() {
      spoken.current = false;
      stopSpeaking();
      void stop();
      setMessages([]);
      setNews([]);
      save(saved, []);
    },
  };
}

const textOf = ({ parts }: UIMessage) =>
  parts.map((part) => (part.type === "text" ? part.text : "")).join(" ");

/** This tab only, so a shared computer does not keep it after the tab closes. */
function save(key: string, messages: UIMessage[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(messages));
  } catch {
    // Storage is full or blocked. The chat still works, it is just not kept.
  }
}

function load(key: string): UIMessage[] | null {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

const ConversationContext = createContext<ReturnType<typeof useConversationState> | null>(null);

export function useConversation() {
  const conversation = useContext(ConversationContext);
  if (!conversation) throw new Error("useConversation needs a ConversationProvider");
  return conversation;
}

/** Lives above the pages, so looking at a menu does not end the chat. */
export function ConversationProvider({ userId, children }: { userId: string; children: ReactNode }) {
  return (
    <ConversationContext value={useConversationState(userId)}>{children}</ConversationContext>
  );
}
