-- Emails the gamemaster writes. Times are in seconds since 1970.
create table announcements (
  id integer primary key,
  audience text not null check (audience in ('news', 'players', 'interested')),
  -- Kept when a draft game is deleted, so that unsubscribe links in sent emails still work.
  game_id integer references games (id) on delete set null,
  subject text not null,
  message text not null,
  created_at integer not null,
  sent_at integer -- Empty while it is a draft.
) strict;

-- One row for each player an announcement was meant for, made at the moment of sending.
create table deliveries (
  announcement_id integer not null references announcements (id) on delete cascade,
  player_id integer not null references players (id) on delete cascade,
  token text not null unique default (lower(hex(randomblob(16)))), -- For the unsubscribe link.
  sent_at integer, -- Empty until Resend accepts the email.
  primary key (announcement_id, player_id)
) strict;
