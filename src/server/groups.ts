import { createHash, randomBytes } from "node:crypto";
import { and, asc, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, type Db } from "@/db/client";
import { dishes, groupItems, groupMembers, groupOrders, restaurants, users } from "@/db/schema";
import { dishProblem } from "@/domain/dish-rules";
import { dietInput, knownAllergens } from "@/domain/profile";
import { shares, SPLITS } from "@/domain/split";
import { findSessionUser, hashToken } from "./auth";
import { lineProblem, lockUser, summarise } from "./carts";
import { menuFor } from "./catalogue";
import { HttpError } from "./http";
import { countWebRequest, limitByAddress } from "./limits";
import {
  isChosen,
  issueConfirmation,
  newId,
  placeConfirmed,
  SECOND_CONFIRMATION_ABOVE,
  trackOrder,
  type Basket,
  type checkoutInput,
} from "./orders";
import { requireProfile, type Profile } from "./profiles";
import { choicesOf, priceOrder, type PayInput } from "./wallet";

const HOUR_MS = 60 * 60_000;
const DAY_MS = 24 * HOUR_MS;
const OPEN_FOR_MS = 3 * HOUR_MS;
/** With the host. Enough for an office lunch, and small enough to read. */
const MAX_PEOPLE = 10;
const MAX_PORTIONS_EACH = 10;

export const GROUP_COOKIE = "twiggy_friend";

export const startGroupInput = z.object({ restaurant_id: z.string().max(20) });
export const joinGroupInput = z.object({
  name: z.string().trim().min(1).max(40),
  diet: dietInput,
  allergens: knownAllergens,
});
export const splitInput = z.object({ split: z.enum(SPLITS) });
export const groupDishInput = z.object({
  dish_id: z.string().max(20),
  quantity: z.number().int().min(0).max(MAX_PORTIONS_EACH),
});

type Group = typeof groupOrders.$inferSelect;
type Member = typeof groupMembers.$inferSelect;
/** Who is looking: an account, a friend's browser, both or neither. */
export type Visitor = { userId?: string; browserHash?: string };
/** Null is the host. */
type Person = { member: Member | null };

export async function groupVisitor(request: NextRequest): Promise<Visitor> {
  const secret = request.cookies.get(GROUP_COOKIE)?.value;
  const user = await findSessionUser(request);
  if (user) await countWebRequest(user.id);
  else if (secret) await countWebRequest(hashToken(secret));
  else await limitByAddress(request, "group_view");
  return { userId: user?.id, browserHash: secret && hashToken(secret) };
}

const statusOf = (group: Group, now = new Date()) =>
  group.orderId ? "ordered" : group.closedAt || group.expiresAt <= now ? "closed" : "open";

async function findGroup(db: Db, groupId: string) {
  const [group] = await db.select().from(groupOrders).where(eq(groupOrders.id, groupId));
  if (!group) {
    throw new HttpError(404, "group_not_found", "This group order does not exist any more");
  }
  return group;
}

/** Changes to one group run one at a time, so a yes covers what was shown. */
async function lockOpenGroup(tx: Db, groupId: string) {
  await tx.select({ id: groupOrders.id }).from(groupOrders).where(eq(groupOrders.id, groupId)).for("update");
  const group = await findGroup(tx, groupId);
  if (statusOf(group) !== "open") {
    throw new HttpError(409, "group_closed", "This group order is closed");
  }
  return group;
}

const membersOf = (db: Db, groupId: string) =>
  db
    .select()
    .from(groupMembers)
    .where(eq(groupMembers.groupId, groupId))
    .orderBy(asc(groupMembers.createdAt), asc(groupMembers.id));

function findPerson(group: Group, members: Member[], visitor: Visitor): Person | null {
  if (visitor.userId === group.hostId) return { member: null };
  const member = members.find(({ browserHash }) => browserHash === visitor.browserHash);
  return member ? { member } : null;
}

function requirePerson(group: Group, members: Member[], visitor: Visitor) {
  const person = findPerson(group, members, visitor);
  if (!person) throw new HttpError(403, "join_first", "Join this group order first");
  return person;
}

function requireHost(group: Group, userId: string) {
  if (group.hostId !== userId) {
    throw new HttpError(403, "host_only", "Only the person who started this group can do that");
  }
}

/** The person's own diet and allergies, at the host's address. */
const rulesFor = ({ member }: Person, host: Profile): Profile =>
  member ? { ...host, diet: member.diet, allergens: member.allergens } : host;

async function loadLines(db: Db, groupId: string) {
  return db
    .select({
      memberId: groupItems.memberId,
      quantity: groupItems.quantity,
      dish: dishes,
      restaurant: restaurants,
    })
    .from(groupItems)
    .innerJoin(dishes, eq(dishes.id, groupItems.dishId))
    .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
    .where(eq(groupItems.groupId, groupId))
    .orderBy(asc(groupItems.id));
}

/** Everybody with what they ordered and what they pay. The host comes first. */
function billOf(group: Group, hostName: string, members: Member[], lines: Awaited<ReturnType<typeof loadLines>>, discount = 0) {
  const people = [{ id: null, name: hostName, paidAt: null }, ...members].map(({ id, name, paidAt }) => {
    const mine = lines.filter(({ memberId }) => memberId === id);
    const total = mine.reduce((sum, { dish, quantity }) => sum + dish.price * quantity, 0);
    return { id, name, paidAt, lines: mine, total };
  });
  const parts = shares(group.split, people.map(({ total }) => total), discount);
  return people.map((person, i) => ({ ...person, share: parts[i] }));
}

/** Friends' names and food rules are personal, so nothing is kept for long. */
export const removeOldGroups = () =>
  getDb()
    .delete(groupOrders)
    .where(lt(groupOrders.createdAt, new Date(Date.now() - DAY_MS)));

/** Starts a group, or returns the one that is already open there. */
export async function startGroup(
  hostId: string,
  { restaurant_id }: z.output<typeof startGroupInput>,
) {
  await removeOldGroups();
  return getDb().transaction(async (tx) => {
    await lockUser(tx, hostId);
    const host = await requireProfile(hostId, tx);
    const [restaurant] = await tx.select().from(restaurants).where(eq(restaurants.id, restaurant_id));
    if (!restaurant) throw new HttpError(404, "restaurant_not_found", "No such restaurant");
    if (restaurant.city !== host.city) {
      throw new HttpError(409, "out_of_area", `${restaurant.name} does not deliver to ${host.city}`);
    }
    if (!restaurant.isOpen) {
      throw new HttpError(409, "restaurant_closed", `${restaurant.name} is closed right now`);
    }
    const [open] = await tx
      .select({ id: groupOrders.id })
      .from(groupOrders)
      .where(
        and(
          eq(groupOrders.hostId, hostId),
          eq(groupOrders.restaurantId, restaurant_id),
          isNull(groupOrders.closedAt),
          isNull(groupOrders.orderId),
          gt(groupOrders.expiresAt, new Date()),
        ),
      );
    if (open) return { group_id: open.id };
    const id = newId("grp");
    await tx.insert(groupOrders).values({
      id,
      hostId,
      restaurantId: restaurant_id,
      expiresAt: new Date(Date.now() + OPEN_FOR_MS),
    });
    return { group_id: id };
  });
}

/** What this visitor may see. Nobody sees another person's diet or address. */
export async function viewGroup(groupId: string, visitor: Visitor) {
  const db = getDb();
  const group = await findGroup(db, groupId);
  const [members, lines, host, [names]] = await Promise.all([
    membersOf(db, groupId),
    loadLines(db, groupId),
    requireProfile(group.hostId),
    db
      .select({ host: users.name, restaurant: restaurants.name })
      .from(users)
      .innerJoin(restaurants, eq(restaurants.id, group.restaurantId))
      .where(eq(users.id, group.hostId)),
  ]);
  const you = findPerson(group, members, visitor);
  const order = you && group.orderId ? await trackOrder(group.hostId, group.orderId) : null;
  const discount = order?.payment?.discount ?? 0;
  const people = billOf(group, names.host, members, lines, discount).map(
    ({ id, name, lines: mine, total, share, paidAt }) => ({
      member_id: id,
      name,
      is_host: id === null,
      is_you: you !== null && (you.member?.id ?? null) === id,
      items: mine.map(({ dish, quantity }) => ({
        dish_id: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
        line_total: dish.price * quantity,
      })),
      total,
      share,
      has_paid: paidAt !== null,
    }),
  );
  return {
    group_id: group.id,
    restaurant: { id: group.restaurantId, name: names.restaurant },
    host_name: names.host,
    status: statusOf(group),
    split: group.split,
    expires_at: group.expiresAt.toISOString(),
    you: you && { name: you.member?.name ?? names.host, is_host: you.member === null },
    /** Only for people who joined. */
    people: you ? people : [],
    people_count: people.length,
    total: you ? summarise(lines, host).total : null,
    discount,
    order: order && { status: order.status, minutes_left: order.minutes_left },
  };
}

/** The menu with the visitor's own food rules, or null before they joined. */
export async function groupMenu(groupId: string, visitor: Visitor) {
  const db = getDb();
  const group = await findGroup(db, groupId);
  const you = findPerson(group, await membersOf(db, groupId), visitor);
  if (!you) return null;
  return menuFor(rulesFor(you, await requireProfile(group.hostId)), group.restaurantId);
}

/** Adds a friend. The cookie is their key, so no account is needed. */
export async function joinGroup(
  groupId: string,
  visitor: Visitor,
  input: z.output<typeof joinGroupInput>,
) {
  const secret = randomBytes(32).toString("base64url");
  // One browser keeps one key, so it can be in several groups.
  const browserHash = visitor.browserHash ?? hashToken(secret);
  await getDb().transaction(async (tx) => {
    const group = await lockOpenGroup(tx, groupId);
    const members = await membersOf(tx, groupId);
    if (findPerson(group, members, { ...visitor, browserHash })) {
      throw new HttpError(409, "already_joined", "You are already in this group order");
    }
    if (members.length + 1 >= MAX_PEOPLE) {
      throw new HttpError(409, "group_full", `A group order can have ${MAX_PEOPLE} people`);
    }
    await tx.insert(groupMembers).values({ groupId, browserHash, ...input });
  });
  return {
    group: await viewGroup(groupId, { ...visitor, browserHash }),
    newSecret: visitor.browserHash ? null : secret,
  };
}

export function rememberFriend(response: NextResponse, secret: string | null) {
  if (secret === null) return response;
  response.cookies.set(GROUP_COOKIE, secret, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAY_MS / 1000,
  });
  return response;
}

/** Sets how many of a dish the visitor wants. Nobody can change others' food. */
export async function setGroupDish(
  groupId: string,
  visitor: Visitor,
  { dish_id, quantity }: z.output<typeof groupDishInput>,
) {
  await getDb().transaction(async (tx) => {
    const group = await lockOpenGroup(tx, groupId);
    const you = requirePerson(group, await membersOf(tx, groupId), visitor);
    const memberId = you.member?.id ?? null;
    const isMine = and(
      eq(groupItems.groupId, groupId),
      memberId === null ? isNull(groupItems.memberId) : eq(groupItems.memberId, memberId),
      eq(groupItems.dishId, dish_id),
    );
    if (quantity === 0) {
      await tx.delete(groupItems).where(isMine);
      return;
    }
    const [line] = await tx
      .select({ dish: dishes, restaurant: restaurants })
      .from(dishes)
      .innerJoin(restaurants, eq(restaurants.id, dishes.restaurantId))
      .where(and(eq(dishes.id, dish_id), eq(dishes.restaurantId, group.restaurantId)));
    if (!line) throw new HttpError(404, "dish_not_found", "That dish is not on this menu");
    const problem = lineProblem(line, rulesFor(you, await requireProfile(group.hostId, tx)));
    if (problem) throw new HttpError(409, problem.code, problem.message);

    const others = (await loadLines(tx, groupId)).filter(
      (one) => one.memberId === memberId && one.dish.id !== dish_id,
    );
    if (others.reduce((sum, one) => sum + one.quantity, quantity) > MAX_PORTIONS_EACH) {
      throw new HttpError(409, "too_many", `Each person can add ${MAX_PORTIONS_EACH} portions`);
    }
    await tx
      .insert(groupItems)
      .values({ groupId, memberId, dishId: dish_id, quantity })
      .onConflictDoUpdate({
        target: [groupItems.groupId, groupItems.memberId, groupItems.dishId],
        set: { quantity: sql`excluded.quantity` },
      });
  });
  return viewGroup(groupId, visitor);
}

/** The host can remove a friend, together with their dishes. */
export async function removeMember(groupId: string, hostId: string, memberId: string) {
  await getDb().transaction(async (tx) => {
    const group = await lockOpenGroup(tx, groupId);
    requireHost(group, hostId);
    const removed = await tx
      .delete(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.id, memberId)))
      .returning({ id: groupMembers.id });
    if (removed.length === 0) throw new HttpError(404, "not_in_group", "That person is not in this group");
  });
  return viewGroup(groupId, { userId: hostId });
}

export async function closeGroup(groupId: string, hostId: string) {
  await getDb().transaction(async (tx) => {
    const group = await lockOpenGroup(tx, groupId);
    requireHost(group, hostId);
    await tx.update(groupOrders).set({ closedAt: new Date() }).where(eq(groupOrders.id, groupId));
  });
  return viewGroup(groupId, { userId: hostId });
}

/** The host decides how the bill is shared, and everybody sees it. */
export async function setSplit(groupId: string, hostId: string, { split }: z.output<typeof splitInput>) {
  await getDb().transaction(async (tx) => {
    const group = await lockOpenGroup(tx, groupId);
    requireHost(group, hostId);
    await tx.update(groupOrders).set({ split }).where(eq(groupOrders.id, groupId));
  });
  return viewGroup(groupId, { userId: hostId });
}

/** A friend says that they paid the host back. Demo only: no money moves. */
export async function markPaid(groupId: string, visitor: Visitor) {
  const db = getDb();
  const group = await findGroup(db, groupId);
  const { member } = requirePerson(group, await membersOf(db, groupId), visitor);
  const { people, order } = await viewGroup(groupId, visitor);
  const share = people.find(({ is_you }) => is_you)?.share ?? 0;
  if (!member || share === 0 || !order || order.status === "CANCELLED") {
    throw new HttpError(409, "nothing_to_pay", "There is nothing for you to pay");
  }
  await db.update(groupMembers).set({ paidAt: new Date() }).where(eq(groupMembers.id, member.id));
  return viewGroup(groupId, visitor);
}

/** Checks every dish against the person who wants it, and adds them up. */
async function loadBasket(tx: Db, hostId: string, groupId: string) {
  const group = await lockOpenGroup(tx, groupId);
  requireHost(group, hostId);
  const host = await requireProfile(hostId, tx);
  const members = await membersOf(tx, groupId);
  const lines = await loadLines(tx, groupId);
  for (const line of lines) {
    const member = members.find(({ id }) => id === line.memberId) ?? null;
    const place = lineProblem(line, { ...host, diet: "nonveg", allergens: [] });
    if (place) throw new HttpError(409, place.code, place.message);
    if (dishProblem(line.dish, rulesFor({ member }, host))) {
      // The host does not get to read a friend's allergies here.
      const whose = member ? `${member.name}'s` : "your";
      throw new HttpError(409, "dish_not_allowed", `${line.dish.name} does not fit ${whose} food rules any more`);
    }
  }

  // Two people can want the same dish, and an order has one line for it.
  const byDish = new Map<string, (typeof lines)[number]>();
  for (const line of lines) {
    const same = byDish.get(line.dish.id);
    byDish.set(line.dish.id, { ...line, quantity: line.quantity + (same?.quantity ?? 0) });
  }
  const cart = summarise([...byDish.values()], host);
  const { restaurant, etaMinutes } = cart;
  if (!restaurant || etaMinutes === null) {
    throw new HttpError(409, "empty_cart", "Nobody has added a dish yet");
  }
  const { address, lat, lng } = host;
  const wanted = lines.map(({ memberId, dish, quantity }) => [memberId, dish.id, quantity, dish.price]);
  const hash = createHash("sha256")
    .update(JSON.stringify(["group", groupId, group.split, wanted.map(String).sort(), address, lat, lng]))
    .digest("hex");
  const basket: Basket = { cart: { ...cart, restaurant, etaMinutes }, address, hash };
  return { ...basket, group, members, lines };
}

export async function previewGroup(groupId: string, hostId: string, pay: PayInput = {}) {
  return getDb().transaction(async (tx) => {
    await lockUser(tx, hostId);
    const { cart, address, hash, group, members, lines } = await loadBasket(tx, hostId, groupId);
    const [host] = await tx.select({ name: users.name }).from(users).where(eq(users.id, hostId));
    const payment = await priceOrder(tx, hostId, cart.total, choicesOf(pay));
    return {
      ...(await issueConfirmation(tx, hostId, hash, 1, pay)),
      needs_second_confirmation: cart.total > SECOND_CONFIRMATION_ABOVE,
      restaurant: { id: cart.restaurant.id, name: cart.restaurant.name },
      items: cart.lines.map(({ dish, quantity }) => ({
        dish_id: dish.id,
        name: dish.name,
        price: dish.price,
        quantity,
        line_total: dish.price * quantity,
      })),
      total: cart.total,
      split: group.split,
      shares: billOf(group, host.name, members, lines, payment.discount)
        .filter(({ share }) => share > 0)
        .map(({ id, name, share }) => ({ member_id: id, name, share })),
      eta_minutes: cart.etaMinutes,
      address,
      ...(isChosen(pay) && { payment }),
    };
  });
}

/** Same rules as any other order: a valid id, and a second yes above ₹2,000. */
export const placeGroup = (
  groupId: string,
  hostId: string,
  input: z.output<typeof checkoutInput>,
) =>
  placeConfirmed(
    hostId,
    input,
    (tx) => loadBasket(tx, hostId, groupId),
    async (tx, orderId) => {
      await tx.update(groupOrders).set({ orderId }).where(eq(groupOrders.id, groupId));
    },
  );
