import { env } from "cloudflare:workers";
import { Link } from "react-router";
import type { Route } from "./+types/home";

export async function loader() {
  const row = await env.DB.prepare("SELECT count(*) AS tables FROM sqlite_master WHERE name = 'players'").first<{
    tables: number;
  }>();
  return { databaseReady: row?.tables === 1 };
}

export default function Home({ loaderData }: Route.ComponentProps) {
  return (
    <main>
      <h1>KMR games</h1>
      <p>This is a test page. Games will be listed here soon.</p>
      <p>Database: {loaderData.databaseReady ? "connected" : "connected, but its tables are missing"}</p>
      <Link to="/sign-in">Sign in</Link>
    </main>
  );
}
