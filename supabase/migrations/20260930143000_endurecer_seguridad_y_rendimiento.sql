begin;

-- Las RPC internas se invocan exclusivamente desde Server Actions con la
-- service role. PostgREST concede EXECUTE a PUBLIC por defecto al crear una
-- función, por lo que se revoca explícitamente y se fija un search_path
-- inmutable. SECURITY INVOKER evita que un cambio futuro convierta una RPC
-- interna en una vía para saltarse RLS.
do $block$
declare
  funcion record;
begin
  for funcion in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'reprogramar_turno',
        'mover_dia',
        'guardar_rutina_dia',
        'ejercicios_recientes',
        'ejercicios_entrenados_alumno',
        'consumir_rate_limit',
        'limpiar_seguridad_turnos'
      ])
  loop
    execute format('alter function %s security invoker', funcion.firma);
    execute format('alter function %s set search_path to pg_catalog, public', funcion.firma);
    execute format('revoke all on function %s from public, anon, authenticated', funcion.firma);
    execute format('grant execute on function %s to service_role', funcion.firma);
  end loop;

  -- Las funciones trigger nunca deben ser RPC públicas. No necesitan un
  -- GRANT para dispararse desde su trigger asociado.
  for funcion in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'validar_un_turno_futuro_por_cliente',
        'finanzas_mensualidad_completar',
        'finanzas_mensualidad_cerrar_vigente_anterior'
      ])
  loop
    execute format('alter function %s security invoker', funcion.firma);
    execute format('alter function %s set search_path to pg_catalog, public', funcion.firma);
    execute format('revoke all on function %s from public, anon, authenticated', funcion.firma);
  end loop;

  -- Estos triggers necesitan conservar SECURITY DEFINER para actualizar
  -- tablas que el rol que dispara el evento no puede modificar. Se elimina
  -- únicamente la posibilidad de llamarlos como RPC.
  for funcion in
    select p.oid::regprocedure as firma
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = any (array[
        'ejercicios_incrementar_uso',
        'rls_auto_enable'
      ])
  loop
    execute format('alter function %s set search_path to pg_catalog, public', funcion.firma);
    execute format('revoke all on function %s from public, anon, authenticated', funcion.firma);
  end loop;
end
$block$;

-- auth.uid() dentro de un SELECT se evalúa una sola vez por consulta en vez
-- de una vez por fila. Se alteran sólo las 22 políticas detectadas por el
-- advisor y se conserva su comando, rol y condición exactos.
do $block$
declare
  politica record;
  clausula_using text;
  clausula_check text;
begin
  for politica in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (tablename || ':' || policyname) = any (array[
        'sesion_ejercicios:alumno gestiona ejercicios de sus sesiones',
        'sesion_series:alumno gestiona series de sus sesiones',
        'alumnos:alumno lee su propio perfil',
        'admins:admin lee su propio perfil',
        'alumno_perfiles:alumno gestiona su perfil',
        'entrenamiento_dias:alumno lee sus propios dias',
        'rutina_bloques:alumno lee sus propios bloques',
        'rutina_ejercicios:alumno lee su propia rutina',
        'sesiones:alumno lee sus sesiones',
        'sesiones:alumno crea sesiones de sus propios dias',
        'sesiones:alumno borra sus propias sesiones',
        'periodos_archivados:alumno lee sus periodos archivados',
        'finanzas_mensualidades:admin gestiona sus propias mensualidades',
        'finanzas_ingresos_extra:admin gestiona sus propios ingresos extra',
        'nutricion_agenda:alumno lee su propia agenda',
        'nutricion_agenda:alumno borra su propia agenda',
        'nutricion_agenda:alumno crea en su propia agenda',
        'nutricion_sugerencias:alumno lee sus propias sugerencias',
        'nutricion_sugerencias:alumno crea sus propias sugerencias',
        'nutricion_sugerencias:alumno borra su sugerencia pendiente',
        'nutricion_mediciones_imc:alumno lee sus propias mediciones de imc',
        'nutricion_mediciones_imc:alumno crea sus propias mediciones de imc'
      ])
  loop
    clausula_using := case
      when politica.qual is null then ''
      else format(' using (%s)', replace(politica.qual, 'auth.uid()', '(select auth.uid())'))
    end;
    clausula_check := case
      when politica.with_check is null then ''
      else format(' with check (%s)', replace(politica.with_check, 'auth.uid()', '(select auth.uid())'))
    end;

    execute format(
      'alter policy %I on %I.%I%s%s',
      politica.policyname,
      politica.schemaname,
      politica.tablename,
      clausula_using,
      clausula_check
    );
  end loop;
end
$block$;

-- Índices para las columnas FK que no quedan cubiertas por una PK/UNIQUE
-- cuyo primer campo sea la propia FK. Además aceleran cascadas y deletes del
-- registro padre, que de otro modo fuerzan un scan completo del hijo.
create index if not exists turnos_antropometria_cliente_idx
  on public.turnos_antropometria (cliente_id, estado, fecha, hora);

create index if not exists antropometria_resultados_cliente_idx
  on public.antropometria_resultados (cliente_id);
create index if not exists entrenamiento_dias_periodo_archivado_idx
  on public.entrenamiento_dias (periodo_archivado_id);
create index if not exists nutricion_agenda_categoria_idx
  on public.nutricion_agenda (categoria_id);
create index if not exists nutricion_agenda_receta_idx
  on public.nutricion_agenda (receta_id);
create index if not exists nutricion_sugerencias_receta_idx
  on public.nutricion_sugerencias (receta_id);
create index if not exists sesion_bloques_rutina_bloque_idx
  on public.sesion_bloques (rutina_bloque_id);
create index if not exists nutricion_suplementos_alumno_tip_idx
  on public.nutricion_suplementos_alumno (tip_id);
create index if not exists plantilla_dia_ejercicios_ejercicio_idx
  on public.plantilla_dia_ejercicios (ejercicio_id);
create index if not exists plantilla_ejercicios_ejercicio_idx
  on public.plantilla_ejercicios (ejercicio_id);
create index if not exists rutina_bloques_alumno_idx
  on public.rutina_bloques (alumno_id);
create index if not exists rutina_bloques_dia_idx
  on public.rutina_bloques (dia_id);
create index if not exists rutina_ejercicios_bloque_idx
  on public.rutina_ejercicios (bloque_id);
create index if not exists rutina_ejercicios_ejercicio_idx
  on public.rutina_ejercicios (ejercicio_id);
create index if not exists sesion_ejercicios_ejercicio_idx
  on public.sesion_ejercicios (ejercicio_id);
create index if not exists sesion_ejercicios_rutina_ejercicio_idx
  on public.sesion_ejercicios (rutina_ejercicio_id);
create index if not exists sesiones_alumno_idx
  on public.sesiones (alumno_id);

commit;
