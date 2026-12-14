-- Menú Semanal · lista de la compra + ingredientes
-- Ejecuta este script una vez en Supabase → SQL Editor.
-- Es idempotente: puedes ejecutarlo varias veces sin problema.
-- Mientras no se ejecute, la app sigue funcionando: la lista se guarda en el navegador
-- (localStorage) y el campo "ingredientes" de las comidas no se guarda.

-- 1) Ingredientes por comida
alter table public.meals
  add column if not exists ingredients text[] not null default '{}';

-- 2) Una lista de la compra por usuario
create table if not exists public.shopping_lists (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  items      jsonb       not null default '[]'::jsonb,
  staples    jsonb       not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.shopping_lists enable row level security;

drop policy if exists "shopping_lists_select_own" on public.shopping_lists;
drop policy if exists "shopping_lists_insert_own" on public.shopping_lists;
drop policy if exists "shopping_lists_update_own" on public.shopping_lists;
drop policy if exists "shopping_lists_delete_own" on public.shopping_lists;

create policy "shopping_lists_select_own" on public.shopping_lists
  for select using (auth.uid() = user_id);
create policy "shopping_lists_insert_own" on public.shopping_lists
  for insert with check (auth.uid() = user_id);
create policy "shopping_lists_update_own" on public.shopping_lists
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "shopping_lists_delete_own" on public.shopping_lists
  for delete using (auth.uid() = user_id);

-- Refresca la caché del esquema de PostgREST para que la API vea los cambios al momento
notify pgrst, 'reload schema';
