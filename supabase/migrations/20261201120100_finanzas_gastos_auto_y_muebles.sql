-- Dos categorías de gasto nuevas: "Auto y seguro" y "Muebles y escritorio".
-- Sólo amplía el CHECK: ninguna fila existente queda inválida. El código viejo
-- sigue funcionando (no conoce las categorías nuevas, pero no las usa).
-- Mantener sincronizada con lib/finanzas-gastos.ts.

alter table public.finanzas_gastos
  drop constraint if exists finanzas_gastos_categoria_check;

alter table public.finanzas_gastos
  add constraint finanzas_gastos_categoria_check
    check (categoria in (
      'alquiler', 'equipamiento', 'publicidad', 'colaboradores', 'software', 'impuestos',
      'auto', 'muebles', 'otros'
    ));
