-- What players say about themselves. An empty name means the profile is not filled in yet.
alter table players add column name text not null default '';
alter table players add column pronouns text not null default '';
alter table players add column bio text not null default '';
alter table players add column experience text not null default ''
  check (experience in ('', 'new', 'some', 'experienced'));
alter table players add column place text not null default ''
  check (place in ('', 'online', 'in-person', 'anywhere'));
alter table players add column wants_game_emails integer not null default 0
  check (wants_game_emails in (0, 1));
