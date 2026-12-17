alter table public.items
add column if not exists two_columns boolean not null default false;

alter table public.items
add column if not exists content_left text,
add column if not exists content_right text;
