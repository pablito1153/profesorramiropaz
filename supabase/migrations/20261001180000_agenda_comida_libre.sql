-- Mis comidas: el alumno puede anotar algo que comió y que no está entre las
-- recetas de la app ("Milanesas con ensalada"). Es una fila más de
-- nutricion_agenda, pero con `texto_libre` en vez de `receta_id`.
--
-- Aditiva: las filas que ya existen siguen siendo válidas (todas tienen
-- receta_id y texto_libre queda en null), no se toca ningún dato.

alter table public.nutricion_agenda
  alter column receta_id drop not null;

alter table public.nutricion_agenda
  add column texto_libre text;

-- Una comida es o una receta o un texto, nunca las dos cosas ni ninguna.
alter table public.nutricion_agenda
  add constraint nutricion_agenda_receta_o_texto_chk
  check ((receta_id is not null) <> (texto_libre is not null));

-- Mismo tope que `LARGO_MAXIMO_TEXTO_LIBRE` en lib/comida-libre.ts. Sin
-- espacios en los costados, para que "Pasta" y "Pasta " no cuenten como dos.
alter table public.nutricion_agenda
  add constraint nutricion_agenda_texto_libre_chk
  check (
    texto_libre is null
    or (char_length(texto_libre) between 1 and 80 and texto_libre = btrim(texto_libre))
  );

-- El unique de (alumno, fecha, categoria, receta) no frena duplicados cuando
-- receta_id es null (los null nunca chocan entre sí), así que el mismo texto en
-- el mismo momento se controla con este índice parcial.
create unique index nutricion_agenda_texto_libre_uniq
  on public.nutricion_agenda (alumno_id, fecha, categoria_id, texto_libre)
  where texto_libre is not null;

-- La policy de INSERT exigía receta publicada y categoría vinculada a esa
-- receta. Con texto libre no hay receta que validar: alcanza con ser el dueño
-- y alumno activo (la categoría ya queda controlada por la foreign key).
-- Las policies de SELECT y DELETE no cambian: ya cubren cualquier fila propia.
drop policy "alumno crea en su propia agenda" on public.nutricion_agenda;

create policy "alumno crea en su propia agenda"
  on public.nutricion_agenda for insert to authenticated
  with check (
    (select auth.uid()) = alumno_id
    and public.nutricion_es_alumno_activo()
    and (
      texto_libre is not null
      or (
        exists (
          select 1 from public.nutricion_recetas r
          where r.id = nutricion_agenda.receta_id and r.estado = 'publicada'
        )
        and exists (
          select 1 from public.nutricion_receta_categorias rc
          where rc.receta_id = nutricion_agenda.receta_id
            and rc.categoria_id = nutricion_agenda.categoria_id
        )
      )
    )
  );
