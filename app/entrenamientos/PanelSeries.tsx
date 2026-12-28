"use client";

import type { ComponentProps } from "react";
import { nombreDeGrupo } from "@/lib/agrupamiento";
import { serieQueSigue } from "@/lib/recorrido-sesion";
import { CuerpoEjercicio } from "./CuerpoEjercicio";
import { PanelVueltas } from "./PanelVueltas";

/** Lo que se carga de una sentada: un ejercicio solo, serie por serie, o un grupo alternado, vuelta por vuelta. */
export function PanelSeries({ ejercicios, ...resto }: ComponentProps<typeof PanelVueltas>) {
  const esGrupo = ejercicios.length > 1;
  const [unico] = ejercicios;

  return (
    <fieldset className="flex min-w-0 flex-col gap-5">
      <legend className="sr-only">
        {esGrupo ? `${nombreDeGrupo(ejercicios.length)}: ` : ""}
        {ejercicios.map((e) => e.nombre).join(", ")}
      </legend>

      {ejercicios.map((ej) => (
        <div key={ej.id} className="contents">
          <input type="hidden" name={`ejercicio-${ej.id}`} value={ej.ejercicioId} />
          <input type="hidden" name={`porLado-${ej.id}`} value={ej.porLado ? "1" : "0"} />
          <input type="hidden" name={`tipoMedida-${ej.id}`} value={ej.tipoMedida} />
          {/* Siempre "segundos", nunca la unidad del plan: los campos de duración
              mandan el total en segundos aunque se haya planificado en minutos. */}
          <input type="hidden" name={`unidadTiempo-${ej.id}`} value="segundos" />
          <input type="hidden" name={`alFallo-${ej.id}`} value={ej.alFallo ? "1" : "0"} />
          <input type="hidden" name={`sinPeso-${ej.id}`} value={ej.sinPeso ? "1" : "0"} />
        </div>
      ))}

      {esGrupo ? (
        <PanelVueltas ejercicios={ejercicios} {...resto} />
      ) : (
        <CuerpoEjercicio
          ejercicio={unico}
          ultimoRegistro={resto.ultimosRegistros[unico.ejercicioId]}
          delProfe={resto.delProfeDe(unico)}
          valores={resto.valores}
          detalle={resto.detalleEjercicio[unico.id] ?? { rpe: null, comentario: "" }}
          serieActual={serieQueSigue(unico, resto.valores)}
          accion={resto.accion}
          onMarcarSerie={(n, hecha) => resto.onMarcarSerie(unico, n, hecha)}
          onCambiarValor={resto.onCambiarValor}
          onCambiarDetalle={resto.onCambiarDetalle}
          onAmpliarMedia={resto.onAmpliarMedia}
        />
      )}
    </fieldset>
  );
}
