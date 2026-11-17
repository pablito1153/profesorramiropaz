"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { useConexion } from "@/components/admin/useConexion";
import { useAvisoSalida } from "@/components/admin/useAvisoSalida";
import { conProteccionDeRed } from "@/components/admin/proteccion-de-red";
import { AvisoBorradorRecuperable } from "../constructor/AvisoBorradorRecuperable";
import { BarraGuardado } from "../constructor/BarraGuardado";
import { baseDe, claveBorradorLocal } from "../constructor/borrador-local";
import { useBorradorLocal } from "../constructor/useBorradorLocal";
import { EditorBloques } from "../constructor/EditorBloques";
import {
  mismoContenido,
  serializarBorrador,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioCatalogo,
} from "../constructor/tipos";
import { guardarPlantillaAction } from "./actions";

// Fuera del componente: `useActionState` necesita una función estable.
const guardarSeguro = conProteccionDeRed(guardarPlantillaAction);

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
  adminId,
  tipo,
  plantillaId,
  nombreInicial,
  bloquesIniciales,
  esCopia,
  origenId = null,
  catalogo,
  recientes,
  masUtilizados,
  plantillas,
  plantillasDia,
}: {
  /** Con quién se firma el borrador local: dos admins en el mismo navegador no se mezclan. */
  adminId: string;
  tipo: TipoPlantilla;
  /** null = se va a crear una plantilla nueva al guardar. */
  plantillaId: string | null;
  nombreInicial: string;
  bloquesIniciales: BloqueBorrador[];
  /** Sólo para el título: se partió de otra plantilla. */
  esCopia: boolean;
  /** De qué plantilla se partió al copiar: distingue los borradores de "nueva vacía" y "nueva a partir de X". */
  origenId?: string | null;
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
}) {
  const router = useRouter();
  const [nombre, setNombre] = useState(nombreInicial);
  const [borrador, setBorrador] = useState<BloqueBorrador[]>(bloquesIniciales);
  const [estado, enviar, guardando] = useActionState(guardarSeguro, undefined);

  const hayCambios = nombre !== nombreInicial || !mismoContenido(borrador, bloquesIniciales);

  // Guardar termina volviendo a la lista: es donde el profe ve el resultado, y
  // así no queda un editor abierto que al confirmar de nuevo crearía una
  // segunda plantilla igual.
  const guardada = Boolean(estado?.ok);

  const { enLinea, recuperada } = useConexion();
  const base = useMemo(() => baseDe(bloquesIniciales, nombreInicial), [bloquesIniciales, nombreInicial]);
  const local = useBorradorLocal({
    // Editar una plantilla existente y crear una nueva (vacía o copia de X) son borradores distintos.
    clave: claveBorradorLocal({
      adminId,
      tipo: `plantilla-${tipo}`,
      id: plantillaId ?? `nueva-${origenId ?? "vacia"}`,
    }),
    bloques: borrador,
    nombre,
    base,
    hayCambios,
    habilitado: !guardada,
  });
  const { borrar: borrarCopiaLocal } = local;

  // El guardado remoto se confirmó: recién ahora la copia local sobra.
  useEffect(() => {
    if (!guardada) return;
    borrarCopiaLocal();
    router.push(RUTA_LISTA);
  }, [guardada, borrarCopiaLocal, router]);

  useAvisoSalida(
    hayCambios && !guardada,
    local.copia === "guardada"
      ? "Tus cambios están conservados en este dispositivo, pero todavía no se guardaron en el servidor. ¿Salir igual?"
      : "Tenés cambios sin guardar. ¿Salir igual?",
  );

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
        error={
          estado && !estado.ok
            ? // Sin plantillaId el guardado CREA: si se cortó con el pedido en vuelo puede haberse creado igual.
              plantillaId === null && "incierto" in estado && estado.incierto
              ? `${estado.error} Antes de reintentar, revisá en la lista que la plantilla no se haya creado.`
              : estado.error
            : null
        }
        onDescartar={() => {
          setNombre(nombreInicial);
          setBorrador(bloquesIniciales);
        }}
        formId={ID_FORM}
        enLinea={enLinea}
        conexionRecuperada={recuperada}
        copiaLocal={local.copia}
      />

      {local.pendiente && (
        <AvisoBorradorRecuperable
          guardadoEn={local.pendiente.guardadoEn}
          conflicto={local.conflicto}
          onRecuperar={() => {
            const recuperado = local.recuperar();
            if (!recuperado) return;
            setBorrador(recuperado.bloques);
            if (recuperado.nombre !== undefined) setNombre(recuperado.nombre);
          }}
          onDescartar={local.descartar}
        />
      )}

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
