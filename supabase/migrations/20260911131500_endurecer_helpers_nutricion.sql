-- Los helpers sólo consultan la fila propia de admins/alumnos, cuyas tablas
-- ya tienen RLS. SECURITY INVOKER alcanza y evita exponer funciones definer.
alter function public.nutricion_es_admin() security invoker;
alter function public.nutricion_es_alumno_activo() security invoker;
