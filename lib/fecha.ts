const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/**
 * "Hoy" según el huso horario de Argentina (GMT-3), sin importar en qué huso
 * corre el servidor (Vercel corre en UTC). El Date que devuelve representa
 * el día calendario argentino como fecha local: el resto del código puede
 * seguir usando getFullYear/getMonth/getDate/setDate sobre él con total
 * normalidad, porque esas operaciones son consistentes entre sí sin
 * importar el huso real de la máquina.
 */
export function hoyArgentina(): Date {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const obtener = (tipo: "year" | "month" | "day") => Number(partes.find((p) => p.type === tipo)?.value);
  return new Date(obtener("year"), obtener("month") - 1, obtener("day"));
}

/** Formatea un Date "de calendario" (ver `hoyArgentina`) como "YYYY-MM-DD". */
export function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Igual que `fechaISO(hoyArgentina())` pero para un timestamp cualquiera (ej.
 * `sesiones.created_at`): convierte ese instante a su día calendario en
 * Argentina (GMT-3), no en el huso del servidor. Se usa para el heatmap y la
 * racha, que ahora se calculan sobre cuándo se completó realmente un día
 * (created_at) en vez de una fecha planificada.
 */
export function fechaISODesdeTimestamp(iso: string): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(iso));
  const obtener = (tipo: "year" | "month" | "day") => partes.find((p) => p.type === tipo)?.value;
  return `${obtener("year")}-${obtener("month")}-${obtener("day")}`;
}

/**
 * ISO de un instante real (no de un "Date de calendario"): las 00:00:00 del
 * día `fecha` en huso horario de Argentina (GMT-3, sin horario de verano, por
 * eso el offset fijo `-03:00`). A diferencia de `fecha.toISOString()` —que
 * interpretaría `fecha` como medianoche en el huso del servidor (UTC en
 * Vercel), corriendo el instante 3hs— esto da el límite de día correcto en
 * Argentina. Se usa para armar límites `gte`/`lt` sobre columnas
 * timestamptz (ej. `sesiones.created_at`).
 */
export function inicioDeDiaArgentinaISO(fecha: Date): string {
  return `${fechaISO(fecha)}T00:00:00-03:00`;
}

/** Fecha y hora actuales en Argentina, como partes "YYYY-MM-DD" y "HH:MM". */
export function ahoraArgentina(): { fecha: string; hora: string } {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    // h23 y no hour12:false: algunos runtimes devuelven "24" para la medianoche.
    hourCycle: "h23",
  }).formatToParts(new Date());
  const obtener = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "00";
  return {
    fecha: `${obtener("year")}-${obtener("month")}-${obtener("day")}`,
    hora: `${obtener("hour")}:${obtener("minute")}`,
  };
}

/**
 * Si un turno ("YYYY-MM-DD" + "HH:MM") todavía no pasó, en hora de Argentina.
 *
 * Mira la hora y no sólo el día a propósito: un turno de hoy más temprano ya
 * pasó, y tratarlo como vigente impedía sacar uno nuevo el mismo día. La
 * comparación es lexicográfica, que funciona porque ambos formatos son de
 * ancho fijo y van de la unidad más grande a la más chica.
 */
export function esTurnoFuturo(fecha: string, hora: string): boolean {
  const ahora = ahoraArgentina();
  return `${fecha}T${hora.slice(0, 5)}` > `${ahora.fecha}T${ahora.hora}`;
}

/**
 * Número de semana activa (1-indexed) de un ciclo que arrancó en
 * `periodoInicio` ("YYYY-MM-DD", el Día 1 de la Semana 1), calculado a partir
 * de `hoy` (un Date "de calendario", ver `hoyArgentina`). La Semana N ocupa
 * los 7 días corridos desde `periodoInicio + 7×(N−1)` — no necesariamente
 * lunes a domingo real, arranca el día de la semana que se haya elegido como
 * inicio.
 */
export function numeroSemanaActiva(periodoInicio: string, hoy: Date): number {
  const [anio, mes, dia] = periodoInicio.split("-").map(Number);
  const inicio = new Date(anio, mes - 1, dia);
  const dias = Math.floor((hoy.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24));
  return Math.floor(dias / 7) + 1;
}

/**
 * Último día de acceso para un ciclo de `cantidadSemanas` semanas que
 * arranca en `periodoInicio` ("YYYY-MM-DD") — el último de los 7 días de la
 * Semana `cantidadSemanas`, mismo ancho de semana que usa `numeroSemanaActiva`
 * (así el período de acceso siempre cierra justo al final de la última
 * semana planificada, ni un día antes ni uno de más).
 */
export function fechaFinDesdeSemanas(periodoInicio: string, cantidadSemanas: number): string {
  const [anio, mes, dia] = periodoInicio.split("-").map(Number);
  const fin = new Date(anio, mes - 1, dia);
  fin.setDate(fin.getDate() + cantidadSemanas * 7 - 1);
  return fechaISO(fin);
}

/**
 * "DD/MM" para mostrar. Toma la fecha como día calendario suelto (sin huso):
 * `new Date("2026-07-30")` la interpretaría como UTC y en Argentina mostraría
 * el día anterior, así que se parsea a mano.
 */
export function fechaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
}

/** El año en curso según el huso de Argentina. Lo usa el copyright del footer, para no tener que tocarlo cada 1 de enero. */
export function anioActual(): number {
  return hoyArgentina().getFullYear();
}

/**
 * "Julio de 2026" — el mes y el año en curso, con la inicial en mayúscula
 * (`toLocaleDateString` devuelve el mes en minúscula en es-AR). Lo usa el
 * encabezado de las páginas legales.
 */
export function mesYAnioActual(): string {
  const texto = hoyArgentina().toLocaleDateString("es-AR", { month: "long", year: "numeric" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
