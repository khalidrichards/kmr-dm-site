// First-time setup of the live site. Safe to run again: it keeps existing settings.
import { execSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

const FILE = ".env.live";

if (!existsSync(FILE)) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const email = (await ask.question("Email address you will sign in with as gamemaster: ")).trim();
  const key = (await ask.question("Resend API key (starts with re_): ")).trim();
  const webhook = (await ask.question("Discord webhook URL: ")).trim();
  ask.close();
  if (!/^[^\s@$"']+@[^\s@$"']+$/.test(email)) {
    console.error("That does not look like an email address. Nothing was changed.");
    process.exit(1);
  }
  if (!/^re_\w+$/.test(key)) {
    console.error("That does not look like a Resend API key. Nothing was changed.");
    process.exit(1);
  }
  if (!/^https:\/\/discord\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(webhook)) {
    console.error("That does not look like a Discord webhook URL. Nothing was changed.");
    process.exit(1);
  }
  writeFileSync(FILE, `GM_EMAIL=${email}\nRESEND_API_KEY=${key}\nDISCORD_WEBHOOK_URL=${webhook}\n`, { mode: 0o600 });
  console.log(`Saved to ${FILE}. This file stays on your computer and is never committed.`);
}

try {
  execSync("npm run deploy", { stdio: "inherit" }); // Also creates the database.
  execSync("npm run db:live", { stdio: "inherit" });
} catch {
  console.error("\nSetup stopped. Fix the problem shown above, then run `npm run setup` again.");
  process.exit(1);
}
