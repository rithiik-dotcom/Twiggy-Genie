import type { Language } from "./language";
import type { OrderStatus } from "./order-status";

type News = { restaurant: string; minutesLeft: number | null };

/** What Genie says by itself when an order moves on, in the chat's language. */
const TEXTS: Partial<Record<OrderStatus, Record<Language, (news: News) => string>>> = {
  ACCEPTED: {
    english: ({ restaurant }) => `${restaurant} accepted your order.`,
    hinglish: ({ restaurant }) => `${restaurant} ne aapka order accept kar liya.`,
    hindi: ({ restaurant }) => `${restaurant} ने आपका ऑर्डर ले लिया है।`,
  },
  PREPARING: {
    english: ({ restaurant }) => `${restaurant} is cooking your food now.`,
    hinglish: ({ restaurant }) => `${restaurant} mein aapka khana ban raha hai.`,
    hindi: ({ restaurant }) => `${restaurant} में आपका खाना बन रहा है।`,
  },
  OUT_FOR_DELIVERY: {
    english: ({ restaurant, minutesLeft }) =>
      `Your food from ${restaurant} is on the way, about ${minutesLeft} min left.`,
    hinglish: ({ restaurant, minutesLeft }) =>
      `${restaurant} se aapka khana nikal gaya hai, lagbhag ${minutesLeft} minute mein aa jayega.`,
    hindi: ({ restaurant, minutesLeft }) =>
      `${restaurant} से आपका खाना निकल गया है, लगभग ${minutesLeft} मिनट में पहुँच जाएगा।`,
  },
  DELIVERED: {
    english: ({ restaurant }) => `Your food from ${restaurant} is delivered. Enjoy your meal!`,
    hinglish: ({ restaurant }) => `${restaurant} ka khana deliver ho gaya. Maze se khaiye!`,
    hindi: ({ restaurant }) => `${restaurant} का खाना पहुँच गया है। मज़े से खाइए!`,
  },
};

/** Null for a status the user caused, so already knows: placed or cancelled. */
export const orderNews = (status: OrderStatus, language: Language, news: News) =>
  TEXTS[status]?.[language](news) ?? null;
