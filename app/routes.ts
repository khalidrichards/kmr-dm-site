import { index, prefix, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("games/:id", "routes/game.tsx"),
  route("sign-in", "routes/sign-in.tsx"),
  route("sign-in/confirm", "routes/confirm.tsx"),
  route("profile", "routes/profile.tsx"),
  route("privacy", "routes/privacy.tsx"),
  route("unsubscribe", "routes/unsubscribe.tsx"),
  ...prefix("admin", [
    index("routes/admin/games.tsx"),
    route("players", "routes/admin/players.tsx"),
    route("announcements", "routes/admin/announcements.tsx"),
    route("announcements/new", "routes/admin/new-announcement.tsx"),
    route("announcements/:id", "routes/admin/announcement.tsx"),
    route("games/new", "routes/admin/new-game.tsx"),
    route("games/:id", "routes/admin/edit-game.tsx"),
  ]),
] satisfies RouteConfig;
