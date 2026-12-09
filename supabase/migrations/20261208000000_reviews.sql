-- Reviews for Semi-Addicting Games. Anyone can read and post; nobody can edit
-- or delete through the API (no update/delete policies).
create table public.reviews (
  id bigint generated always as identity primary key,
  game text not null check (game ~ '^[a-z0-9-]{1,40}$'),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  rating smallint not null check (rating between 0 and 5),
  review text not null check (char_length(btrim(review)) between 3 and 500),
  created_at timestamptz not null default now()
);

create index reviews_created_at_idx on public.reviews (created_at desc);

alter table public.reviews enable row level security;

create policy "Anyone can read reviews"
  on public.reviews for select to anon, authenticated using (true);

-- Visitors must pick 1-5 stars. (Karen's 0-star seed review predates this rule.)
create policy "Anyone can post a review"
  on public.reviews for insert to anon, authenticated with check (rating between 1 and 5);

-- Visitors may only fill these columns, so they can't backdate created_at.
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;
grant insert (game, name, rating, review) on public.reviews to anon, authenticated;

-- The three reviews from the 2022 json-server backend.
insert into public.reviews (game, name, rating, review, created_at) values
  ('construction-zone', 'Bob-The-Builder', 5, 'Construction zone is amazing, that button....', '2022-12-01 12:00:00+00'),
  ('tictactoe', 'Karen', 0, 'Couldn''t win on last square', '2022-12-01 12:01:00+00'),
  ('hangman', 'Jason Voorhees', 3, 'too gruesome', '2022-12-01 12:02:00+00');
