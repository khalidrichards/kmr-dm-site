// Takes the live database back to an earlier moment, up to 7 days ago on the free plan.
//   npm run db:restore -- 15                  to 15 minutes ago
//   npm run db:restore -- "2027-01-02 18:30"  to a time on this computer's clock
//   npm run db:restore -- <bookmark>          undoes a restore; each restore prints this command
import { createInterface } from "node:readline/promises";
import { cf, liveDatabaseId } from "./live.mjs";

const [target = ""] = process.argv.slice(2);
const isBookmark = /^[0-9a-f]{8}-[0-9a-f-]+$/i.test(target);
const time = /^\d{1,5}$/.test(target) ? Date.now() - Number(target) * 60_000 : Date.parse(target);

function stop(message) {
  console.error(message);
  process.exit(1);
}

if (!isBookmark) {
  if (Number.isNaN(time)) stop('Say when to go back to: a number of minutes, or a time such as "2027-01-02 18:30".');
  if (time > Date.now()) stop("That time has not happened yet.");
  if (time < Date.now() - 7 * 24 * 3600_000) stop("The free plan goes back 7 days at most.");
}

try {
  const id = liveDatabaseId();
  const current = JSON.parse(cf(["d1", "time-travel", "get-bookmark", id]));
  const undo = current.bookmark ?? current.result?.bookmark;
  if (!undo) throw new Error("Cloudflare did not say where the database is now, so nothing was changed.");

  console.log(`This takes the live site back to ${isBookmark ? `bookmark ${target}` : new Date(time).toLocaleString()}.`);
  console.log("Everything saved since then is lost, including sign-ups, and accounts deleted since then come back.");
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question('Type "restore" to go ahead: ');
  ask.close();
  if (answer.trim() !== "restore") stop("Nothing was changed.");

  console.log(`\nTo undo this restore, run:\n  npm run db:restore -- ${undo}\n`);
  const to = isBookmark ? ["--bookmark", target] : ["--timestamp", new Date(time).toISOString()];
  cf(["d1", "time-travel", "restore", id, ...to, "--force"], { stdio: "inherit" });
  console.log("\nDone. If the site's tables changed since then, also run `npm run db:live`.");
} catch (error) {
  stop(error.message);
}
