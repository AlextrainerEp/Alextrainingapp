-- Duración del bloque en microciclos (por entrenado) y ajuste manual del contador.
-- Ejecutar en el SQL editor de Supabase ANTES de usar la versión de la app que lo incluye.
-- No requiere cambios en RLS: las columnas heredan las políticas de la tabla atletas.
alter table public.atletas add column if not exists microciclos_bloque integer check (microciclos_bloque is null or microciclos_bloque > 0);
alter table public.atletas add column if not exists microciclos_ajuste integer not null default 0;

-- Recarga la caché de esquema de la API (si tarda en reconocer las columnas)
notify pgrst, 'reload schema';
