/** Una opción de los filtros de recetas (la comida, por ejemplo). */
export function ChipFiltro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`min-h-11 shrink-0 rounded-full border px-4 py-2 text-base lg:px-3 lg:text-[0.9375rem] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
        activo
          ? "border-verde bg-verde text-ink"
          : "border-surface-high bg-surface text-body hover:border-verde-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** "Desayuno" → "Desayunos", "Colación" → "Colaciones". */
export function comidaEnPlural(nombre: string): string {
  return nombre === "Colación" ? "Colaciones" : `${nombre}s`;
}
