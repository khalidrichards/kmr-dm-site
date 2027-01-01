-- Replaces Better Auth's tables with the three the site's own sign-in uses.
-- Times are in seconds since 1970. Tokens are stored only as SHA-256 hashes.
drop table "session";
drop table "account";
drop table "verification";
drop table "rateLimit";
drop table "user";

create table players (
  id integer primary key,
  email text not null unique,
  created_at integer not null
) strict;

create table sessions (
  token_hash text primary key,
  player_id integer not null references players (id) on delete cascade,
  expires_at integer not null
) strict, without rowid;

create table sign_in_links (
  token_hash text primary key,
  email text not null,
  ip text not null,
  expires_at integer not null
) strict, without rowid;
