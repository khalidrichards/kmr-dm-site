// Brings a database up to date with the files in migrations/.
//   npm run db:local   the copy on this computer
//   npm run db:live    the live site
import { LOCAL_DATABASE_ID } from "./database.ts";
import { cf, liveDatabaseId } from "./live.mjs";

const local = process.argv.includes("--local");

try {
  const id = local ? LOCAL_DATABASE_ID : liveDatabaseId();
  cf(["d1", "migrations", "apply", id, ...(local ? ["--local"] : [])], { stdio: "inherit" });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
