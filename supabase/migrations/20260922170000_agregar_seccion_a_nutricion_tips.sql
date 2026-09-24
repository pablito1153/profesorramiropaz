alter table public.nutricion_tips
  add column seccion text not null default 'contenido'
  check (seccion in ('contenido', 'suplementacion'));

drop index if exists nutricion_tips_estado_orden_idx;

create index nutricion_tips_seccion_estado_orden_idx
  on public.nutricion_tips (seccion, estado, orden);
