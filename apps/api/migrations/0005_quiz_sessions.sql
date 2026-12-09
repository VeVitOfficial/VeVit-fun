-- Rozehrané kvízy odhadovacích her (D-024).
--
-- Správné odpovědi jsou ve sloupci `state` a ven z API nikdy nejdou.
-- Žebříček se zapisuje jen z hodnoceného pokusu: jeden na hráče, hru a den.

create table if not exists games.quiz_sessions (
  id          uuid primary key,
  user_id     text references games.users(id) on delete cascade,
  game_slug   text not null,
  mode        text not null,
  day         date not null,
  ranked      boolean not null default false,
  step        integer not null default 0,
  score       integer not null default 0,
  done        boolean not null default false,
  state       jsonb not null,
  run_id      uuid,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists quiz_sessions_ranked_idx
  on games.quiz_sessions (user_id, game_slug, day) where ranked;

create index if not exists quiz_sessions_created_idx
  on games.quiz_sessions (created_at);

alter table games.quiz_sessions enable row level security;
alter table games.quiz_sessions force row level security;
revoke all on games.quiz_sessions from anon, authenticated;
