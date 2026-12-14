-- Menú Semanal · lista de la compra compartida en tiempo real
-- Ejecuta este script en Supabase → SQL Editor. Incluye todo lo de 20261214_shopping_list.sql,
-- así que funciona tanto si ya ejecutaste aquel como si no.
-- Es idempotente: se puede ejecutar varias veces.

-- ─────────────────────────────────────────────────────────────
-- 0) Base: ingredientes y tabla de listas (lo mismo que 20261214_shopping_list.sql)
-- ─────────────────────────────────────────────────────────────
alter table public.meals
  add column if not exists ingredients text[] not null default '{}';

create table if not exists public.shopping_lists (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  items      jsonb       not null default '[]'::jsonb,
  staples    jsonb       not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.shopping_lists enable row level security;

drop policy if exists "shopping_lists_insert_own" on public.shopping_lists;
drop policy if exists "shopping_lists_update_own" on public.shopping_lists;
drop policy if exists "shopping_lists_delete_own" on public.shopping_lists;
create policy "shopping_lists_insert_own" on public.shopping_lists
  for insert with check (auth.uid() = user_id);
create policy "shopping_lists_update_own" on public.shopping_lists
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "shopping_lists_delete_own" on public.shopping_lists
  for delete using (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- 1) Miembros e invitaciones de cada lista
-- ─────────────────────────────────────────────────────────────
alter table public.shopping_lists
  add column if not exists members uuid[] not null default '{}',
  add column if not exists invited uuid[] not null default '{}',
  -- Artículos que se añaden solos cada semana (agua, leche…) y última semana en que se añadieron
  add column if not exists recurring jsonb not null default '[]'::jsonb,
  add column if not exists recurring_week text;

-- ─────────────────────────────────────────────────────────────
-- 2) Un artículo por fila (así dos personas pueden editar a la vez sin pisarse)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.shopping_items (
  id          text primary key,
  list_owner  uuid        not null references auth.users (id) on delete cascade,
  name        text        not null,
  quantity    text,
  category    text        not null default 'otros',
  checked     boolean     not null default false,
  source      text        not null default 'manual',
  for_meals   text[],
  added_by    uuid        default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists shopping_items_list_owner_idx on public.shopping_items (list_owner);

-- ¿El usuario actual puede ver/editar la lista de `owner`? (dueño o miembro)
create or replace function public.is_shopping_member(owner uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select auth.uid() = owner
      or exists (select 1 from public.shopping_lists l
                 where l.user_id = owner and auth.uid() = any (l.members));
$$;

alter table public.shopping_items enable row level security;
drop policy if exists "shopping_items_member_all" on public.shopping_items;
create policy "shopping_items_member_all" on public.shopping_items
  for all using (public.is_shopping_member(list_owner))
  with check (public.is_shopping_member(list_owner));

-- Los miembros e invitados también pueden ver la fila de la lista (para saber quién está)
drop policy if exists "shopping_lists_select_own" on public.shopping_lists;
drop policy if exists "shopping_lists_select_member" on public.shopping_lists;
create policy "shopping_lists_select_member" on public.shopping_lists
  for select using (auth.uid() = user_id or auth.uid() = any (members) or auth.uid() = any (invited));

-- Pasa los artículos que hubiera en el formato antiguo (jsonb) a la tabla nueva
insert into public.shopping_items (id, list_owner, name, quantity, category, checked, source, for_meals, added_by)
select coalesce(i->>'id', gen_random_uuid()::text),
       l.user_id,
       i->>'name',
       nullif(i->>'quantity', ''),
       coalesce(i->>'category', 'otros'),
       coalesce((i->>'checked')::boolean, false),
       coalesce(i->>'source', 'manual'),
       case when jsonb_typeof(i->'for_meals') = 'array'
            then array(select jsonb_array_elements_text(i->'for_meals')) end,
       l.user_id
from public.shopping_lists l
cross join lateral jsonb_array_elements(l.items) as i
where jsonb_typeof(l.items) = 'array' and i ? 'name'
on conflict (id) do nothing;
update public.shopping_lists set items = '[]'::jsonb where items <> '[]'::jsonb;

-- ─────────────────────────────────────────────────────────────
-- 3) Invitaciones (funciones con validación en el servidor)
-- ─────────────────────────────────────────────────────────────

-- Invitar a un amigo a mi lista
create or replace function public.invite_to_shopping_list(friend uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'No autenticado'; end if;
  if not exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.sender_id = auth.uid() and f.receiver_id = friend)
        or (f.sender_id = friend and f.receiver_id = auth.uid()))
  ) then
    raise exception 'Solo puedes invitar a tus amigos';
  end if;

  insert into public.shopping_lists (user_id, staples)
  values (auth.uid(), '["Leche","Huevos","Pan","Aceite de oliva","Fruta","Papel higiénico"]'::jsonb)
  on conflict (user_id) do nothing;

  update public.shopping_lists
     set invited = array_append(array_remove(invited, friend), friend),
         updated_at = now()
   where user_id = auth.uid()
     and not (friend = any (members));
end;
$$;

-- Quitar una invitación o a un miembro de mi lista
create or replace function public.remove_from_shopping_list(friend uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.shopping_lists
     set invited = array_remove(invited, friend),
         members = array_remove(members, friend),
         updated_at = now()
   where user_id = auth.uid();
$$;

-- Aceptar o rechazar una invitación. Al aceptar, sale de cualquier otra lista compartida.
create or replace function public.respond_shopping_invite(owner uuid, accept boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.shopping_lists where user_id = owner and auth.uid() = any (invited)) then
    raise exception 'La invitación ya no existe';
  end if;
  if accept then
    update public.shopping_lists
       set members = array_remove(members, auth.uid()), updated_at = now()
     where auth.uid() = any (members) and user_id <> owner;
  end if;
  update public.shopping_lists
     set invited = array_remove(invited, auth.uid()),
         members = case when accept then array_append(array_remove(members, auth.uid()), auth.uid()) else members end,
         updated_at = now()
   where user_id = owner;
end;
$$;

-- Salir de una lista compartida de otra persona
create or replace function public.leave_shopping_list(owner uuid)
returns void
language sql security definer set search_path = public
as $$
  update public.shopping_lists
     set members = array_remove(members, auth.uid()), updated_at = now()
   where user_id = owner;
$$;

grant execute on function public.is_shopping_member(uuid) to authenticated;
grant execute on function public.invite_to_shopping_list(uuid) to authenticated;
grant execute on function public.remove_from_shopping_list(uuid) to authenticated;
grant execute on function public.respond_shopping_invite(uuid, boolean) to authenticated;
grant execute on function public.leave_shopping_list(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 4) Tiempo real
-- ─────────────────────────────────────────────────────────────
do $$
begin
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shopping_items') then
    alter publication supabase_realtime add table public.shopping_items;
  end if;
  if not exists (select 1 from pg_publication_tables
                 where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'shopping_lists') then
    alter publication supabase_realtime add table public.shopping_lists;
  end if;
end $$;

notify pgrst, 'reload schema';
