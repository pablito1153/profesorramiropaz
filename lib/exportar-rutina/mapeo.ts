import { esModalidad } from "../bloques-cronometrados";
import type { TipoMedida, UnidadTiempo } from "../repeticiones";
import type { BloqueEntrada, DiaEntrada, EjercicioEntrada } from "./modelo";

/**
 * De las filas de Supabase al plan que consume el documento. Puro: la lectura
 * (que sí toca la base) vive en `datos.ts`. No usa `rutinas.ts` ni
 * `rutina-admin.ts` porque ninguno trae la media de los ejercicios.
 */

export type FilaMedia = { tipo: "imagen" | "youtube"; valor: string };
export type FilaEjercicioCatalogo = { nombre: string; ejercicio_media: FilaMedia[] | null };
export type FilaRutinaEjercicio = {
  series: number;
  repeticiones: string;
  orden: number;
  observaciones: string | null;
  por_lado: boolean;
  tipo_medida: TipoMedida;
  unidad_tiempo: UnidadTiempo;
  sin_peso: boolean;
  al_fallo: boolean;
  agrupado_con_anterior: boolean;
  seguido_con_anterior?: boolean | null;
  descanso_segundos: number | null;
  /** Ausente en filas leídas antes de que existiera la columna. */
  bajadas?: string | null;
  ejercicios: FilaEjercicioCatalogo | FilaEjercicioCatalogo[] | null;
};
export type FilaBloque = {
  dia_id: string;
  nombre: string;
  orden: number;
  modalidad: string | null;
  duracion_segundos: number | null;
  vueltas: number | null;
  rutina_ejercicios: FilaRutinaEjercicio[] | null;
};
export type FilaDia = {
  id: string;
  numero_semana: number;
  numero_dia: number;
  nombre: string | null;
  mensaje_previo: string | null;
};

/** Convierte la ruta guardada en el bucket en una URL pública. Se inyecta para poder probar sin Supabase. */
export type UrlPublica = (rutaEnBucket: string) => string;

function ejercicioDe(fila: FilaRutinaEjercicio, urlPublica: UrlPublica): EjercicioEntrada {
  const cat = Array.isArray(fila.ejercicios) ? fila.ejercicios[0] : fila.ejercicios;
  const media = cat?.ejercicio_media ?? [];
  // Sólo una imagen REAL del ejercicio es foto. Las miniaturas de YouTube no se usan nunca.
  const imagen = media.find((m) => m.tipo === "imagen" && m.valor);
  const video = media.find((m) => m.tipo === "youtube" && m.valor);
  return {
    nombre: cat?.nombre ?? "Ejercicio",
    series: fila.series,
    repeticiones: fila.repeticiones,
    observaciones: fila.observaciones,
    porLado: fila.por_lado,
    tipoMedida: fila.tipo_medida,
    unidadTiempo: fila.unidad_tiempo,
    sinPeso: fila.sin_peso,
    alFallo: fila.al_fallo,
    agrupadoConAnterior: fila.agrupado_con_anterior,
    seguidoConAnterior: fila.seguido_con_anterior ?? false,
    descansoSegundos: fila.descanso_segundos ?? null,
    bajadas: fila.bajadas ?? null,
    fotoUrl: imagen ? urlPublica(imagen.valor) : null,
    videoValor: video?.valor ?? null,
  };
}

export function armarDiasEntrada(dias: FilaDia[], bloques: FilaBloque[], urlPublica: UrlPublica): DiaEntrada[] {
  const porDia = new Map<string, BloqueEntrada[]>();
  const ordenados = [...bloques].sort((a, b) => a.orden - b.orden);
  for (const b of ordenados) {
    const ejercicios = [...(b.rutina_ejercicios ?? [])].sort((a, c) => a.orden - c.orden).map((f) => ejercicioDe(f, urlPublica));
    const lista = porDia.get(b.dia_id) ?? [];
    lista.push({
      nombre: b.nombre,
      modalidad: esModalidad(b.modalidad) ? b.modalidad : "normal",
      duracionSegundos: b.duracion_segundos,
      vueltas: b.vueltas,
      ejercicios,
    });
    porDia.set(b.dia_id, lista);
  }
  return dias.map((d) => ({
    id: d.id,
    numeroSemana: d.numero_semana,
    numeroDia: d.numero_dia,
    nombre: d.nombre,
    mensajePrevio: d.mensaje_previo,
    bloques: porDia.get(d.id) ?? [],
  }));
}
