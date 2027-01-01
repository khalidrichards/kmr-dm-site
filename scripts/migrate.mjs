// Brings a database up to date with the files in migrations/.
//   npm run db:local   the copy on this computer
//   npm run db:live    the live site
import { execFileSync } from "node:child_process";
import { LOCAL_DATABASE_ID } from "./database.ts";

const NAME = "kmr-dm-site";
const local = process.argv.includes("--local");

function cf(args, options) {
  return execFileSync("npx", ["cf", ...args], { encoding: "utf8", ...options });
}

function liveDatabaseId() {
  const found = JSON.parse(cf(["d1", "list", "--name", NAME]));
  const list = Array.isArray(found) ? found : found.result;
  const database = list.find((item) => item.name === NAME);
  if (!database) throw new Error("The live database does not exist yet. Run `npm run deploy` first.");
  return database.uuid;
}

try {
  const id = local ? LOCAL_DATABASE_ID : liveDatabaseId();
  cf(["d1", "migrations", "apply", id, ...(local ? ["--local"] : [])], { stdio: "inherit" });
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
