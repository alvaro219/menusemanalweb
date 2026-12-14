-- Menú Semanal · día preferido para una comida
-- Ejecuta este script en Supabase → SQL Editor. Es idempotente.
-- Mientras no se ejecute, la app funciona igual pero no guarda el día preferido.

alter table public.meals
  add column if not exists preferred_day text;

notify pgrst, 'reload schema';
