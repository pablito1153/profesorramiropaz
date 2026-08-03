"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { BarraGuardado } from "../constructor/BarraGuardado";
import { EditorBloques } from "../constructor/EditorBloques";
import {
  mismoContenido,
  serializarBorrador,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioCatalogo,
} from "../constructor/tipos";
import { guardarPlantillaAction } from "./actions";

const ID_FORM = "editor-plantilla";
const RUTA_LISTA = "/admin/entrenamientos/plantillas";

export type TipoPlantilla = "bloque" | "dia";

/**
 * El editor de bloques puesto al servicio de una plantilla. Es la otra cáscara
 * de `EditorBloques`, hermana de `ConstructorRutina`: la diferencia entre
 * "crear desde cero" y "crear desde otra plantilla" es sólo con qué
 * `bloquesIniciales` se lo monta.
 *
 * Con `plantillaId` en null el guardado CREA una plantilla nueva. Por eso
 * "desde otra plantilla" no puede pisar la original: se abre con una copia
 * (todo en `id: null`, ver `bloquesDesdePlantilla`) y sin id al que apuntar.
 */
export function EditorPlantilla({
  tipo,
  plantillaId,
  nombreInicial,
  bloquesIniciales,
  esCopia,
  catalogo,
  recientes,
  masUtilizados,
  plantillas,
  plantillasDia,
}: {
  tipo: TipoPlantilla;
  /** null = se va a crear una plantilla nueva al guardar. */
  plantillaId: string | null;
  nombreInicial: string;
  bloquesIniciales: BloqueBorrador[];
  /** Sólo para el título: se partió de otra plantilla. */
  esCopia: boolean;
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(nombreInicial);
  const [borrador, setBorrador] = useState<BloqueBorrador[]>(bloquesIniciales);
  const [estado, enviar, guardando] = useActionState(guardarPlantillaAction, undefined);

  const hayCambios = nombre !== nombreInicial || !mismoContenido(borrador, bloquesIniciales);

  // Guardar termina volviendo a la lista: es donde el profe ve el resultado, y
  // así no queda un editor abierto que al confirmar de nuevo crearía una
  // segunda plantilla igual.
  useEffect(() => {
    if (estado?.ok) router.push(RUTA_LISTA);
  }, [estado, router]);

  useEffect(() => {
    if (!hayCambios || estado?.ok) return;
    function interceptar(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", interceptar);
    return () => window.removeEventListener("beforeunload", interceptar);
  }, [hayCambios, estado]);

  // En una plantilla de bloque el nombre del bloque ES el de la plantilla: no
  // se edita aparte (ver `nombreBloqueEditable`), así que se copia al serializar.
  const borradorParaGuardar =
    tipo === "bloque" ? borrador.map((b) => ({ ...b, nombre: nombre.trim() || b.nombre })) : borrador;

  // Aplicar una plantilla desde el cajón suma un bloque al final, y una
  // plantilla de bloque es uno solo: en ese modo directamente no se ofrecen.
  const plantillasDelCajon = tipo === "dia" ? plantillas : [];
  const plantillasDiaDelCajon = tipo === "dia" ? plantillasDia : [];

  const queEs = tipo === "bloque" ? "plantilla de bloque" : "plantilla de día";
  const titulo = plantillaId
    ? `Editando ${queEs}`
    : esCopia
      ? `Nueva ${queEs}, a partir de una copia`
      : `Nueva ${queEs}`;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-3">
        <Link
          href={RUTA_LISTA}
          className="flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Plantillas
        </Link>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">{titulo}</span>
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder={tipo === "bloque" ? "Ej: Calentamiento tren superior" : "Ej: Full body A"}
            aria-label="Nombre de la plantilla"
            className="hover-field w-full max-w-xl rounded-md bg-surface-high px-4 py-3 text-lg font-bold text-ink outline-none transition-shadow placeholder:font-normal placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
        </label>
      </div>

      <BarraGuardado
        hayCambios={hayCambios}
        // Se guardó y estamos yendo a la lista: sigue bloqueado para que un
        // segundo click no cree una plantilla igual al lado de la primera.
        guardando={guardando || Boolean(estado?.ok)}
        error={estado && !estado.ok ? estado.error : null}
        onDescartar={() => {
          setNombre(nombreInicial);
          setBorrador(bloquesIniciales);
        }}
        formId={ID_FORM}
      />

      <EditorBloques
        bloques={borrador}
        setBloques={setBorrador}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        // Sin alumno adelante no hay "ya entrenados": el cajón omite la sección.
        entrenados={[]}
        plantillas={plantillasDelCajon}
        plantillasDia={plantillasDiaDelCajon}
        formId={ID_FORM}
        onGuardar={enviar}
        camposOcultos={
          <>
            <input type="hidden" name="tipo" value={tipo} />
            <input type="hidden" name="plantillaId" value={plantillaId ?? ""} />
            <input type="hidden" name="nombre" value={nombre} />
            <input type="hidden" name="borrador" value={JSON.stringify(serializarBorrador(borradorParaGuardar))} />
          </>
        }
        titulo={nombre.trim() || <span className="text-muted">Sin nombre</span>}
        maxBloques={tipo === "bloque" ? 1 : undefined}
        nombreBloqueEditable={tipo === "dia"}
      />
    </div>
  );
}
