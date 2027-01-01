-- Interest never holds a seat. Times are in seconds since 1970.
create table interests (
  game_id integer not null references games (id) on delete cascade,
  player_id integer not null references players (id) on delete cascade,
  note text not null,
  created_at integer not null,
  emailed_at integer, -- When the player was told that the game opened.
  primary key (game_id, player_id)
) strict, without rowid;

create table registrations (
  id integer primary key, -- Also the order of the waitlist.
  game_id integer not null references games (id) on delete cascade,
  player_id integer not null references players (id) on delete cascade,
  status text not null check (status in ('confirmed', 'waitlisted', 'withdrawn')),
  note text not null,
  signed_up_at integer not null,
  unique (game_id, player_id)
) strict;

-- The app checks this too. Here it holds no matter which code does the writing.
create trigger no_overbooking_on_insert before insert on registrations
when new.status = 'confirmed' and (select count(*) from registrations where game_id = new.game_id and status = 'confirmed')
  >= (select seats from games where id = new.game_id)
begin
  select raise(abort, 'the game is full');
end;
create trigger no_overbooking_on_update before update of status on registrations
when new.status = 'confirmed' and old.status <> 'confirmed'
  and (select count(*) from registrations where game_id = new.game_id and status = 'confirmed')
  >= (select seats from games where id = new.game_id)
begin
  select raise(abort, 'the game is full');
end;
