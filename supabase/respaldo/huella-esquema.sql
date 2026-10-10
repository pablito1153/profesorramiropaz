-- Huella del esquema que toca la migración de la conversación única: un hash
-- por categoría de objetos. Se corre igual en producción y en el ensayo local
-- (con supabase/tests/esquema-produccion.sql cargado): si coinciden, ese
-- archivo es una copia fiel de lo que hay en producción hoy.
with t(n) as (values ('admins'),('alumnos'),('ejercicios'),('periodos_archivados'),('entrenamiento_dias'),('rutina_bloques'),
  ('rutina_ejercicios'),('sesiones'),('sesion_ejercicios'),('sesion_bloques'),('conversaciones'),('conversacion_mensajes'),('notificaciones')),
rel as (select c.oid, c.relname from pg_class c join pg_namespace s on s.oid = c.relnamespace and s.nspname = 'public' join t on t.n = c.relname),
cols as (select string_agg(format('%s.%s %s %s %s', r.relname, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull,
    coalesce(pg_get_expr(d.adbin, d.adrelid), '')), E'\n' order by r.relname, a.attnum) s
  from rel r join pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
  left join pg_attrdef d on d.adrelid = r.oid and d.adnum = a.attnum),
cons as (select string_agg(format('%s %s %s', r.relname, k.conname, pg_get_constraintdef(k.oid)), E'\n' order by r.relname, k.conname) s
  from rel r join pg_constraint k on k.conrelid = r.oid
  -- Sin los NOT NULL que Postgres 18 (el ensayo local) cataloga como restricciones y 17 no.
  where k.contype <> 'n' and (k.contype <> 'f' or k.confrelid in (select oid from rel) or k.confrelid = 'auth.users'::regclass)),
idx as (select string_agg(pg_get_indexdef(i.indexrelid), E'\n' order by pg_get_indexdef(i.indexrelid)) s
  from rel r join pg_index i on i.indrelid = r.oid),
pol as (select string_agg(format('%s %s %s %s %s %s', r.relname, p.polname, p.polcmd, p.polpermissive,
    coalesce(pg_get_expr(p.polqual, p.polrelid), ''), coalesce(pg_get_expr(p.polwithcheck, p.polrelid), '')), E'\n' order by r.relname, p.polname) s
  from rel r join pg_policy p on p.polrelid = r.oid),
rls as (select string_agg(format('%s %s', c.relname, c.relrowsecurity), E'\n' order by c.relname) s
  from pg_class c join rel r on r.oid = c.oid),
grt as (select string_agg(format('%s %s %s', g.table_name, g.grantee, g.privilege_type), E'\n' order by g.table_name, g.grantee, g.privilege_type) s
  from information_schema.role_table_grants g join t on t.n = g.table_name
  where g.table_schema = 'public' and g.grantee in ('anon', 'authenticated', 'service_role')),
trg as (select string_agg(pg_get_triggerdef(tg.oid), E'\n' order by tg.tgname) s
  from rel r join pg_trigger tg on tg.tgrelid = r.oid
  where not tg.tgisinternal and tg.tgname not in ('sincronizar_categoria_ejercicio_trg', 'trg_ejercicios_incrementar_uso')),
-- Funciones que la migración usa o conserva: firma, atributos y cuerpo.
fun as (select string_agg(format('%s(%s) %s %s %s %s', p.proname, pg_get_function_identity_arguments(p.oid),
    pg_get_function_result(p.oid), p.prosecdef, p.provolatile, md5(replace(p.prosrc, E'\r', ''))), E'\n' order by p.proname) s
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public'
  where p.proname in ('es_responsable_de', 'alumnos_limpiar_avisos_del_responsable_anterior', 'conversacion_mensajes_completar_ejercicio_ancla',
    'conversaciones_limpiar_notificaciones', 'notificaciones_limpiar_sesion_borrada')),
-- Las cuatro que la migración reemplaza: firma y retorno (lo que tiene que aceptar `create or replace`).
firmas as (select string_agg(format('%s(%s) %s', p.proname, pg_get_function_arguments(p.oid), pg_get_function_result(p.oid)), E'\n' order by p.proname) s
  from pg_proc p join pg_namespace s on s.oid = p.pronamespace and s.nspname = 'public'
  where p.proname in ('enviar_mensaje_conversacion', 'marcar_conversacion_leida', 'crear_mensajes_de_sesion', 'videos_conversacion_huerfanos')),
pub as (select string_agg(schemaname || '.' || tablename, ',' order by tablename) s
  from pg_publication_tables where pubname = 'supabase_realtime' and tablename in (select n from t))
select
  md5((select s from cols)) as columnas,
  md5((select s from cons)) as restricciones,
  md5((select s from idx)) as indices,
  md5((select s from pol)) as policies,
  md5((select s from rls)) as rls,
  md5((select s from grt)) as permisos,
  md5((select s from trg)) as triggers,
  md5((select s from fun)) as funciones,
  md5((select s from firmas)) as firmas_reemplazadas,
  (select s from pub) as realtime;
