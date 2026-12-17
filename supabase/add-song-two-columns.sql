alter table public.items
add column if not exists two_columns boolean not null default false;
