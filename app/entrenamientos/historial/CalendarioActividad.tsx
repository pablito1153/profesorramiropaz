import type { CalendarioActividadData, DiaCalendario, EstadoDiaCalendario } from "@/lib/rutinas";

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

const CLASE_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "bg-emerald-500",
  incompleto: "bg-danger",
  descanso: "bg-surface-high",
};

const ETIQUETA_POR_ESTADO: Record<EstadoDiaCalendario, string> = {
  completado: "Entrenaste",
  incompleto: "No completado",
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
 * Heatmap tipo "gráfico de contribuciones" de los últimos 3 meses
 * calendario completos (contando el actual, hasta su último día aunque
 * todavía no haya llegado), agrupado por mes real puertas adentro (para
 * que las semanas de cada mes queden alineadas entre sí), pero mostrado
 * como un período único arriba ("Mayo - Junio - Julio") en vez de una
 * etiqueta por columna. Hoy se marca con un anillo aparte, no con un color de
 * estado, porque el día puede terminar siendo "completado" más tarde.
 * Verde y rojo son los únicos lugares de la app con esos colores (el
 * resto usa el rojo de marca como acento "positivo") porque acá la
 * convención universal pesa más que la marca.
 */
export function CalendarioActividad({ hoyISO, dias }: CalendarioActividadData) {
  if (dias.length === 0) return null;

  const porMes = new Map<string, DiaCalendario[]>();
  for (const dia of dias) {
    const fecha = parsearFecha(dia.fecha);
    const clave = `${fecha.getFullYear()}-${fecha.getMonth()}`;
    (porMes.get(clave) ?? porMes.set(clave, []).get(clave)!).push(dia);
  }

  const claves = [...porMes.keys()];
  const bloques = claves.map((clave) => {
    const [anio, mes] = clave.split("-").map(Number);
    return semanasDelMes(porMes.get(clave)!, anio, mes);
  });

  const periodo = claves
    .map((clave) => MESES_LARGOS[Number(clave.split("-")[1])])
    .join(" - ");

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <div>
        <h2 className="text-lg font-bold text-ink">Actividad de los últimos 3 meses</h2>
        <p className="text-xs font-bold uppercase tracking-wide text-blue-light">{periodo}</p>
      </div>

      {/*
        Cada bloque de mes crece proporcional a su cantidad de semanas
        (flexGrow = semanas.length), y cada semana adentro es flex-1: así
        todas las columnas de semana del calendario terminan con el mismo
        ancho entre sí (sea cual sea su mes), y el conjunto ocupa el 100%
        del ancho disponible en vez de quedar con tamaño fijo pegado a la
        izquierda en pantallas anchas. Los cuadraditos usan aspect-square
        para mantenerse cuadrados sea cual sea el ancho que les toque.
      */}
      <div className="flex w-full gap-4">
        {bloques.map((semanas, indiceMes) => (
          <div
            key={claves[indiceMes]}
            className="flex flex-1 flex-col gap-1"
            style={{ flexGrow: semanas.length }}
          >
            <div className="flex gap-1">
              {semanas.map((semana, i) => (
                <div key={i} className="flex flex-1 flex-col gap-1">
                  {semana.map((dia, j) =>
                    dia ? (
                      <span
                        key={dia.fecha}
                        title={`${fechaLegible(dia.fecha)} — ${dia.fecha === hoyISO ? "Hoy" : ETIQUETA_POR_ESTADO[dia.estado]}`}
                        className={`aspect-square w-full rounded-sm ${CLASE_POR_ESTADO[dia.estado]} ${
                          dia.fecha === hoyISO ? "ring-1 ring-inset ring-ink" : ""
                        }`}
                      />
                    ) : (
                      <span key={j} className="aspect-square w-full" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-emerald-500" />
          Entrenaste
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-danger" />
          No completado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-surface-high" />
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
