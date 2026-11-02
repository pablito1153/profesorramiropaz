import { describe, expect, it } from "vitest";
import { armarDiasEntrada, type FilaBloque, type FilaDia, type FilaRutinaEjercicio } from "./mapeo";

const url = (ruta: string) => `https://storage.test/ejercicio-media/${ruta}`;
const dia: FilaDia = { id: "d1", numero_semana: 2, numero_dia: 1, nombre: null, mensaje_previo: "Hola" };

function fila(media: { tipo: "imagen" | "youtube"; valor: string }[] | null, extra: Partial<FilaRutinaEjercicio> = {}): FilaRutinaEjercicio {
  return {
    series: 3,
    repeticiones: "10",
    orden: 1,
    observaciones: null,
    por_lado: false,
    tipo_medida: "repeticiones",
    unidad_tiempo: "segundos",
    sin_peso: false,
    al_fallo: false,
    agrupado_con_anterior: false,
    descanso_segundos: null,
    ejercicios: { nombre: "Sentadilla", ejercicio_media: media },
    ...extra,
  };
}
const bloque = (filas: FilaRutinaEjercicio[], extra: Partial<FilaBloque> = {}): FilaBloque => ({
  dia_id: "d1",
  nombre: "Fuerza",
  orden: 1,
  modalidad: "normal",
  duracion_segundos: null,
  vueltas: null,
  rutina_ejercicios: filas,
  ...extra,
});

describe("armarDiasEntrada", () => {
  it("la foto es sólo una imagen real; el video de YouTube nunca se vuelve foto", () => {
    const [d] = armarDiasEntrada([dia], [bloque([fila([{ tipo: "youtube", valor: "JZsmBBg_ETQ" }])])], url);
    expect(d.bloques[0].ejercicios[0]).toMatchObject({ fotoUrl: null, videoValor: "JZsmBBg_ETQ" });
  });
  it("con imagen y video guarda las dos cosas por separado", () => {
    const [d] = armarDiasEntrada([dia], [bloque([fila([{ tipo: "youtube", valor: "abc" }, { tipo: "imagen", valor: "x/y.webp" }])])], url);
    expect(d.bloques[0].ejercicios[0]).toMatchObject({ fotoUrl: "https://storage.test/ejercicio-media/x/y.webp", videoValor: "abc" });
  });
  it("sin media (o con media null) no hay ni foto ni video", () => {
    const [d] = armarDiasEntrada([dia], [bloque([fila(null), fila([], { orden: 2 })])], url);
    expect(d.bloques[0].ejercicios.every((e) => e.fotoUrl === null && e.videoValor === null)).toBe(true);
  });
  it("ordena bloques y ejercicios, y agrupa por día; un día sin bloques queda vacío", () => {
    const otro: FilaDia = { ...dia, id: "d2", numero_dia: 2 };
    const r = armarDiasEntrada(
      [dia, otro],
      [
        bloque(
          [
            fila(null, { orden: 2, ejercicios: { nombre: "Segundo", ejercicio_media: null } }),
            fila(null, { orden: 1, ejercicios: { nombre: "Primero", ejercicio_media: null } }),
          ],
          { nombre: "B", orden: 2 },
        ),
        bloque([fila(null)], { nombre: "A", orden: 1 }),
      ],
      url,
    );
    expect(r[0].bloques.map((b) => b.nombre)).toEqual(["A", "B"]);
    expect(r[0].bloques[1].ejercicios.map((e) => e.nombre)).toEqual(["Primero", "Segundo"]);
    expect(r[1].bloques).toEqual([]);
  });
  it("acepta el ejercicio del catálogo como arreglo y una modalidad desconocida cae a normal", () => {
    const [d] = armarDiasEntrada(
      [dia],
      [bloque([fila(null, { ejercicios: [{ nombre: "En arreglo", ejercicio_media: null }] })], { modalidad: "tabata" })],
      url,
    );
    expect(d.bloques[0]).toMatchObject({ modalidad: "normal" });
    expect(d.bloques[0].ejercicios[0].nombre).toBe("En arreglo");
  });
  it("conserva AMRAP y EMOM con sus parámetros", () => {
    const [d] = armarDiasEntrada(
      [dia],
      [bloque([fila(null)], { modalidad: "amrap", duracion_segundos: 600 }), bloque([fila(null)], { modalidad: "emom", vueltas: 5, orden: 2 })],
      url,
    );
    expect(d.bloques.map((b) => [b.modalidad, b.duracionSegundos, b.vueltas])).toEqual([
      ["amrap", 600, null],
      ["emom", null, 5],
    ]);
  });
});
