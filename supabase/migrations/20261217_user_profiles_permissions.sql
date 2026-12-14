-- Menú Semanal · permisos de user_profiles
-- Arregla "permission denied for table user_profiles" (amigos, solicitudes, buscador y
-- nombres en listas compartidas no cargaban). Ejecuta en Supabase → SQL Editor. Es idempotente.

-- 1) Permiso de tabla para usuarios con sesión iniciada (no para visitantes anónimos)
grant select, insert, update on public.user_profiles to authenticated;

-- 2) Reglas de acceso por fila
alter table public.user_profiles enable row level security;

-- Cualquier usuario con sesión puede ver nombre y usuario de los demás
-- (necesario para buscar amigos y mostrar quién está en una lista compartida)
drop policy if exists "user_profiles_select_authenticated" on public.user_profiles;
create policy "user_profiles_select_authenticated" on public.user_profiles
  for select to authenticated using (true);

-- Cada uno solo puede crear y modificar su propio perfil
drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own" on public.user_profiles
  for insert to authenticated with check (auth.uid() = id);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own" on public.user_profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

notify pgrst, 'reload schema';
