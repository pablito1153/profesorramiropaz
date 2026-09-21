"use client";

import { useState } from "react";
import type { CalendarioActividadData, DiaCalendario, EstadoDiaCalendario } from "@/lib/rutinas";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";

const MESES_LARGOS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

function fechaLegible(fecha: string): string {
  const d = parsearFecha(fecha);
  const texto = d.toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// El fill de "descanso" lleva un anillo claro además del color: el glow
// celeste de fondo (ver estiloGradienteTarjeta) aclara distintas zonas de la
// tarjeta de forma pareja, y un cuadradito bg-surface-high sin borde se
// perdía contra esas zonas más claras — el anillo lo mantiene legible sea
// cual sea el brillo detrás.
const CLASE_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "bg-emerald-500",
  descanso: "bg-surface-high ring-1 ring-inset ring-ink/15",
};

const ETIQUETA_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "Entrenaste",
  descanso: "Descanso",
};

/** Semanas (domingo a sábado) de un mes calendario, con huecos en blanco antes del día 1 y después del último día para que las filas de día de la semana queden alineadas entre meses. */
function semanasDelMes(dias: DiaCalendario[], anio: number, mes: number) {
  const primerDia = new Date(anio, mes, 1).getDay();
  const celdas: (DiaCalendario | null)[] = Array(primerDia).fill(null);
  celdas.push(...dias);

  const semanas: (DiaCalendario | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) semanas.push(celdas.slice(i, i + 7));

  return semanas;
}

/**
 * Heatmap tipo "gráfico de contribuciones" de un mes calendario a la vez
 * (semanas como columnas, días de la semana apilados dentro de cada
 * columna). El alumno arranca viendo el mes actual y puede volver hasta 2
 * meses atrás con el selector de arriba — los 3 meses ya vienen cargados en
 * `dias` desde el server, así que cambiar de mes es instantáneo, sin pedir
 * datos de nuevo. Hoy se marca con un anillo aparte, no con un color de
 * estado, porque el día puede terminar siendo "completado" más tarde.
 * Verde y rojo son los únicos lugares de la app con esos colores (el resto
 * usa el rojo de marca como acento "positivo") porque acá la convención
 * universal pesa más que la marca.
 */
export function CalendarioActividad({ hoyISO, dias }: CalendarioActividadData) {
  const porMes = new Map<string, DiaCalendario[]>();
  for (const dia of dias) {
    const fecha = parsearFecha(dia.fecha);
    const clave = `${fecha.getFullYear()}-${fecha.getMonth()}`;
    (porMes.get(clave) ?? porMes.set(clave, []).get(clave)!).push(dia);
  }

  const claves = [...porMes.keys()];
  const [indiceMes, setIndiceMes] = useState(claves.length - 1);

  if (claves.length === 0) return null;

  const indiceSeguro = Math.min(indiceMes, claves.length - 1);
  const claveSeleccionada = claves[indiceSeguro];
  const [anio, mes] = claveSeleccionada.split("-").map(Number);
  const semanas = semanasDelMes(porMes.get(claveSeleccionada)!, anio, mes);

  return (
    <section
      className="flex flex-col gap-4 rounded-lg bg-surface p-5"
      style={estiloGradienteTarjeta(0, 1, RGB_CELESTE)}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-ink">Actividad</h2>
        <div className="flex gap-1.5" role="group" aria-label="Elegir mes">
          {claves.map((clave, i) => {
            const nombreMes = MESES_LARGOS[Number(clave.split("-")[1])];
            return (
              <button
                key={clave}
                type="button"
                onClick={() => setIndiceMes(i)}
                aria-pressed={i === indiceSeguro}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  i === indiceSeguro ? "bg-celeste text-ink" : "bg-surface-high text-muted hover:text-ink"
                }`}
              >
                {nombreMes.slice(0, 3)}
              </button>
            );
          })}
        </div>
      </div>

      {/*
        Cada semana es una columna y los días de esa semana se apilan
        verticalmente adentro, estilo "gráfico de contribuciones".
        Cuadraditos de tamaño fijo (no aspect-square + w-full, que los
        infla al tamaño de la tarjeta cuando hay pocas columnas — un mes
        tiene ~5, muchas menos que los 3 meses juntos de antes) y
        justify-between en la fila para que las columnas repartan el
        espacio de la tarjeta entre sí en vez de amontonarse a la
        izquierda dejando un hueco vacío al lado.
      */}
      <div className="flex justify-between">
        {semanas.map((semana, i) => (
          <div key={i} className="flex flex-col gap-1">
            {semana.map((dia, j) =>
              dia ? (
                <span
                  key={dia.fecha}
                  title={`${fechaLegible(dia.fecha)} — ${dia.fecha === hoyISO ? "Hoy" : ETIQUETA_POR_ESTADO[dia.estado]}`}
                  className={`h-9 w-9 rounded-sm ${CLASE_POR_ESTADO[dia.estado]} ${
                    dia.fecha === hoyISO ? "ring-1 ring-inset ring-ink" : ""
                  }`}
                />
              ) : (
                <span key={j} className="h-9 w-9" />
              ),
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-500" />
          Entrenaste
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-surface-high ring-1 ring-inset ring-ink/15" />
          Descanso
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-surface-high ring-1 ring-inset ring-ink" />
          Hoy
        </span>
      </div>
    </section>
  );
}
