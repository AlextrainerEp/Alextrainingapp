-- Microciclo de cada sesión de fuerza (se importa de la plantilla Excel y se edita en el editor de sesión).
-- Ejecutar en el SQL editor de Supabase ANTES de usar la versión de la app que lo incluye.
-- No requiere cambios en RLS: la columna hereda las políticas de la tabla sesiones.
alter table public.sesiones add column if not exists microciclo text;

-- Recarga la caché de esquema de la API (si tarda en reconocer la columna)
notify pgrst, 'reload schema';
