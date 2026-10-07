-- Nota opcional del admin sobre un alumno fijado ("le falta cargar los días 3 y 4").
-- Aditiva. La policy existente (admin_id = auth.uid(), for all) cubre la columna
-- nueva: la nota es de quien fijó, igual que el pin. Desfijar borra la fila y
-- con ella la nota.

alter table public.admin_alumnos_fijados
  add column nota text null
  constraint admin_alumnos_fijados_nota_largo check (nota is null or char_length(nota) <= 200);
