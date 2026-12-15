-- Menú Semanal · privacidad de user_profiles
-- Ejecuta en Supabase → SQL Editor DESPUÉS de publicar la versión del menú que lee los
-- perfiles con get_my_profile() y search_users(). Es idempotente.
--
-- Por qué: user_profiles es compartida con La Codicia del Sabio. Allí, de los demás solo se
-- puede leer id, nombre visible, avatar y rol (profiles_privacy_after_update.sql). El
-- username se genera a partir del email, y el perfil guarda la suscripción, la referencia
-- de pago y las preferencias, así que no debe leerse entero.
-- 20261217_user_profiles_permissions.sql lo deshizo con un GRANT SELECT de toda la tabla, y
-- además dejaba crearse un perfil a mano eligiendo el rol (el trigger que protege el rol
-- solo actúa al modificar, no al crear).
--
-- Qué sigue funcionando en el menú:
--   · Tu perfil completo (con tu @usuario): get_my_profile().
--   · El buscador de amigos por nombre o usuario: search_users() (busca por usuario, pero
--     no lo devuelve).
--   · Nombres y avatares de amigos, solicitudes, menús y listas compartidas: columnas
--     públicas.
--   · Cambiar tu nombre visible y tus colores: el permiso de UPDATE se queda.

-- 1) Leer: de los demás, solo las columnas públicas
revoke select on public.user_profiles from anon, authenticated;
grant select (id, display_name, avatar_url, role) on public.user_profiles to authenticated;

-- 2) Crear: los perfiles los crea el trigger de alta (handle_new_user); nadie a mano
revoke insert on public.user_profiles from anon, authenticated;
drop policy if exists "user_profiles_insert_own" on public.user_profiles;

notify pgrst, 'reload schema';

-- Comprobación: debe salir solo avatar_url, display_name, id, role
select att.attname
from pg_attribute att
cross join lateral aclexplode(att.attacl) a
join pg_roles g on g.oid = a.grantee
where att.attrelid = 'public.user_profiles'::regclass
  and g.rolname = 'authenticated' and a.privilege_type = 'SELECT'
order by 1;
