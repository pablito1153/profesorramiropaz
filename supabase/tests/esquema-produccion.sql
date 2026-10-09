-- Esquema de producción (antes de la conversación única), para el ensayo local
-- de supabase/tests/ensayo.mjs. Copiado del catálogo real el 2026-10-09
-- (Postgres 17.6) con pg_get_constraintdef / pg_get_indexdef / pg_policies /
-- pg_get_functiondef: solo las tablas que toca la conversación. No trae datos.
--
-- Lo de Supabase que no es de la app (roles, auth, cron, storage, la
-- publicación de Realtime) va como stub mínimo, con el mismo comportamiento
-- en lo que usa la migración: auth.uid() es la misma función que en Supabase.

-- ---------------------------------------------------------------------------
-- Stubs de Supabase
-- ---------------------------------------------------------------------------

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key,
  email text
);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

create schema cron;
create table cron.job (jobid serial primary key, jobname text, schedule text, command text);
create function cron.unschedule(p_jobname text) returns boolean language sql as $$
  with borrado as (delete from cron.job where jobname = p_jobname returning 1)
  select exists (select 1 from borrado);
$$;
insert into cron.job (jobname, schedule, command) values (
  'limpiar-conversaciones-vencidas', '0 6 * * *',
  'delete from public.conversaciones where ultimo_mensaje_at < now() - interval ''15 days'''
);

create schema storage;
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text,
  created_at timestamptz default now()
);

grant usage on schema public to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table public.admins (
  id uuid not null,
  nombre text not null,
  email text not null,
  created_at timestamp with time zone not null default now()
);
create table public.alumnos (
  id uuid not null,
  nombre text not null,
  email text not null,
  created_at timestamp with time zone not null default now(),
  periodo_inicio date,
  periodo_fin date,
  activo boolean not null default true,
  entrenamientos_por_semana smallint,
  cantidad_semanas smallint,
  mensaje_periodo text,
  mensaje_periodo_visto text,
  es_prueba boolean not null default false,
  owner_admin_id uuid,
  fotos_progreso_compartidas boolean not null default true,
  novedades_vistas text
);
create table public.conversacion_mensajes (
  id uuid not null default gen_random_uuid(),
  conversacion_id uuid not null,
  alumno_id uuid not null,
  dia_id uuid not null,
  autor text not null,
  autor_admin_id uuid,
  texto text not null,
  created_at timestamp with time zone not null default now(),
  rutina_ejercicio_id uuid,
  rutina_bloque_id uuid,
  peso_sugerido numeric(6,2),
  video_path text,
  ejercicio_id_ancla uuid
);
create table public.conversaciones (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  dia_id uuid not null,
  ultimo_mensaje_at timestamp with time zone not null default now(),
  ultimo_del_alumno_at timestamp with time zone,
  ultimo_del_profe_at timestamp with time zone,
  leida_alumno_at timestamp with time zone,
  leida_profe_at timestamp with time zone,
  created_at timestamp with time zone not null default now()
);
create table public.ejercicios (
  id uuid not null default gen_random_uuid(),
  nombre text not null,
  created_at timestamp with time zone not null default now(),
  categoria text,
  favorito boolean not null default false,
  veces_usado integer not null default 0,
  categoria_id uuid,
  comentario_default text
);
create table public.entrenamiento_dias (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  numero_semana smallint not null,
  numero_dia smallint not null,
  nombre text,
  created_at timestamp with time zone not null default now(),
  periodo_archivado_id uuid,
  mensaje_previo text
);
create table public.notificaciones (
  id uuid not null default gen_random_uuid(),
  admin_id uuid not null,
  alumno_id uuid,
  tipo text not null,
  titulo text not null,
  cuerpo text,
  datos jsonb not null default '{}'::jsonb,
  leida_at timestamp with time zone,
  created_at timestamp with time zone not null default now()
);
create table public.periodos_archivados (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  numero smallint not null,
  inicio date,
  fin date,
  cantidad_semanas smallint,
  mensaje text,
  archivado_en timestamp with time zone not null default now()
);
create table public.rutina_bloques (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  nombre text not null,
  orden smallint not null default 1,
  created_at timestamp with time zone not null default now(),
  dia_id uuid not null,
  modalidad text not null default 'normal'::text,
  duracion_segundos integer,
  vueltas smallint
);
create table public.rutina_ejercicios (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  ejercicio_id uuid not null,
  series smallint not null,
  repeticiones text not null,
  orden smallint not null default 0,
  created_at timestamp with time zone not null default now(),
  bloque_id uuid not null,
  observaciones text,
  por_lado boolean not null default false,
  tipo_medida text not null default 'repeticiones'::text,
  sin_peso boolean not null default false,
  agrupado_con_anterior boolean not null default false,
  unidad_tiempo text not null default 'segundos'::text,
  al_fallo boolean not null default false,
  descanso_segundos smallint
);
create table public.sesion_bloques (
  id uuid not null default gen_random_uuid(),
  sesion_id uuid not null,
  rutina_bloque_id uuid,
  nombre text not null,
  orden smallint not null default 0,
  modalidad text not null,
  duracion_segundos integer not null,
  vueltas smallint,
  configuracion jsonb not null,
  firma text not null,
  rondas smallint,
  reps_extra smallint,
  minutos_completados smallint,
  rpe smallint,
  comentario text,
  created_at timestamp with time zone not null default now(),
  ficha text
);
create table public.sesion_ejercicios (
  id uuid not null default gen_random_uuid(),
  sesion_id uuid not null,
  ejercicio_id uuid not null,
  rutina_ejercicio_id uuid,
  orden smallint not null default 0,
  created_at timestamp with time zone not null default now(),
  rpe smallint,
  comentario text,
  por_lado boolean not null default false,
  tipo_medida text not null default 'repeticiones'::text,
  sin_peso boolean not null default false,
  unidad_tiempo text not null default 'segundos'::text,
  al_fallo boolean not null default false,
  ficha text
);
create table public.sesiones (
  id uuid not null default gen_random_uuid(),
  alumno_id uuid not null,
  created_at timestamp with time zone not null default now(),
  comentario text,
  dia_id uuid not null,
  duracion_segundos integer
);

-- ---------------------------------------------------------------------------
-- Restricciones
-- ---------------------------------------------------------------------------

alter table public.admins add constraint admins_pkey PRIMARY KEY (id);
alter table public.alumnos add constraint alumnos_pkey PRIMARY KEY (id);
alter table public.conversacion_mensajes add constraint conversacion_mensajes_pkey PRIMARY KEY (id);
alter table public.conversaciones add constraint conversaciones_pkey PRIMARY KEY (id);
alter table public.ejercicios add constraint ejercicios_pkey PRIMARY KEY (id);
alter table public.entrenamiento_dias add constraint entrenamiento_dias_pkey PRIMARY KEY (id);
alter table public.notificaciones add constraint notificaciones_pkey PRIMARY KEY (id);
alter table public.periodos_archivados add constraint periodos_archivados_pkey PRIMARY KEY (id);
alter table public.rutina_bloques add constraint rutina_bloques_pkey PRIMARY KEY (id);
alter table public.rutina_ejercicios add constraint rutina_ejercicios_pkey PRIMARY KEY (id);
alter table public.sesion_bloques add constraint sesion_bloques_pkey PRIMARY KEY (id);
alter table public.sesion_ejercicios add constraint sesion_ejercicios_pkey PRIMARY KEY (id);
alter table public.sesiones add constraint sesiones_pkey PRIMARY KEY (id);
alter table public.admins add constraint admins_email_key UNIQUE (email);
alter table public.conversaciones add constraint conversaciones_dia_id_key UNIQUE (dia_id);
alter table public.ejercicios add constraint ejercicios_nombre_key UNIQUE (nombre);
alter table public.periodos_archivados add constraint periodos_archivados_alumno_id_numero_key UNIQUE (alumno_id, numero);
alter table public.sesion_bloques add constraint sesion_bloques_sesion_bloque_key UNIQUE (sesion_id, rutina_bloque_id);
alter table public.sesiones add constraint sesiones_dia_id_key UNIQUE (dia_id);
alter table public.alumnos add constraint alumnos_cantidad_semanas_check CHECK ((cantidad_semanas > 0));
alter table public.alumnos add constraint alumnos_entrenamientos_por_semana_check CHECK ((entrenamientos_por_semana > 0));
alter table public.conversacion_mensajes add constraint conversacion_mensajes_autor_check CHECK ((autor = ANY (ARRAY['alumno'::text, 'profe'::text])));
alter table public.conversacion_mensajes add constraint conversacion_mensajes_peso_sugerido_check CHECK ((peso_sugerido > (0)::numeric));
alter table public.conversacion_mensajes add constraint conversacion_mensajes_texto_check CHECK (((char_length(texto) <= 1000) AND (texto = btrim(texto)) AND ((char_length(texto) >= 1) OR (peso_sugerido IS NOT NULL) OR (video_path IS NOT NULL))));
alter table public.conversacion_mensajes add constraint conversacion_mensajes_un_ancla_check CHECK (((rutina_ejercicio_id IS NULL) OR (rutina_bloque_id IS NULL)));
alter table public.entrenamiento_dias add constraint entrenamiento_dias_mensaje_previo_largo CHECK (((mensaje_previo IS NULL) OR (char_length(mensaje_previo) <= 1000)));
alter table public.entrenamiento_dias add constraint entrenamiento_dias_numero_dia_check CHECK (((numero_dia >= 1) AND (numero_dia <= 5)));
alter table public.entrenamiento_dias add constraint entrenamiento_dias_numero_semana_check CHECK ((numero_semana >= 1));
alter table public.notificaciones add constraint notificaciones_cuerpo_check CHECK (((cuerpo IS NULL) OR ((char_length(cuerpo) >= 1) AND (char_length(cuerpo) <= 300))));
alter table public.notificaciones add constraint notificaciones_datos_check CHECK ((jsonb_typeof(datos) = 'object'::text));
alter table public.notificaciones add constraint notificaciones_tipo_check CHECK ((tipo = ANY (ARRAY['entrenamiento_completado'::text, 'mensaje_alumno'::text])));
alter table public.notificaciones add constraint notificaciones_titulo_check CHECK (((char_length(titulo) >= 1) AND (char_length(titulo) <= 300)));
alter table public.periodos_archivados add constraint periodos_archivados_numero_check CHECK ((numero >= 1));
alter table public.rutina_bloques add constraint rutina_bloques_modalidad_check CHECK ((modalidad = ANY (ARRAY['normal'::text, 'amrap'::text, 'emom'::text])));
alter table public.rutina_bloques add constraint rutina_bloques_parametros_modalidad_check CHECK ((((modalidad = 'normal'::text) AND (duracion_segundos IS NULL) AND (vueltas IS NULL)) OR ((modalidad = 'amrap'::text) AND ((duracion_segundos >= 60) AND (duracion_segundos <= 5400)) AND (vueltas IS NULL)) OR ((modalidad = 'emom'::text) AND ((vueltas >= 1) AND (vueltas <= 60)) AND (duracion_segundos IS NULL))));
alter table public.rutina_ejercicios add constraint rutina_ejercicios_descanso_rango CHECK (((descanso_segundos >= 15) AND (descanso_segundos <= 600)));
alter table public.rutina_ejercicios add constraint rutina_ejercicios_repeticiones_check CHECK ((repeticiones ~ '^[0-9]+(-[0-9]+)*$'::text));
alter table public.rutina_ejercicios add constraint rutina_ejercicios_series_check CHECK ((series > 0));
alter table public.rutina_ejercicios add constraint rutina_ejercicios_tipo_medida_check CHECK ((tipo_medida = ANY (ARRAY['repeticiones'::text, 'tiempo'::text])));
alter table public.rutina_ejercicios add constraint rutina_ejercicios_unidad_tiempo_check CHECK ((unidad_tiempo = ANY (ARRAY['segundos'::text, 'minutos'::text])));
alter table public.sesion_bloques add constraint sesion_bloques_comentario_check CHECK (((comentario IS NULL) OR (length(comentario) <= 1000)));
alter table public.sesion_bloques add constraint sesion_bloques_configuracion_check CHECK ((jsonb_typeof(configuracion) = 'array'::text));
alter table public.sesion_bloques add constraint sesion_bloques_duracion_segundos_check CHECK (((duracion_segundos >= 60) AND (duracion_segundos <= 5400)));
alter table public.sesion_bloques add constraint sesion_bloques_ficha_check CHECK ((ficha = ANY (ARRAY['dolor'::text, 'muy_pesado'::text, 'muy_liviano'::text, 'no_termine'::text])));
alter table public.sesion_bloques add constraint sesion_bloques_minutos_completados_check CHECK ((minutos_completados >= 0));
alter table public.sesion_bloques add constraint sesion_bloques_modalidad_check CHECK ((modalidad = ANY (ARRAY['amrap'::text, 'emom'::text])));
alter table public.sesion_bloques add constraint sesion_bloques_nombre_check CHECK ((length(btrim(nombre)) > 0));
alter table public.sesion_bloques add constraint sesion_bloques_reps_extra_check CHECK (((reps_extra >= 0) AND (reps_extra <= 9999)));
alter table public.sesion_bloques add constraint sesion_bloques_resultado_check CHECK ((((modalidad = 'amrap'::text) AND (rondas IS NOT NULL) AND (reps_extra IS NOT NULL) AND (minutos_completados IS NULL) AND (vueltas IS NULL)) OR ((modalidad = 'emom'::text) AND (minutos_completados IS NOT NULL) AND (vueltas IS NOT NULL) AND (rondas IS NULL) AND (reps_extra IS NULL) AND ((minutos_completados * 60) <= duracion_segundos))));
alter table public.sesion_bloques add constraint sesion_bloques_rondas_check CHECK (((rondas >= 0) AND (rondas <= 999)));
alter table public.sesion_bloques add constraint sesion_bloques_rpe_check CHECK (((rpe >= 1) AND (rpe <= 10)));
alter table public.sesion_bloques add constraint sesion_bloques_vueltas_check CHECK (((vueltas >= 1) AND (vueltas <= 60)));
alter table public.sesion_ejercicios add constraint sesion_ejercicios_ficha_check CHECK ((ficha = ANY (ARRAY['dolor'::text, 'muy_pesado'::text, 'muy_liviano'::text, 'no_termine'::text])));
alter table public.sesion_ejercicios add constraint sesion_ejercicios_rpe_check CHECK (((rpe >= 1) AND (rpe <= 10)));
alter table public.sesion_ejercicios add constraint sesion_ejercicios_tipo_medida_check CHECK ((tipo_medida = ANY (ARRAY['repeticiones'::text, 'tiempo'::text])));
alter table public.sesion_ejercicios add constraint sesion_ejercicios_unidad_tiempo_check CHECK ((unidad_tiempo = ANY (ARRAY['segundos'::text, 'minutos'::text])));
alter table public.sesiones add constraint sesiones_duracion_rango CHECK (((duracion_segundos >= 0) AND (duracion_segundos <= 86400)));

alter table public.admins add constraint admins_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.alumnos add constraint alumnos_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.alumnos add constraint alumnos_owner_admin_id_fkey FOREIGN KEY (owner_admin_id) REFERENCES admins(id) ON DELETE SET NULL;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_autor_admin_id_fkey FOREIGN KEY (autor_admin_id) REFERENCES admins(id) ON DELETE SET NULL;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_conversacion_id_fkey FOREIGN KEY (conversacion_id) REFERENCES conversaciones(id) ON DELETE CASCADE;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_dia_id_fkey FOREIGN KEY (dia_id) REFERENCES entrenamiento_dias(id) ON DELETE CASCADE;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_rutina_bloque_id_fkey FOREIGN KEY (rutina_bloque_id) REFERENCES rutina_bloques(id) ON DELETE SET NULL;
alter table public.conversacion_mensajes add constraint conversacion_mensajes_rutina_ejercicio_id_fkey FOREIGN KEY (rutina_ejercicio_id) REFERENCES rutina_ejercicios(id) ON DELETE SET NULL;
alter table public.conversaciones add constraint conversaciones_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.conversaciones add constraint conversaciones_dia_id_fkey FOREIGN KEY (dia_id) REFERENCES entrenamiento_dias(id) ON DELETE CASCADE;
alter table public.entrenamiento_dias add constraint entrenamiento_dias_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.entrenamiento_dias add constraint entrenamiento_dias_periodo_archivado_id_fkey FOREIGN KEY (periodo_archivado_id) REFERENCES periodos_archivados(id) ON DELETE CASCADE;
alter table public.notificaciones add constraint notificaciones_admin_id_fkey FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE;
alter table public.notificaciones add constraint notificaciones_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.periodos_archivados add constraint periodos_archivados_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.rutina_bloques add constraint rutina_bloques_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.rutina_bloques add constraint rutina_bloques_dia_id_fkey FOREIGN KEY (dia_id) REFERENCES entrenamiento_dias(id) ON DELETE CASCADE;
alter table public.rutina_ejercicios add constraint rutina_ejercicios_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.rutina_ejercicios add constraint rutina_ejercicios_bloque_id_fkey FOREIGN KEY (bloque_id) REFERENCES rutina_bloques(id) ON DELETE CASCADE;
alter table public.rutina_ejercicios add constraint rutina_ejercicios_ejercicio_id_fkey FOREIGN KEY (ejercicio_id) REFERENCES ejercicios(id);
alter table public.sesion_bloques add constraint sesion_bloques_rutina_bloque_id_fkey FOREIGN KEY (rutina_bloque_id) REFERENCES rutina_bloques(id) ON DELETE SET NULL;
alter table public.sesion_bloques add constraint sesion_bloques_sesion_id_fkey FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE;
alter table public.sesion_ejercicios add constraint sesion_ejercicios_ejercicio_id_fkey FOREIGN KEY (ejercicio_id) REFERENCES ejercicios(id);
alter table public.sesion_ejercicios add constraint sesion_ejercicios_rutina_ejercicio_id_fkey FOREIGN KEY (rutina_ejercicio_id) REFERENCES rutina_ejercicios(id) ON DELETE SET NULL;
alter table public.sesion_ejercicios add constraint sesion_ejercicios_sesion_id_fkey FOREIGN KEY (sesion_id) REFERENCES sesiones(id) ON DELETE CASCADE;
alter table public.sesiones add constraint sesiones_alumno_id_fkey FOREIGN KEY (alumno_id) REFERENCES alumnos(id) ON DELETE CASCADE;
alter table public.sesiones add constraint sesiones_dia_id_fkey FOREIGN KEY (dia_id) REFERENCES entrenamiento_dias(id) ON DELETE CASCADE;

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

CREATE INDEX alumnos_owner_admin_id_idx ON public.alumnos USING btree (owner_admin_id);
CREATE INDEX conversacion_mensajes_alumno_idx ON public.conversacion_mensajes USING btree (alumno_id, created_at);
CREATE INDEX conversacion_mensajes_autor_admin_idx ON public.conversacion_mensajes USING btree (autor_admin_id);
CREATE INDEX conversacion_mensajes_bloque_idx ON public.conversacion_mensajes USING btree (rutina_bloque_id) WHERE (rutina_bloque_id IS NOT NULL);
CREATE INDEX conversacion_mensajes_conversacion_idx ON public.conversacion_mensajes USING btree (conversacion_id, created_at);
CREATE INDEX conversacion_mensajes_dia_idx ON public.conversacion_mensajes USING btree (dia_id);
CREATE INDEX conversacion_mensajes_ejercicio_ancla_idx ON public.conversacion_mensajes USING btree (alumno_id, ejercicio_id_ancla) WHERE ((ejercicio_id_ancla IS NOT NULL) AND (peso_sugerido IS NOT NULL));
CREATE INDEX conversacion_mensajes_ejercicio_idx ON public.conversacion_mensajes USING btree (rutina_ejercicio_id) WHERE (rutina_ejercicio_id IS NOT NULL);
CREATE INDEX conversaciones_alumno_idx ON public.conversaciones USING btree (alumno_id);
CREATE INDEX conversaciones_ultimo_mensaje_idx ON public.conversaciones USING btree (ultimo_mensaje_at);
CREATE INDEX ejercicios_categoria_id_idx ON public.ejercicios USING btree (categoria_id);
CREATE UNIQUE INDEX entrenamiento_dias_actual_key ON public.entrenamiento_dias USING btree (alumno_id, numero_semana, numero_dia) WHERE (periodo_archivado_id IS NULL);
CREATE UNIQUE INDEX entrenamiento_dias_archivado_key ON public.entrenamiento_dias USING btree (alumno_id, periodo_archivado_id, numero_semana, numero_dia) WHERE (periodo_archivado_id IS NOT NULL);
CREATE INDEX entrenamiento_dias_periodo_archivado_idx ON public.entrenamiento_dias USING btree (alumno_id, periodo_archivado_id);
CREATE INDEX idx_ejercicios_veces_usado ON public.ejercicios USING btree (veces_usado DESC) WHERE (veces_usado > 0);
CREATE INDEX idx_rutina_ejercicios_alumno_created ON public.rutina_ejercicios USING btree (alumno_id, created_at DESC);
CREATE INDEX idx_rutina_ejercicios_created_at ON public.rutina_ejercicios USING btree (created_at DESC);
CREATE INDEX notificaciones_admin_fecha_idx ON public.notificaciones USING btree (admin_id, created_at DESC);
CREATE INDEX notificaciones_admin_no_leidas_idx ON public.notificaciones USING btree (admin_id) WHERE (leida_at IS NULL);
CREATE INDEX notificaciones_alumno_idx ON public.notificaciones USING btree (alumno_id);
CREATE INDEX notificaciones_conversacion_idx ON public.notificaciones USING btree (((datos ->> 'conversacionId'::text))) WHERE (tipo = 'mensaje_alumno'::text);
CREATE INDEX notificaciones_sesion_idx ON public.notificaciones USING btree (((datos ->> 'sesionId'::text))) WHERE (tipo = 'entrenamiento_completado'::text);
CREATE INDEX rutina_bloques_alumno_idx ON public.rutina_bloques USING btree (alumno_id);
CREATE INDEX rutina_bloques_dia_idx ON public.rutina_bloques USING btree (dia_id);
CREATE INDEX rutina_ejercicios_bloque_idx ON public.rutina_ejercicios USING btree (bloque_id);
CREATE INDEX rutina_ejercicios_ejercicio_idx ON public.rutina_ejercicios USING btree (ejercicio_id);
CREATE INDEX sesion_bloques_firma_idx ON public.sesion_bloques USING btree (firma);
CREATE INDEX sesion_bloques_rutina_bloque_idx ON public.sesion_bloques USING btree (rutina_bloque_id);
CREATE INDEX sesion_bloques_sesion_idx ON public.sesion_bloques USING btree (sesion_id);
CREATE INDEX sesion_ejercicios_ejercicio_idx ON public.sesion_ejercicios USING btree (ejercicio_id);
CREATE INDEX sesion_ejercicios_rutina_ejercicio_idx ON public.sesion_ejercicios USING btree (rutina_ejercicio_id);
CREATE INDEX sesion_ejercicios_sesion_idx ON public.sesion_ejercicios USING btree (sesion_id);
CREATE INDEX sesiones_alumno_idx ON public.sesiones USING btree (alumno_id);

-- ---------------------------------------------------------------------------
-- Funciones de la app que existen hoy (las que la migración usa o reemplaza)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.es_responsable_de(p_alumno_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.alumnos a
    where a.id = p_alumno_id and a.owner_admin_id = (select auth.uid())
  );
$function$;

CREATE OR REPLACE FUNCTION public.alumnos_limpiar_avisos_del_responsable_anterior()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if old.owner_admin_id is not null and old.owner_admin_id is distinct from new.owner_admin_id then
    delete from public.notificaciones
    where admin_id = old.owner_admin_id
      and alumno_id = new.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.conversacion_mensajes_completar_ejercicio_ancla()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.rutina_ejercicio_id is not null and new.ejercicio_id_ancla is null then
    select re.ejercicio_id into new.ejercicio_id_ancla
    from public.rutina_ejercicios re
    where re.id = new.rutina_ejercicio_id;
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.conversaciones_limpiar_notificaciones()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notificaciones
  where tipo = 'mensaje_alumno' and datos->>'conversacionId' = old.id::text;
  return old;
end;
$function$;

CREATE OR REPLACE FUNCTION public.notificaciones_limpiar_sesion_borrada()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.notificaciones
  where tipo = 'entrenamiento_completado'
    and datos->>'sesionId' = old.id::text;
  return old;
end;
$function$;

-- Las cuatro que la migración reemplaza: misma firma, mismo retorno y mismos
-- defaults que en producción (es lo que tiene que aceptar `create or replace`).
-- El cuerpo es irrelevante para el ensayo: la migración lo pisa.
CREATE OR REPLACE FUNCTION public.enviar_mensaje_conversacion(p_dia_id uuid, p_texto text, p_como text, p_rutina_ejercicio_id uuid DEFAULT NULL::uuid, p_rutina_bloque_id uuid DEFAULT NULL::uuid, p_peso_sugerido numeric DEFAULT NULL::numeric, p_video_path text DEFAULT NULL::text)
 RETURNS conversacion_mensajes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  raise exception 'version vieja';
end;
$function$;

CREATE OR REPLACE FUNCTION public.marcar_conversacion_leida(p_dia_id uuid, p_como text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  raise exception 'version vieja';
end;
$function$;

CREATE OR REPLACE FUNCTION public.crear_mensajes_de_sesion(p_sesion_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  raise exception 'version vieja';
end;
$function$;

CREATE OR REPLACE FUNCTION public.videos_conversacion_huerfanos()
 RETURNS TABLE(nombre text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select o.name
  from storage.objects o
  where o.bucket_id = 'conversacion-videos'
    and o.created_at < now() - interval '6 hours'
    and not exists (
      select 1 from public.conversacion_mensajes m where m.video_path = o.name
    );
$function$;

revoke all on function alumnos_limpiar_avisos_del_responsable_anterior() from public;
grant execute on function alumnos_limpiar_avisos_del_responsable_anterior() to service_role;
revoke all on function conversacion_mensajes_completar_ejercicio_ancla() from public;
grant execute on function conversacion_mensajes_completar_ejercicio_ancla() to service_role;
revoke all on function conversaciones_limpiar_notificaciones() from public;
grant execute on function conversaciones_limpiar_notificaciones() to service_role;
revoke all on function crear_mensajes_de_sesion(uuid) from public;
grant execute on function crear_mensajes_de_sesion(uuid) to service_role;
revoke all on function enviar_mensaje_conversacion(uuid,text,text,uuid,uuid,numeric,text) from public;
grant execute on function enviar_mensaje_conversacion(uuid,text,text,uuid,uuid,numeric,text) to authenticated;
grant execute on function enviar_mensaje_conversacion(uuid,text,text,uuid,uuid,numeric,text) to service_role;
revoke all on function es_responsable_de(uuid) from public;
grant execute on function es_responsable_de(uuid) to authenticated;
grant execute on function es_responsable_de(uuid) to service_role;
revoke all on function marcar_conversacion_leida(uuid,text) from public;
grant execute on function marcar_conversacion_leida(uuid,text) to authenticated;
grant execute on function marcar_conversacion_leida(uuid,text) to service_role;
revoke all on function notificaciones_limpiar_sesion_borrada() from public;
grant execute on function notificaciones_limpiar_sesion_borrada() to service_role;
revoke all on function videos_conversacion_huerfanos() from public;
grant execute on function videos_conversacion_huerfanos() to service_role;

-- Supabase da por defecto EXECUTE a anon/authenticated en las funciones nuevas
-- del esquema public: la migración tiene que revocarlo explícitamente.
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Triggers (sin los de ejercicios, que no tocan la conversación)
-- ---------------------------------------------------------------------------

CREATE TRIGGER alumnos_limpiar_avisos_del_responsable_anterior AFTER UPDATE OF owner_admin_id ON public.alumnos FOR EACH ROW EXECUTE FUNCTION alumnos_limpiar_avisos_del_responsable_anterior();
CREATE TRIGGER conversacion_mensajes_completar_ejercicio_ancla BEFORE INSERT ON public.conversacion_mensajes FOR EACH ROW EXECUTE FUNCTION conversacion_mensajes_completar_ejercicio_ancla();
CREATE TRIGGER conversaciones_limpiar_notificaciones AFTER DELETE ON public.conversaciones FOR EACH ROW EXECUTE FUNCTION conversaciones_limpiar_notificaciones();
CREATE TRIGGER sesiones_limpiar_notificaciones AFTER DELETE ON public.sesiones FOR EACH ROW EXECUTE FUNCTION notificaciones_limpiar_sesion_borrada();

-- ---------------------------------------------------------------------------
-- RLS, policies y permisos
-- ---------------------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.alumnos enable row level security;
alter table public.ejercicios enable row level security;
alter table public.periodos_archivados enable row level security;
alter table public.entrenamiento_dias enable row level security;
alter table public.rutina_bloques enable row level security;
alter table public.rutina_ejercicios enable row level security;
alter table public.sesiones enable row level security;
alter table public.sesion_ejercicios enable row level security;
alter table public.sesion_bloques enable row level security;
alter table public.conversaciones enable row level security;
alter table public.conversacion_mensajes enable row level security;
alter table public.notificaciones enable row level security;

create policy "admin lee su propio perfil" on public.admins as permissive for select to public using ((( SELECT auth.uid() AS uid) = id));
create policy "alumno lee su propio perfil" on public.alumnos as permissive for select to public using ((( SELECT auth.uid() AS uid) = id));
create policy "mensajes de conversaciones visibles" on public.conversacion_mensajes as permissive for select to authenticated using ((EXISTS ( SELECT 1
   FROM conversaciones c
  WHERE (c.id = conversacion_mensajes.conversacion_id))));
create policy "alumno ve sus conversaciones vigentes" on public.conversaciones as permissive for select to authenticated using (((alumno_id = ( SELECT auth.uid() AS uid)) AND (ultimo_mensaje_at > (now() - '15 days'::interval))));
create policy "responsable ve las conversaciones vigentes de sus alumnos" on public.conversaciones as permissive for select to authenticated using (((ultimo_mensaje_at > (now() - '15 days'::interval)) AND es_responsable_de(alumno_id)));
create policy "lectura publica ejercicios" on public.ejercicios as permissive for select to public using (true);
create policy "alumno lee sus propios dias" on public.entrenamiento_dias as permissive for select to public using (((( SELECT auth.uid() AS uid) = alumno_id) AND (EXISTS ( SELECT 1
   FROM alumnos a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND (a.activo = true) AND ((a.periodo_inicio IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date >= a.periodo_inicio)) AND ((a.periodo_fin IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date <= a.periodo_fin)))))));
create policy "admin lee sus notificaciones" on public.notificaciones as permissive for select to authenticated using ((admin_id = ( SELECT auth.uid() AS uid)));
create policy "admin marca sus notificaciones" on public.notificaciones as permissive for update to authenticated using ((admin_id = ( SELECT auth.uid() AS uid))) with check ((admin_id = ( SELECT auth.uid() AS uid)));
create policy "alumno lee sus periodos archivados" on public.periodos_archivados as permissive for select to public using ((( SELECT auth.uid() AS uid) = alumno_id));
create policy "alumno lee sus propios bloques" on public.rutina_bloques as permissive for select to public using (((( SELECT auth.uid() AS uid) = alumno_id) AND (EXISTS ( SELECT 1
   FROM alumnos a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND (a.activo = true) AND ((a.periodo_inicio IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date >= a.periodo_inicio)) AND ((a.periodo_fin IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date <= a.periodo_fin)))))));
create policy "alumno lee su propia rutina" on public.rutina_ejercicios as permissive for select to public using (((( SELECT auth.uid() AS uid) = alumno_id) AND (EXISTS ( SELECT 1
   FROM alumnos a
  WHERE ((a.id = ( SELECT auth.uid() AS uid)) AND (a.activo = true) AND ((a.periodo_inicio IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date >= a.periodo_inicio)) AND ((a.periodo_fin IS NULL) OR (((now() AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date <= a.periodo_fin)))))));
create policy "alumno gestiona bloques de sus sesiones" on public.sesion_bloques as permissive for all to authenticated using ((EXISTS ( SELECT 1
   FROM sesiones s
  WHERE ((s.id = sesion_bloques.sesion_id) AND (s.alumno_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM sesiones s
  WHERE ((s.id = sesion_bloques.sesion_id) AND (s.alumno_id = ( SELECT auth.uid() AS uid))))));
create policy "alumno gestiona ejercicios de sus sesiones" on public.sesion_ejercicios as permissive for all to public using ((EXISTS ( SELECT 1
   FROM sesiones s
  WHERE ((s.id = sesion_ejercicios.sesion_id) AND (s.alumno_id = ( SELECT auth.uid() AS uid)))))) with check ((EXISTS ( SELECT 1
   FROM sesiones s
  WHERE ((s.id = sesion_ejercicios.sesion_id) AND (s.alumno_id = ( SELECT auth.uid() AS uid))))));
create policy "alumno borra sus propias sesiones" on public.sesiones as permissive for delete to public using ((( SELECT auth.uid() AS uid) = alumno_id));
create policy "alumno crea sesiones de sus propios dias" on public.sesiones as permissive for insert to public with check (((( SELECT auth.uid() AS uid) = alumno_id) AND (EXISTS ( SELECT 1
   FROM entrenamiento_dias d
  WHERE ((d.id = sesiones.dia_id) AND (d.alumno_id = ( SELECT auth.uid() AS uid)))))));
create policy "alumno lee sus sesiones" on public.sesiones as permissive for select to public using ((( SELECT auth.uid() AS uid) = alumno_id));

grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.admins to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.alumnos to anon, authenticated, service_role;
grant SELECT on public.conversacion_mensajes to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.conversacion_mensajes to service_role;
grant SELECT on public.conversaciones to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.conversaciones to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.ejercicios to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.entrenamiento_dias to anon, authenticated, service_role;
grant SELECT on public.notificaciones to authenticated;
grant UPDATE (leida_at) on public.notificaciones to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.notificaciones to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.periodos_archivados to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.rutina_bloques to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.rutina_ejercicios to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.sesion_bloques to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.sesion_ejercicios to anon, authenticated, service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public.sesiones to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Realtime: lo que hoy está en la publicación de Supabase
-- ---------------------------------------------------------------------------

create publication supabase_realtime for table public.notificaciones, public.conversacion_mensajes;
