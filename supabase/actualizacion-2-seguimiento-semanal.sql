-- =====================================================================
-- TINNORA · Actualización 2: seguimiento semanal
-- Pegar ENTERO en Supabase › SQL Editor › New query › Run.
-- Se puede ejecutar más de una vez sin problema.
--
-- Qué hace:
--  · Cada domingo a las 19:00 (hora de Madrid) envía un email a quien lo
--    haya aceptado: «¿Qué tal tu semana?» con botones del 1 al 10.
--  · A quien ya participaba y aún no ha decidido, le envía UNA invitación.
--    Si toca un número, queda apuntado; si no, no se le vuelve a escribir.
--  · Cada email lleva un enlace personal que caduca a los 8 días y que solo
--    sirve para apuntar o completar la respuesta de esa semana, ver la
--    propia evolución o darse de baja. No permite ver nada más.
--  · Las respuestas semanales van solo con el código TN-…, como las demás.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PREFERENCIA (en identidad, junto a los demás consentimientos)
--    semanal: null = aún no ha decidido · true = sí · false = no
-- ---------------------------------------------------------------------
alter table public.participantes add column if not exists semanal boolean;
alter table public.participantes add column if not exists semanal_en timestamptz;
alter table public.participantes add column if not exists semanal_invitado_en timestamptz;

-- ---------------------------------------------------------------------
-- 2. RESPUESTAS SEMANALES (salud: solo con código)
-- ---------------------------------------------------------------------
create table if not exists public.semanal (
  id bigint generated always as identity primary key,
  codigo text not null references public.codigos(codigo) on delete cascade,
  semana date not null,
  molestia smallint check (molestia between 1 and 10),
  sueno text check (sueno in ('Mal', 'Regular', 'Bien')),
  estres text check (estres in ('Sí', 'No')),
  novedad text check (char_length(novedad) <= 500),
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (codigo, semana)
);

-- Enlaces personales de cada email (solo los usa el servidor)
create table if not exists public.semanal_enlaces (
  token text primary key check (char_length(token) = 64),
  codigo text not null references public.codigos(codigo) on delete cascade,
  semana date not null,
  caduca_en timestamptz not null,
  creado_en timestamptz not null default now()
);
create index if not exists semanal_enlaces_caduca_idx on public.semanal_enlaces (caduca_en);

-- Registro de envíos (para no enviar dos veces la misma semana)
create table if not exists public.semanal_registro (
  id bigint generated always as identity primary key,
  modo text not null check (modo in ('programado', 'ahora', 'prueba')),
  semana date not null,
  destinatarios int not null default 0,
  enviados int,
  errores text,
  creado_en timestamptz not null default now()
);

-- Órdenes manuales (envío de prueba o envío inmediato) desde el SQL Editor
create table if not exists public.semanal_ordenes (
  id bigint generated always as identity primary key,
  modo text not null check (modo in ('ahora', 'prueba')),
  creado_en timestamptz not null default now(),
  usada_en timestamptz
);

-- Nuevo tipo de alerta: molestia de 9 o 10 en la pregunta semanal
alter table public.alertas drop constraint if exists alertas_tipo_check;
alter table public.alertas add constraint alertas_tipo_check
  check (tipo in ('pulso', 'perdida_repentina', 'mareos', 'molestia_alta', 'molestia_semanal'));

-- ---------------------------------------------------------------------
-- 3. SEGURIDAD
-- ---------------------------------------------------------------------
alter table public.semanal          enable row level security;
alter table public.semanal_enlaces  enable row level security;
alter table public.semanal_registro enable row level security;
alter table public.semanal_ordenes  enable row level security;

revoke all on public.semanal, public.semanal_enlaces, public.semanal_registro, public.semanal_ordenes
  from anon, authenticated;
grant select on public.semanal to authenticated;

drop policy if exists "ver mis respuestas semanales" on public.semanal;
create policy "ver mis respuestas semanales" on public.semanal
  for select to authenticated using (codigo = public.mi_codigo());

-- ---------------------------------------------------------------------
-- 4. FUNCIONES DEL ENLACE PERSONAL (las usa la página tinnora.org/semana)
-- ---------------------------------------------------------------------

-- Devuelve lo necesario para la página: nombre, trato, la semana y la evolución
create or replace function public.semanal_abrir(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_codigo text; v_semana date; v_user uuid; v_nombre text; v_trato text; v_semanal boolean;
  v_fila public.semanal%rowtype;
begin
  select e.codigo, e.semana into v_codigo, v_semana
    from public.semanal_enlaces e where e.token = p_token and e.caduca_en > now();
  if v_codigo is null then raise exception 'enlace_caducado'; end if;

  select p.user_id, p.nombre, p.trato, p.semanal into v_user, v_nombre, v_trato, v_semanal
    from public.codigos c join public.participantes p on p.user_id = c.user_id
   where c.codigo = v_codigo;
  select * into v_fila from public.semanal where codigo = v_codigo and semana = v_semana;

  return json_build_object(
    'nombre', v_nombre,
    'trato', v_trato,
    'semana', v_semana,
    'activo', v_semanal,
    'molestia', v_fila.molestia,
    'sueno', v_fila.sueno,
    'estres', v_fila.estres,
    'novedad', v_fila.novedad,
    'historial', coalesce((
      select json_agg(json_build_object('semana', h.semana, 'molestia', h.molestia) order by h.semana)
        from (select s.semana, s.molestia from public.semanal s
               where s.codigo = v_codigo and s.molestia is not null
               order by s.semana desc limit 12) h), '[]'::json)
  );
end $$;

-- Guarda (o corrige) la respuesta de la semana. Los campos vacíos no borran nada.
create or replace function public.semanal_guardar(
  p_token text, p_molestia int default null, p_sueno text default null,
  p_estres text default null, p_novedad text default null
) returns json language plpgsql security definer set search_path = public as $$
declare
  v_codigo text; v_semana date; v_user uuid; v_novedad text; v_alerta boolean := false;
begin
  select e.codigo, e.semana into v_codigo, v_semana
    from public.semanal_enlaces e where e.token = p_token and e.caduca_en > now();
  if v_codigo is null then raise exception 'enlace_caducado'; end if;
  if p_molestia is not null and (p_molestia < 1 or p_molestia > 10) then raise exception 'Valor no válido'; end if;
  if p_sueno is not null and p_sueno not in ('Mal', 'Regular', 'Bien') then raise exception 'Valor no válido'; end if;
  if p_estres is not null and p_estres not in ('Sí', 'No') then raise exception 'Valor no válido'; end if;
  v_novedad := nullif(btrim(left(coalesce(p_novedad, ''), 500)), '');

  insert into public.semanal (codigo, semana, molestia, sueno, estres, novedad)
  values (v_codigo, v_semana, p_molestia, p_sueno, p_estres, v_novedad)
  on conflict (codigo, semana) do update set
    molestia = coalesce(excluded.molestia, public.semanal.molestia),
    sueno    = coalesce(excluded.sueno,    public.semanal.sueno),
    estres   = coalesce(excluded.estres,   public.semanal.estres),
    novedad  = coalesce(excluded.novedad,  public.semanal.novedad),
    actualizado_en = now();

  if p_molestia >= 9 then
    v_alerta := true;
    if not exists (select 1 from public.alertas where codigo = v_codigo and tipo = 'molestia_semanal'
                     and creado_en > now() - interval '6 days') then
      insert into public.alertas (codigo, tipo) values (v_codigo, 'molestia_semanal');
    end if;
  end if;

  -- Quien responde a la invitación queda apuntado (si no había decidido antes)
  select c.user_id into v_user from public.codigos c where c.codigo = v_codigo;
  update public.participantes set semanal = true, semanal_en = now()
   where user_id = v_user and semanal is null;

  return (public.semanal_abrir(p_token)::jsonb || jsonb_build_object('alerta', v_alerta))::json;
end $$;

-- Darse de baja desde el enlace del email
create or replace function public.semanal_baja(p_token text)
returns void language plpgsql security definer set search_path = public as $$
declare v_codigo text;
begin
  select e.codigo into v_codigo from public.semanal_enlaces e where e.token = p_token and e.caduca_en > now();
  if v_codigo is null then raise exception 'enlace_caducado'; end if;
  update public.participantes p set semanal = false, semanal_en = now()
    from public.codigos c where c.codigo = v_codigo and p.user_id = c.user_id;
end $$;

-- Activar o desactivar desde «Mis datos» (con sesión)
create or replace function public.cambiar_semanal(p_si boolean)
returns void language sql security definer set search_path = public as $$
  update public.participantes set semanal = p_si, semanal_en = now() where user_id = auth.uid()
$$;

revoke all on function public.semanal_abrir(text), public.semanal_guardar(text, int, text, text, text),
  public.semanal_baja(text), public.cambiar_semanal(boolean) from public;
grant execute on function public.semanal_abrir(text), public.semanal_guardar(text, int, text, text, text),
  public.semanal_baja(text) to anon, authenticated;
grant execute on function public.cambiar_semanal(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 5. PREPARAR EL ENVÍO (solo la usa la función de envío, con clave de servidor)
--    Decide sola si toca enviar: domingo a las 19:00 de Madrid, una vez por
--    semana, o una orden manual reciente. Si no toca, no devuelve nada.
-- ---------------------------------------------------------------------
create or replace function public.semanal_preparar()
returns table (registro bigint, email text, nombre text, trato text, tipo text, token text)
language plpgsql security definer set search_path = public as $$
declare
  v_local timestamp := now() at time zone 'Europe/Madrid';
  v_semana date := (now() at time zone 'Europe/Madrid')::date;
  v_modo text; v_orden bigint; v_reg bigint; v_tok text; v_n int := 0;
  r record;
begin
  select o.id, o.modo into v_orden, v_modo from public.semanal_ordenes o
   where o.usada_en is null and o.creado_en > now() - interval '15 minutes'
   order by o.id limit 1 for update skip locked;
  if v_orden is not null then
    update public.semanal_ordenes set usada_en = now() where id = v_orden;
  elsif extract(dow from v_local) = 0 and extract(hour from v_local) = 19 then
    v_modo := 'programado';
  else
    return;
  end if;

  if v_modo <> 'prueba' and exists (select 1 from public.semanal_registro g
                                     where g.semana = v_semana and g.modo in ('programado', 'ahora')) then
    return;
  end if;

  insert into public.semanal_registro (modo, semana) values (v_modo, v_semana) returning id into v_reg;
  delete from public.semanal_enlaces where caduca_en < now() - interval '30 days';

  for r in
    select p.user_id, u.email::text as email, p.nombre, p.trato, c.codigo,
           t.tipo
      from public.participantes p
      join public.codigos c on c.user_id = p.user_id
      join auth.users u on u.id = p.user_id
      cross join lateral (
        select x.tipo from (values ('invitacion'), ('semanal')) x(tipo)
         where (v_modo = 'prueba')                                  -- en prueba: las dos versiones
            or (x.tipo = 'semanal' and p.semanal is true)
            or (x.tipo = 'invitacion' and p.semanal is null and p.semanal_invitado_en is null)
      ) t
     where u.email is not null
       and (v_modo <> 'prueba' or p.user_id in (select a.user_id from public.administradores a))
     order by p.user_id, t.tipo desc
  loop
    v_tok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into public.semanal_enlaces (token, codigo, semana, caduca_en)
    values (v_tok, r.codigo, v_semana, now() + interval '8 days');
    if r.tipo = 'invitacion' and v_modo <> 'prueba' then
      update public.participantes set semanal_invitado_en = now() where user_id = r.user_id;
    end if;
    v_n := v_n + 1;
    registro := v_reg; email := r.email; nombre := r.nombre; trato := r.trato; tipo := r.tipo; token := v_tok;
    return next;
  end loop;

  update public.semanal_registro set destinatarios = v_n where id = v_reg;
end $$;

create or replace function public.semanal_resultado(p_registro bigint, p_enviados int, p_errores text)
returns void language sql security definer set search_path = public as $$
  update public.semanal_registro set enviados = p_enviados, errores = nullif(left(p_errores, 2000), '')
   where id = p_registro
$$;

revoke all on function public.semanal_preparar(), public.semanal_resultado(bigint, int, text)
  from public, anon, authenticated;
grant execute on function public.semanal_preparar(), public.semanal_resultado(bigint, int, text) to service_role;

-- ---------------------------------------------------------------------
-- 6. ADMINISTRADOR: totales semanales y datos para investigación
-- ---------------------------------------------------------------------
create or replace function public.resumen_admin()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  return json_build_object(
    'participantes',            (select count(*) from public.participantes),
    'altas_7_dias',             (select count(*) from public.participantes where creado_en > now() - interval '7 days'),
    'consienten_investigacion', (select count(*) from public.participantes where consentimiento_investigacion),
    'primera_completa',         (select count(distinct codigo) from public.respuestas where pregunta = 'D9'),
    'respuestas_7_dias',        (select count(*) from public.respuestas where creado_en > now() - interval '7 days'),
    'alertas_7_dias',           (select count(*) from public.alertas where creado_en > now() - interval '7 days'),
    'alertas_por_tipo',         (select coalesce(json_object_agg(tipo, n), '{}'::json)
                                   from (select tipo, count(*) n from public.alertas group by tipo) t),
    'semanal_activos',          (select count(*) from public.participantes where semanal),
    'semanal_7_dias',           (select count(*) from public.semanal where actualizado_en > now() - interval '7 days'),
    'ultimo_envio',             (select json_build_object('fecha', g.creado_en, 'modo', g.modo, 'destinatarios', g.destinatarios,
                                                          'enviados', g.enviados, 'errores', g.errores)
                                   from public.semanal_registro g order by g.id desc limit 1),
    'generado_en',              now()
  );
end $$;

-- Investigación: se añaden las respuestas semanales como S1 (molestia),
-- S2 (sueño) y S3 (estrés). El texto libre «algo nuevo» NO se exporta.
create or replace function public.exportar_investigacion()
returns table (codigo text, pregunta text, valor jsonb, version text, creado_en timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  return query
    with autorizados as (
      select c.codigo from public.codigos c join public.participantes p on p.user_id = c.user_id
       where p.consentimiento_investigacion
    ), todo as (
      select r.codigo, r.pregunta, r.valor, r.version, r.creado_en
        from public.respuestas r where r.codigo in (select a.codigo from autorizados a)
      union all
      select s.codigo, x.pregunta, x.valor, 'semanal', s.semana::timestamptz
        from public.semanal s
        cross join lateral (values ('S1', to_jsonb(s.molestia)), ('S2', to_jsonb(s.sueno)), ('S3', to_jsonb(s.estres))) x(pregunta, valor)
       where s.codigo in (select a.codigo from autorizados a) and x.valor is not null and x.valor <> 'null'::jsonb
    )
    select t.codigo, t.pregunta, t.valor, t.version, t.creado_en from todo t order by t.codigo, t.creado_en, t.pregunta;
end $$;

-- =====================================================================
-- 7. PROGRAMACIÓN AUTOMÁTICA (cada domingo)
--    Se avisa a la función de envío los domingos a las 17:00 y a las 18:00
--    UTC; la base de datos solo deja enviar cuando en Madrid son las 19:00
--    (así funciona igual en horario de invierno y de verano).
-- =====================================================================
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule(jobid) from cron.job where jobname = 'tinnora-semanal';
select cron.schedule(
  'tinnora-semanal',
  '0 17,18 * * 0',
  $cron$ select net.http_post(
           url := 'https://jzgmethgzqqpsbvoiunu.supabase.co/functions/v1/enviar-semanal',
           body := '{}'::jsonb,
           headers := '{"Content-Type": "application/json"}'::jsonb) $cron$
);

-- Envío manual desde el SQL Editor:
--   select public.semanal_lanzar('prueba');  → solo a los administradores (las dos versiones)
--   select public.semanal_lanzar('ahora');   → a todos, ahora (cuenta como el envío de esta semana)
create or replace function public.semanal_lanzar(p_modo text)
returns text language plpgsql security definer set search_path = public as $$
begin
  if p_modo not in ('prueba', 'ahora') then raise exception 'Usa ''prueba'' o ''ahora'''; end if;
  insert into public.semanal_ordenes (modo) values (p_modo);
  perform net.http_post(
    url := 'https://jzgmethgzqqpsbvoiunu.supabase.co/functions/v1/enviar-semanal',
    body := '{}'::jsonb,
    headers := '{"Content-Type": "application/json"}'::jsonb);
  return 'Orden enviada. En un minuto mira: select * from public.semanal_registro order by id desc limit 3;';
end $$;
revoke all on function public.semanal_lanzar(text) from public, anon, authenticated;
