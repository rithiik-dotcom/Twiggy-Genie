import { and, asc, desc, eq, inArray, lt, lte, ne } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import {
  confirmations,
  dishes,
  restaurants,
  scheduleItems,
  scheduleRuns,
  schedules,
} from "@/db/schema";
import {
  daysText,
  isTooFarAhead,
  nextRun,
  nowInIndia,
  TOO_LATE_MS,
  whenInput,
  windowText,
  type When,
} from "@/domain/schedule";
import { clearCart, lineProblem, loadCart, lockUser, summarise } from "./carts";
import { HttpError } from "./http";
import {
  insertOrder,
  loadOrderableCart,
  newId,
  SECOND_CONFIRMATION_ABOVE as MOST_PER_ORDER,
} from "./orders";
import { getProfile, requireProfile } from "./profiles";
import { choicesOf, priceOrder } from "./wallet";

type Schedule = typeof schedules.$inferSelect;

const DRAFT_LIFETIME_MS = 10 * 60_000;
const MAX_SCHEDULES = 10;
const SHOWN_RUNS = 5;

export const previewScheduleInput = whenInput.safeExtend({
  max_total: z
    .number()
    .int()
    .positive()
    .max(MOST_PER_ORDER)
    .optional()
    .describe(
      "The most one order may cost, in rupees. Without it, today's total. Above it, nothing is ordered that day",
    ),
});

export const approveScheduleInput = z.object({ confirmation_id: z.string().max(100) });

export const changeScheduleInput = z.object({
  action: z
    .enum(["pause", "resume", "skip_next", "cancel"])
    .describe("skip_next leaves out one day. cancel removes the schedule for good"),
});

const whenOf = ({ time, date, days }: Schedule): When => ({
  time,
  date: date ?? undefined,
  days: days ?? undefined,
});

async function loadLines(db: Db, scheduleIds: string[]) {
  return db
    .select({
      scheduleId: scheduleItems.scheduleId,
      quantity: scheduleItems.quantity,
      dish: dishes,
      restaurant: restaurants,
    })
    .from(scheduleItems)
    .innerJoin(dishes, eq(dishes.id, scheduleItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(inArray(scheduleItems.scheduleId, scheduleIds))
    .orderBy(asc(dishes.id));
}

async function describe(db: Db, plans: Schedule[]) {
  const ids = plans.map(({ id }) => id);
  const [lines, runs] = await Promise.all([
    loadLines(db, ids),
    db
      .select()
      .from(scheduleRuns)
      .where(inArray(scheduleRuns.scheduleId, ids))
      .orderBy(desc(scheduleRuns.plannedFor)),
  ]);
  return plans.map((plan) => {
    const mine = lines.filter(({ scheduleId }) => scheduleId === plan.id);
    const today = summarise(mine, plan);
    return {
      schedule_id: plan.id,
      status: plan.status,
      when: `${daysText(whenOf(plan))}, ${windowText(plan.time)}`,
      repeats: plan.days !== null,
      next_order_at: plan.status === "active" ? (plan.nextRunAt?.toISOString() ?? null) : null,
      restaurant: { id: plan.restaurantId, name: mine[0].restaurant.name },
      items: mine.map(({ dish, quantity }) => ({
        dish_id: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
      })),
      total_today: today.total,
      // Said outright, or a model promises the food at the time of the order.
      arrives: `Arrives about ${today.etaMinutes} minutes after it is ordered`,
      max_total: plan.maxTotal,
      address: `${plan.address}, ${plan.city}`,
      recent_runs: runs
        .filter(({ scheduleId }) => scheduleId === plan.id)
        .slice(0, SHOWN_RUNS)
        .map(({ plannedFor, orderId, problem }) => ({
          planned_for: plannedFor.toISOString(),
          order_id: orderId,
          problem,
        })),
    };
  });
}

/**
 * Turns the cart into a plan and shows it. Like an order preview, it does
 * nothing until the user has said yes to exactly this plan.
 */
export async function previewSchedule(
  userId: string,
  { max_total, ...when }: z.output<typeof previewScheduleInput>,
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const profile = await requireProfile(userId, tx);
    const cart = await loadOrderableCart(tx, userId, profile);
    const now = new Date();
    const first = nextRun(when, now);
    if (!first) {
      throw new HttpError(409, "in_the_past", `That time has passed. It is ${nowInIndia(now)}`);
    }
    if (isTooFarAhead(first, now)) {
      throw new HttpError(409, "too_far_ahead", "Schedule at most 30 days ahead");
    }
    // A plan gets one yes, and a larger order always needs two.
    if (cart.total > MOST_PER_ORDER) {
      throw new HttpError(
        409,
        "too_large_to_schedule",
        `Orders above ₹${MOST_PER_ORDER} need a second yes each time, so they cannot be scheduled`,
      );
    }
    const limit = max_total ?? cart.total;
    if (cart.total > limit) {
      throw new HttpError(
        409,
        "over_limit",
        `The cart is ₹${cart.total}, which is over the limit of ₹${limit}`,
      );
    }

    // Only the newest preview can be confirmed.
    await tx
      .delete(schedules)
      .where(and(eq(schedules.userId, userId), eq(schedules.status, "draft")));
    const [draft] = await tx
      .insert(schedules)
      .values({
        id: newId("sch"),
        userId,
        status: "draft",
        restaurantId: cart.restaurant.id,
        address: profile.address,
        city: profile.city,
        lat: profile.lat,
        lng: profile.lng,
        time: when.time,
        date: when.date,
        days: when.days,
        maxTotal: limit,
        nextRunAt: first,
      })
      .returning();
    await tx.insert(scheduleItems).values(
      cart.lines.map(({ dish, quantity }) => ({
        scheduleId: draft.id,
        dishId: dish.id,
        quantity,
      })),
    );
    const [plan] = await describe(tx, [{ ...draft, status: "active" }]);
    return {
      confirmation_id: plan.schedule_id,
      expires_at: new Date(now.getTime() + DRAFT_LIFETIME_MS).toISOString(),
      state: "Not started. Nothing is scheduled until the user says yes to this plan",
      when: plan.when,
      repeats: plan.repeats,
      next_order_at: first.toISOString(),
      restaurant: plan.restaurant,
      items: plan.items,
      total_today: plan.total_today,
      arrives: plan.arrives,
      max_total: plan.max_total,
      address: plan.address,
    };
  });
}

/** The user's yes. From here the plan runs without asking again. */
export async function approveSchedule(
  userId: string,
  { confirmation_id }: z.output<typeof approveScheduleInput>,
) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const mine = await tx.select().from(schedules).where(eq(schedules.userId, userId));
    const draft = mine.find(({ id, status }) => id === confirmation_id && status === "draft");
    const now = new Date();
    if (!draft || now.getTime() - draft.createdAt.getTime() > DRAFT_LIFETIME_MS) {
      throw new HttpError(
        409,
        "invalid_confirmation",
        "This confirmation id is not valid any more. Preview the schedule again",
      );
    }
    if (mine.filter(({ status }) => status === "active" || status === "paused").length >= MAX_SCHEDULES) {
      throw new HttpError(409, "too_many_schedules", `You can have ${MAX_SCHEDULES} schedules. Cancel one first`);
    }
    const next = nextRun(whenOf(draft), now);
    if (!next) {
      throw new HttpError(409, "in_the_past", "That time has passed. Preview the schedule again");
    }
    const [active] = await tx
      .update(schedules)
      .set({ status: "active", nextRunAt: next })
      .where(eq(schedules.id, draft.id))
      .returning();

    // These dishes now belong to the plan. A cart changed since then is kept.
    const planned = await loadLines(tx, [draft.id]);
    const cart = await loadCart(tx, userId, await requireProfile(userId, tx));
    const list = (lines: { dish: { id: string }; quantity: number }[]) =>
      lines.map(({ dish, quantity }) => `${dish.id}:${quantity}`).sort().join();
    if (list(cart.lines) === list(planned)) await clearCart(tx, userId);
    return (await describe(tx, [active]))[0];
  });
}

/** Plans whose latest run ordered nothing, for a notice above the orders. */
export async function failedSchedules(userId: string) {
  const { schedules: plans } = await listSchedules(userId);
  return plans.flatMap(({ schedule_id, restaurant, recent_runs }) => {
    const problem = recent_runs.at(0)?.problem;
    return problem ? [{ schedule_id, restaurant: restaurant.name, problem }] : [];
  });
}

export async function listSchedules(userId: string) {
  const db = getDb();
  const plans = await db
    .select()
    .from(schedules)
    .where(and(eq(schedules.userId, userId), ne(schedules.status, "draft")))
    .orderBy(asc(schedules.nextRunAt), desc(schedules.createdAt));
  return { now: nowInIndia(), schedules: await describe(db, plans) };
}

export async function changeSchedule(
  userId: string,
  scheduleId: string,
  { action }: z.output<typeof changeScheduleInput>,
) {
  await getDb().transaction(async (tx) => {
    await lockUser(tx, userId);
    const [plan] = await tx
      .select()
      .from(schedules)
      .where(
        and(
          eq(schedules.id, scheduleId),
          eq(schedules.userId, userId),
          ne(schedules.status, "draft"),
        ),
      );
    if (!plan) throw new HttpError(404, "schedule_not_found", "No such schedule");
    const mine = eq(schedules.id, plan.id);
    if (action === "cancel") {
      await tx.delete(schedules).where(mine);
      return;
    }
    if (plan.status === "ended") {
      throw new HttpError(409, "schedule_ended", "This schedule is finished");
    }
    if (action === "pause") {
      await tx.update(schedules).set({ status: "paused" }).where(mine);
      return;
    }
    const now = new Date();
    let after = now;
    if (action === "skip_next") {
      if (plan.status !== "active" || !plan.nextRunAt) {
        throw new HttpError(409, "schedule_paused", "This schedule is paused, so there is nothing to skip");
      }
      if (plan.days === null) {
        throw new HttpError(409, "only_one_order", "This is a single order. Cancel it instead");
      }
      after = plan.nextRunAt > now ? plan.nextRunAt : now;
    } else if (plan.status === "active") return;
    const next = nextRun(whenOf(plan), after);
    if (!next) throw new HttpError(409, "in_the_past", "The planned time has passed. Make a new schedule");
    await tx.update(schedules).set({ status: "active", nextRunAt: next }).where(mine);
  });
  return listSchedules(userId);
}

/** Checks one plan again with today's data. Returns why not, or the new order. */
async function orderNow(tx: Db, plan: Schedule, now: Date) {
  const due = plan.nextRunAt!;
  if (now.getTime() - due.getTime() > TOO_LATE_MS) {
    return { problem: "The timer was more than 2 hours late, so nothing was ordered" };
  }
  const profile = await getProfile(plan.userId, tx);
  if (!profile) return { problem: "There are no food rules on your profile" };
  // Today's diet and allergies, with the address the user said yes to.
  const { address, city, lat, lng } = plan;
  const rules = { ...profile, address, city, lat, lng };
  const lines = await loadLines(tx, [plan.id]);
  for (const line of lines) {
    const problem = lineProblem(line, rules);
    if (problem) return { problem: problem.message };
  }
  const cart = summarise(lines, plan);
  const { restaurant, etaMinutes, total } = cart;
  if (!restaurant || etaMinutes === null) return { problem: "These dishes are no longer on the menu" };
  if (total > plan.maxTotal) {
    return { problem: `The price is now ₹${total}, which is over your limit of ₹${plan.maxTotal}` };
  }

  // Every order belongs to a confirmation. This one stands for the yes to the plan.
  const confirmationId = newId("cnf");
  await tx.insert(confirmations).values({
    id: confirmationId,
    userId: plan.userId,
    cartHash: `schedule ${plan.id}`,
    expiresAt: now,
    usedAt: now,
  });
  const orderId = await insertOrder(tx, { ...cart, restaurant, etaMinutes }, {
    userId: plan.userId,
    confirmationId,
    address,
    placedAt: now,
  }, await priceOrder(tx, plan.userId, total, choicesOf({})));
  return { orderId };
}

async function runOne(scheduleId: string, userId: string) {
  return getDb().transaction(async (tx) => {
    // The live site and a test version can both see the same plan. The second
    // one waits here, and then finds that it is no longer due.
    await lockUser(tx, userId);
    const now = new Date();
    const [plan] = await tx
      .select()
      .from(schedules)
      .where(
        and(
          eq(schedules.id, scheduleId),
          eq(schedules.status, "active"),
          lte(schedules.nextRunAt, now),
        ),
      );
    if (!plan?.nextRunAt) return false;
    const { orderId, problem } = await orderNow(tx, plan, now);
    await tx
      .insert(scheduleRuns)
      .values({ scheduleId, plannedFor: plan.nextRunAt, orderId, problem });
    const next = nextRun(whenOf(plan), now);
    await tx
      .update(schedules)
      .set(next ? { nextRunAt: next } : { status: "ended", nextRunAt: null })
      .where(eq(schedules.id, scheduleId));
    return orderId !== undefined;
  });
}

/**
 * Places every order that is due, for everybody or for one user. It takes no
 * instructions, so calling it early or twice does nothing.
 */
export async function runDueSchedules(userId?: string) {
  const db = getDb();
  const now = new Date();
  const due = await db
    .select({ id: schedules.id, userId: schedules.userId })
    .from(schedules)
    .where(
      and(
        eq(schedules.status, "active"),
        lte(schedules.nextRunAt, now),
        userId === undefined ? undefined : eq(schedules.userId, userId),
      ),
    )
    .orderBy(asc(schedules.nextRunAt))
    .limit(200);
  let ordered = 0;
  for (const plan of due) {
    try {
      if (await runOne(plan.id, plan.userId)) ordered += 1;
    } catch (error) {
      // Nothing was saved, so the next check tries this one again.
      console.error(error);
    }
  }
  if (userId === undefined) {
    await db
      .delete(schedules)
      .where(
        and(
          eq(schedules.status, "draft"),
          lt(schedules.createdAt, new Date(now.getTime() - DRAFT_LIFETIME_MS)),
        ),
      );
  }
  return { due: due.length, ordered };
}
