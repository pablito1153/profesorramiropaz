"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { fechaCorta } from "@/lib/fecha";
import { HojaInferior } from "@/components/HojaInferior";
import { CalendarioMes } from "./CalendarioMes";

/**
 * Bottom sheet para elegir el día destino de "Copiar comidas". No dispara
 * ninguna consulta propia: los puntos de días-con-comida sólo se muestran
 * para meses que el padre ya tiene en memoria (`obtenerCoberturaDelMes`
 * devuelve vacío si no), así navegar acá nunca agrega carga extra. La copia
 * en sí nunca borra ni pisa nada (ver `copiarDiaAgendaAction`), así que no
 * hace falta confirmar antes de elegir: alcanza con la aclaración de abajo.
 */
export function CopiarDia({
  abierto,
  fechaOrigen,
  hoy,
  obtenerCoberturaDelMes,
  totalCategorias,
  onElegirDestino,
  onCerrar,
  copiando,
}: {
  abierto: boolean;
  fechaOrigen: string | null;
  hoy: string;
  obtenerCoberturaDelMes: (anio: number, mes: number) => Map<string, number>;
  totalCategorias: number;
  onElegirDestino: (fechaDestino: string) => void;
  onCerrar: () => void;
  copiando: boolean;
}) {
  const [anio, setAnio] = useState(() => Number((fechaOrigen ?? hoy).slice(0, 4)));
  const [mes, setMes] = useState(() => Number((fechaOrigen ?? hoy).slice(5, 7)));

  // Reabre siempre centrado en el mes del día de origen, no en el último mes
  // que se haya llegado a mirar la vez anterior. Ajustado durante el render
  // (mismo patrón que NavEntrenamientos con pathnamePrevio) y no en un
  // efecto, para no disparar un setState-en-efecto solo para reflejar un
  // prop que ya cambió en este mismo render.
  const [origenPrevio, setOrigenPrevio] = useState(fechaOrigen);
  if (fechaOrigen && fechaOrigen !== origenPrevio) {
    setOrigenPrevio(fechaOrigen);
    setAnio(Number(fechaOrigen.slice(0, 4)));
    setMes(Number(fechaOrigen.slice(5, 7)));
  }

  function cambiarMes(delta: -1 | 1) {
    setMes((mesActual) => {
      let nuevo = mesActual + delta;
      if (nuevo < 1) {
        nuevo = 12;
        setAnio((a) => a - 1);
      } else if (nuevo > 12) {
        nuevo = 1;
        setAnio((a) => a + 1);
      }
      return nuevo;
    });
  }

  if (!fechaOrigen) return null;

  return (
    <HojaInferior abierto={abierto} etiqueta="Copiar comidas a otro día" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Copiar comidas</p>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Elegí el día</h2>
          <p className="mt-1 text-sm text-body">
            Se copian las comidas de {fechaCorta(fechaOrigen)}. No se borra ni se reemplaza nada: si el día elegido
            ya tiene una comida igual, no se duplica.
          </p>
        </div>

        {copiando ? (
          <div className="flex items-center justify-center gap-2 py-10 text-muted">
            <Loader2 className="h-5 w-5 animate-spin text-verde-light" />
            Copiando…
          </div>
        ) : (
          <CalendarioMes
            anio={anio}
            mes={mes}
            hoy={hoy}
            fechaSeleccionada={null}
            fechaDeshabilitada={fechaOrigen}
            coberturaPorDia={obtenerCoberturaDelMes(anio, mes)}
            totalCategorias={totalCategorias}
            onSeleccionar={onElegirDestino}
            onCambiarMes={cambiarMes}
          />
        )}
      </div>
    </HojaInferior>
  );
}
