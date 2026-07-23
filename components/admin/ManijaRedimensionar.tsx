"use client";

/** Barra angosta para redimensionar un panel por arrastre. Doble click restaura el ancho por defecto. */
export function ManijaRedimensionar({
  etiqueta,
  onPointerDown,
  onDoubleClick,
  className = "",
}: {
  etiqueta: string;
  onPointerDown: (e: React.PointerEvent) => void;
  onDoubleClick?: () => void;
  className?: string;
}) {
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={etiqueta}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      // Sin `relative`/`absolute` acá: el posicionamiento queda enteramente a
      // cargo de quien la usa (className) — hardcodear una utilidad de
      // `position` en el componente base choca con la que pase el caller,
      // porque ambas son la misma categoría de utilidad y Tailwind no
      // resuelve el empate por orden de aparición en el string de clases.
      className={`group flex w-2 shrink-0 cursor-col-resize touch-none select-none items-center justify-center ${className}`}
    >
      <div className="h-full w-px bg-surface-high transition-colors group-hover:bg-blue-light group-active:bg-blue-light" />
    </div>
  );
}
