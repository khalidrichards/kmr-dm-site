-- Games and their dates. Times are in seconds since 1970.
create table games (
  id integer primary key,
  title text not null,
  kind text not null check (kind in ('one-shot', 'campaign')),
  status text not null default 'draft'
    check (status in ('draft', 'gauging', 'open', 'closed', 'finished', 'cancelled')),
  system text not null,
  description text not null,
  experience text not null check (experience in ('any', 'new', 'some', 'experienced')),
  content_warnings text not null,
  cover_image_url text not null,
  seats integer not null check (seats between 1 and 6),
  location text not null, -- Private: only confirmed players may see it.
  created_at integer not null,
  updated_at integer not null
) strict;

create table game_sessions (
  id integer primary key,
  game_id integer not null references games (id) on delete cascade,
  starts_at integer not null,
  minutes integer not null check (minutes > 0)
) strict;

create index game_sessions_by_game on game_sessions (game_id, starts_at);

-- The app checks this too. Here it holds no matter which code does the writing.
create trigger open_games_need_a_date before update on games
when new.status = 'open' and not exists (select 1 from game_sessions where game_id = new.id)
begin
  select raise(abort, 'an open game needs a date');
end;
