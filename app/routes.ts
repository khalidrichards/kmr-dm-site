import { index, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("games/:id", "routes/game.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-in/confirm", "routes/confirm.tsx"),
  route("profile", "routes/profile.tsx"),
  ...prefix("admin", [
    index("routes/admin/games.tsx"),
    route("players", "routes/admin/players.tsx"),
    route("games/new", "routes/admin/new-game.tsx"),
    route("games/:id", "routes/admin/edit-game.tsx"),
  ]),
] satisfies RouteConfig;
