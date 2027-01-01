import { isRouteErrorResponse, Link, Links, Meta, NavLink, Outlet, Scripts, ScrollRestoration } from "react-router";
import "./app.css";
import font from "./fonts/hanken-grotesk-latin.woff2?url";
import { getPlayer } from "./lib/auth.server";
import { pageMeta, SITE_NAME } from "./lib/site";
import type { Route } from "./+types/root";

export const meta: Route.MetaFunction = () => pageMeta();

export const links: Route.LinksFunction = () => [
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "preload", href: font, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
];

export async function loader({ request }: Route.LoaderArgs) {
  const player = await getPlayer(request);
  return { signedIn: player !== null, gamemaster: player?.gamemaster ?? false };
}

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="site-header">
      <div>
        <Link to="/" className="site-name">
          {SITE_NAME}
        </Link>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Games
          </NavLink>
          {children}
        </nav>
      </div>
    </header>
  );
}

export default function App({ loaderData: { signedIn, gamemaster } }: Route.ComponentProps) {
  return (
    <>
      <Header>
        {gamemaster && <NavLink to="/admin">Manage</NavLink>}
        {signedIn ? <NavLink to="/profile">Profile</NavLink> : <NavLink to="/sign-in">Sign in</NavLink>}
      </Header>
      <Outlet />
      <footer className="site-footer">
        <Link to="/privacy">Privacy</Link>
      </footer>
    </>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <>
      <Header />
      <main className="narrow">
        <h1>{missing ? "Page not found" : "Something went wrong"}</h1>
        <p>
          <a href="/">See all games</a>
        </p>
      </main>
    </>
  );
}
