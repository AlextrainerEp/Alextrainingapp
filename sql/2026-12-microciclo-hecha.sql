-- Momento en que una sesión de fuerza se marca como hecha (define el orden de los microciclos).
-- Ejecutar en el SQL editor de Supabase. Un disparador la rellena la primera vez que el registro tiene algún dato.
alter table public.sesiones add column if not exists hecha_at timestamptz;

create or replace function public.sesiones_marcar_hecha() returns trigger language plpgsql as $$
begin
  if new.hecha_at is null and new.registro is not null and jsonb_typeof(new.registro) = 'object' then
    if exists (
      select 1
      from jsonb_each(new.registro) e
      cross join lateral jsonb_each(case when jsonb_typeof(e.value) = 'object' then e.value else '{}'::jsonb end) f
      where f.key <> 'estado' and coalesce(f.value::text, '') not in ('""', 'null', '')
    ) then
      new.hecha_at := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists sesiones_hecha_trg on public.sesiones;
create trigger sesiones_hecha_trg before insert or update on public.sesiones
  for each row execute function public.sesiones_marcar_hecha();

-- Sesiones ya hechas antes de este cambio: se usa su fecha de creación como aproximación
update public.sesiones set hecha_at = created_at
where hecha_at is null and registro is not null and registro <> '{}'::jsonb;

notify pgrst, 'reload schema';
