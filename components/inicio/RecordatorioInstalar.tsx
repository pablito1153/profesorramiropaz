"use client";

import { useSyncExternalStore } from "react";
import { Download, X } from "lucide-react";
import { debeMostrarRecordatorio } from "@/lib/instalacion";
import { GuiaInstalacion, useInstalacion } from "./InstalarApp";

const CLAVE_CERRADO = "rp:recordatorio-instalar-cerrado";
const EVENTO_CERRADO = "rp:recordatorio-instalar-cerrado";

function leerCerrado(): number | null {
  try {
    const crudo = window.localStorage.getItem(CLAVE_CERRADO);
    return crudo === null ? null : Number(crudo);
  } catch {
    return null;
  }
}

function suscribirCerrado(avisar: () => void) {
  window.addEventListener(EVENTO_CERRADO, avisar);
  return () => window.removeEventListener(EVENTO_CERRADO, avisar);
}

/** Si toca mostrarlo ahora. Un booleano: estable entre lecturas, como pide `useSyncExternalStore`. */
const tocaMostrar = () => debeMostrarRecordatorio(Date.now(), leerCerrado());
// En el servidor nunca: ahí no se sabe si la app está instalada.
const enServidor = () => false;

function ahoraNo() {
  try {
    window.localStorage.setItem(CLAVE_CERRADO, String(Date.now()));
  } catch {
    // Sin almacenamiento vuelve a aparecer en la próxima carga; no es grave.
  }
  window.dispatchEvent(new Event(EVENTO_CERRADO));
}

/**
 * Aviso arriba de cada pantalla del alumno cuando la está usando desde el
 * navegador: que la instale y la abra desde el ícono. "Ahora no" lo esconde
 * unos días (`DIAS_ENTRE_RECORDATORIOS`) y después vuelve; desaparece para
 * siempre cuando la app se abre instalada.
 *
 * No se dibuja en el servidor: ahí no se sabe si está instalada, y quien ya
 * la tiene vería el aviso parpadear al cargar.
 */
export function RecordatorioInstalar({ verde = false }: { verde?: boolean }) {
  const mostrar = useSyncExternalStore(suscribirCerrado, tocaMostrar, enServidor);
  const { plataforma, instalada, nativa, instalar, guiaAbierta, cerrarGuia } = useInstalacion();

  if (!mostrar || instalada) return null;

  const tono = verde
    ? { borde: "border-verde-light/40", icono: "bg-verde", boton: "bg-verde", anillo: "focus-visible:ring-verde-light" }
    : { borde: "border-blue-light/40", icono: "bg-blue", boton: "bg-blue", anillo: "focus-visible:ring-blue-light" };

  return (
    <div className="px-4 pt-4 lg:px-6">
      <div
        role="region"
        aria-label="Instalar la app"
        className={`mx-auto flex w-full max-w-3xl items-center gap-3 rounded-lg border ${tono.borde} bg-surface p-3 sm:gap-4 sm:p-4`}
      >
        <span className={`hidden h-10 w-10 shrink-0 items-center justify-center rounded-md ${tono.icono} text-ink sm:flex`}>
          <Download className="h-5 w-5" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-body">
          <span className="font-bold text-ink">Estás en el navegador.</span> Instalá la app y abrila desde el ícono: es
          más cómoda y más rápida.
        </p>
        <button
          type="button"
          onClick={instalar}
          className={`shrink-0 rounded-full ${tono.boton} px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink focus-visible:outline-none focus-visible:ring-2 ${tono.anillo}`}
        >
          {nativa ? "Instalar" : "Ver cómo"}
        </button>
        <button
          type="button"
          onClick={ahoraNo}
          aria-label="Ahora no"
          title="Ahora no"
          className="-mr-1 shrink-0 rounded-full p-1.5 text-muted transition-colors hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <GuiaInstalacion abierta={guiaAbierta} onCerrar={cerrarGuia} plataforma={plataforma} />
    </div>
  );
}
