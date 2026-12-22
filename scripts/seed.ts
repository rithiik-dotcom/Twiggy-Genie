import { existsSync } from "node:fs";
import { getDb } from "../src/db/client";
import { seed } from "../src/db/seed";

if (existsSync(".env")) process.loadEnvFile(".env");

seed(getDb()).then(
  (counts) => {
    console.log(
      `Imported ${counts.restaurants} restaurants and ${counts.dishes} dishes`,
    );
    process.exit(0);
  },
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
