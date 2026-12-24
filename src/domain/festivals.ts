/** The festival or season in India on a given day. It changes with the date. */

export type Scene =
  | "snow"
  | "fireworks"
  | "kites"
  | "balloons"
  | "colours"
  | "crescent"
  | "garland"
  | "flowers"
  | "lamps"
  | "bonfire"
  | "sun"
  | "rain"
  | "leaves";

type Mood = {
  id: string;
  /** Which drawing moves behind the words. */
  scene: Scene;
  line: string;
  /** Dishes from our menus, best first. Diet and allergies are checked later. */
  dishes: string[];
};
type Festival = Mood & {
  name: string;
  greeting: string;
  /** The new moon decides, so the day can still move by one. */
  byMoon?: true;
  /** First day shown, the day itself, last day shown. Without a year: every year. */
  days: [from: string, day: string, to: string][];
};

const SWEETS = ["Gulab Jamun", "Rasmalai", "Fruit Custard"];
const VEG_FEAST = ["Veg Thali", "Paneer Butter Masala", "Paneer Biryani", "Veg Dum Biryani", "Kadai Paneer", "Masala Dosa", "Millet Khichdi"];
const SHORT_EATS = ["Pani Puri", "Bhel Puri", "Pav Bhaji", "Vada Pav", "Sprouts Chaat", "Medu Vada"];
const GRAND_MEALS = ["Hyderabadi Chicken Biryani", "Mutton Biryani", "Rogan Josh", "Butter Chicken"];

/**
 * Days that follow the moon are written out for 2027. Sources: the central
 * government's holiday list for 2027 and Drik Panchang. Where calendars differ
 * by a day, both days are inside the range. The first match wins.
 */
export const FESTIVALS: Festival[] = [
  {
    id: "christmas",
    name: "Christmas",
    greeting: "Merry Christmas",
    line: "Something warm and something sweet for the day.",
    scene: "snow",
    days: [["12-18", "12-25", "12-26"]],
    dishes: ["Chocolate Brownie", "Fruit Custard", "Grilled Chicken Bowl", "Paneer Tikka Salad", "Mutton Biryani", "Rogan Josh", ...VEG_FEAST],
  },
  {
    id: "new-year",
    name: "New Year",
    greeting: "Happy New Year",
    line: "Good food for a long night and a fresh start.",
    scene: "fireworks",
    days: [["12-27", "01-01", "01-03"]],
    dishes: ["Chilli Paneer", "Chicken Kathi Roll", "Chocolate Brownie", "Hyderabadi Chicken Biryani", "Veg Hakka Noodles", "Paneer Biryani", "Pav Bhaji", ...VEG_FEAST],
  },
  {
    id: "sankranti",
    name: "Sankranti and Pongal",
    greeting: "Happy Sankranti and Pongal",
    line: "Kites are up. Here is a plate to share.",
    scene: "kites",
    days: [["01-10", "01-14", "01-16"]],
    dishes: ["Peanut Chikki", "Medu Vada", "Millet Khichdi", "Lemon Rice", ...VEG_FEAST],
  },
  {
    id: "republic-day",
    name: "Republic Day",
    greeting: "Happy Republic Day",
    line: "Favourites from every corner of India.",
    scene: "balloons",
    days: [["01-24", "01-26", "01-26"]],
    dishes: ["Pav Bhaji", "Masala Dosa", "Chole Bhature", "Hyderabadi Chicken Biryani", ...VEG_FEAST],
  },
  {
    id: "eid",
    name: "Eid",
    greeting: "Eid Mubarak",
    line: "Biryani, rich curries and something sweet.",
    scene: "crescent",
    byMoon: true,
    days: [
      ["2027-03-08", "2027-03-10", "2027-03-12"],
      ["2027-05-15", "2027-05-17", "2027-05-19"],
    ],
    dishes: [...GRAND_MEALS, "Rasmalai", "Veg Dum Biryani", ...VEG_FEAST],
  },
  {
    id: "holi",
    name: "Holi",
    greeting: "Happy Holi",
    line: "Chaat and sweets between the colours.",
    scene: "colours",
    days: [["2027-03-18", "2027-03-22", "2027-03-23"]],
    dishes: ["Gulab Jamun", "Pani Puri", "Rasmalai", ...SHORT_EATS, ...VEG_FEAST],
  },
  {
    id: "ugadi",
    name: "Ugadi and Gudi Padwa",
    greeting: "Happy Ugadi and Gudi Padwa",
    line: "A new year deserves a full plate.",
    scene: "garland",
    days: [["2027-04-04", "2027-04-07", "2027-04-07"]],
    dishes: ["Lemon Rice", "Medu Vada", "Rasmalai", ...VEG_FEAST],
  },
  {
    id: "independence-day",
    name: "Independence Day",
    greeting: "Happy Independence Day",
    line: "Favourites from every corner of India.",
    scene: "balloons",
    days: [["08-13", "08-15", "08-15"]],
    dishes: ["Vada Pav", "Masala Dosa", "Chole Bhature", "Hyderabadi Chicken Biryani", ...VEG_FEAST],
  },
  {
    id: "raksha-bandhan",
    name: "Raksha Bandhan",
    greeting: "Happy Raksha Bandhan",
    line: "Something sweet for your brother or sister.",
    scene: "garland",
    days: [["2027-08-16", "2027-08-17", "2027-08-17"]],
    dishes: [...SWEETS, "Pav Bhaji", ...VEG_FEAST],
  },
  {
    id: "janmashtami",
    name: "Janmashtami",
    greeting: "Happy Janmashtami",
    line: "Milk sweets and vegetarian plates.",
    scene: "garland",
    days: [["2027-08-22", "2027-08-24", "2027-08-25"]],
    dishes: ["Rasmalai", "Fruit Custard", ...VEG_FEAST],
  },
  {
    id: "onam",
    name: "Onam",
    greeting: "Happy Onam",
    line: "A full plate, just as the day should be.",
    scene: "flowers",
    days: [["2027-09-10", "2027-09-12", "2027-09-13"]],
    dishes: ["Veg Thali", "Lemon Rice", "Medu Vada", "Idli Sambar", ...VEG_FEAST],
  },
  {
    id: "ganesh-chaturthi",
    name: "Ganesh Chaturthi",
    greeting: "Happy Ganesh Chaturthi",
    line: "Sweets first, then vegetarian plates.",
    scene: "garland",
    days: [["2027-09-01", "2027-09-04", "2027-09-14"]],
    dishes: [...SWEETS, "Vada Pav", ...VEG_FEAST],
  },
  {
    id: "navratri",
    name: "Navratri",
    greeting: "Happy Navratri",
    line: "Vegetarian plates for nine nights of dancing.",
    scene: "garland",
    days: [["2027-09-28", "2027-09-30", "2027-10-08"]],
    dishes: ["Paneer Tikka Salad", "Rasmalai", ...VEG_FEAST],
  },
  {
    id: "dussehra",
    name: "Dussehra",
    greeting: "Happy Dussehra",
    line: "A feast for the family table.",
    scene: "fireworks",
    days: [["2027-10-09", "2027-10-09", "2027-10-10"]],
    dishes: ["Gulab Jamun", ...VEG_FEAST],
  },
  {
    id: "diwali",
    name: "Diwali",
    greeting: "Happy Diwali",
    line: "Sweets to share and a feast for the family.",
    scene: "lamps",
    days: [["2027-10-22", "2027-10-29", "2027-10-31"]],
    dishes: [...SWEETS, ...VEG_FEAST],
  },
];

const SEASONS: (Mood & { title: string; months: number[] })[] = [
  {
    id: "winter",
    title: "Winter evenings",
    line: "Hot, rich plates for the cold.",
    scene: "bonfire",
    months: [12, 1, 2],
    dishes: ["Rogan Josh", "Dal Makhani", "Aloo Paratha", "Millet Khichdi", "Veg Manchurian", "Idli Sambar", "Gulab Jamun"],
  },
  {
    id: "summer",
    title: "Hot summer days",
    line: "Light plates that do not slow you down.",
    scene: "sun",
    months: [3, 4, 5],
    dishes: ["Fruit Custard", "Quinoa Salad", "Sprouts Chaat", "Bhel Puri", "Lemon Rice", "Idli Sambar"],
  },
  {
    id: "monsoon",
    title: "Rainy day food",
    line: "Crisp snacks and hot bowls for the rain.",
    scene: "rain",
    months: [6, 7, 8, 9],
    dishes: ["Vada Pav", "Medu Vada", "Pav Bhaji", "Veg Manchurian", "Fish Fry", "Masala Dosa"],
  },
  {
    id: "autumn",
    title: "Cool evenings are back",
    line: "Good weather for a slow dinner.",
    scene: "leaves",
    months: [10, 11],
    dishes: ["Butter Chicken", "Kadai Paneer", "Paneer Biryani", "Chole Bhature", "Mysore Masala Dosa", "Fish Fry"],
  },
];

export type Today = Pick<Mood, "id" | "scene" | "line" | "dishes"> & { title: string };

/** All six cities share one clock. Gives a day such as 2026-12-25. */
const dayInIndia = (now: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Puts a year on a range. New Year starts in one year and ends in the next. */
function withYear(range: Festival["days"][number], year: number) {
  if (range[0].length > 5) return range;
  const [from] = range;
  return range.map((day) => `${day < from ? year + 1 : year}-${day}`);
}

function title({ name, greeting, byMoon }: Festival, daysLeft: number) {
  if (daysLeft <= 0) return `${greeting}!`;
  const are = name.includes(" and ") ? "are" : "is";
  if (byMoon) return `${name} ${are} almost here`;
  return `${name} ${are} ${daysLeft === 1 ? "tomorrow" : `in ${daysLeft} days`}`;
}

/** The festival being celebrated, or about to be. Null on ordinary days. */
export function festivalOn(now: Date): Today | null {
  const today = dayInIndia(now);
  const year = Number(today.slice(0, 4));
  for (const festival of FESTIVALS) {
    for (const range of festival.days) {
      for (const start of [year - 1, year]) {
        const [from, day, to] = withYear(range, start);
        if (today < from || today > to) continue;
        const { id, scene, line, dishes } = festival;
        return { id, scene, line, dishes, title: title(festival, daysBetween(today, day)) };
      }
    }
  }
  return null;
}

export function seasonOn(now: Date): Today {
  const month = Number(dayInIndia(now).slice(5, 7));
  const season = SEASONS.find(({ months }) => months.includes(month)) ?? SEASONS[0];
  const { id, scene, line, dishes, title } = season;
  return { id, scene, line, dishes, title };
}

/**
 * What to celebrate now. `preview` shows any other one, for a look ahead:
 * it comes from the address, so an unknown name is ignored.
 */
export function celebrationOn(now: Date, preview?: string): Today {
  const festival = FESTIVALS.find(({ id }) => id === preview);
  if (festival) return { ...festival, title: title(festival, 0) };
  const season = SEASONS.find(({ id }) => id === preview);
  if (season) return season;
  return festivalOn(now) ?? seasonOn(now);
}
