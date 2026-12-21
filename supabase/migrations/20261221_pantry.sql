-- Menú Semanal · inventario de casa ("En casa")
-- Ejecuta en Supabase → SQL Editor DESPUÉS de 20261215_shared_shopping_list.sql. Es idempotente.
-- El inventario pertenece al mismo hogar que la lista de la compra: quien comparte la lista
-- comparte también el inventario (misma función is_shopping_member).
-- Mientras no se ejecute, la app guarda el inventario solo en el navegador.

create table if not exists public.pantry_items (
  id          text primary key,
  list_owner  uuid        not null references auth.users (id) on delete cascade,
  name        text        not null,
  quantity    text,
  category    text        not null default 'otros',
  expires_on  date,
  added_by    uuid        default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists pantry_items_list_owner_idx on public.pantry_items (list_owner);

alter table public.pantry_items enable row level security;
drop policy if exists "pantry_items_member_all" on public.pantry_items;
create policy "pantry_items_member_all" on public.pantry_items
  for all to authenticated
  using (public.is_shopping_member(list_owner))
  with check (public.is_shopping_member(list_owner));

grant select, insert, update, delete on public.pantry_items to authenticated;

-- Tiempo real
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pantry_items') then
    alter publication supabase_realtime add table public.pantry_items;
  end if;
end $$;

notify pgrst, 'reload schema';
