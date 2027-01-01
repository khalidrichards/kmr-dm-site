// Shared by the scripts that work on the live database.
import { execFileSync } from "node:child_process";

const NAME = "kmr-dm-site";

export function cf(args, options) {
  return execFileSync("npx", ["cf", ...args], { encoding: "utf8", ...options });
}

export function liveDatabaseId() {
  const found = JSON.parse(cf(["d1", "list", "--name", NAME]));
  const list = Array.isArray(found) ? found : found.result;
  const database = list.find((item) => item.name === NAME);
  if (!database) throw new Error("The live database does not exist yet. Run `npm run deploy` first.");
  return database.uuid;
}
