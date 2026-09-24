import { AlertCircle } from "lucide-react";

/**
 * Lo que se muestra cuando una consulta de Finanzas falla: un error explícito
 * en vez de números en cero que parezcan reales.
 */
export function ErrorCarga({ mensaje }: { mensaje: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-danger/40 bg-surface p-5">
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-bold text-ink">{mensaje}</p>
        <p className="text-sm text-muted">
          Los números no se muestran para no confundirlos con los reales. Recargá la página en un rato.
        </p>
      </div>
    </div>
  );
}
