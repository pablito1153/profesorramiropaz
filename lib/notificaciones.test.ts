import { describe, expect, it } from "vitest";
import {
  LIMITE_SIN_LEER,
  actualizarNotificacion,
  agregarNotificacion,
  avisoDolor,
  ordenarDolorPrimero,
  detalleNotificacion,
  hrefNotificacion,
  mapearFilaNotificacion,
  marcarLeidaEnEstado,
  marcarTodasEnEstado,
  recortarPreview,
  textoEntrenamientoCompletado,
  type EstadoCampana,
  type FilaNotificacion,
  type Notificacion,
} from "./notificaciones";

const DATOS = {
  sesionId: "11111111-1111-4111-8111-111111111111",
  diaId: "22222222-2222-4222-8222-222222222222",
  numeroSemana: 2,
  numeroDia: 3,
  nombreDia: "Tren inferior",
  duracionSegundos: 3120,
};

function fila(cambios: Partial<FilaNotificacion> = {}): FilaNotificacion {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    tipo: "entrenamiento_completado",
    alumno_id: "44444444-4444-4444-8444-444444444444",
    titulo: "Pablo Vozzi terminó su entrenamiento.",
    cuerpo: null,
    datos: DATOS,
    leida_at: null,
    created_at: "2026-10-05T12:00:00Z",
    ...cambios,
  };
}

function notificacion(id: string, leida = false): Notificacion {
  return { ...mapearFilaNotificacion(fila({ id }))!, leida };
}

describe("textoEntrenamientoCompletado", () => {
  it("sin comentarios: solo avisa que terminó", () => {
    expect(
      textoEntrenamientoCompletado({ nombreAlumno: "Pablo Vozzi", comentarioGeneral: null, comentariosEjercicios: [] }),
    ).toEqual({ titulo: "Pablo Vozzi terminó su entrenamiento.", cuerpo: null });
  });

  it("con comentario general: lo usa de preview", () => {
    expect(
      textoEntrenamientoCompletado({
        nombreAlumno: "Pablo Vozzi",
        comentarioGeneral: "Hoy me sentí muy bien",
        comentariosEjercicios: [{ nombre: "Sentadilla", comentario: "me molestó la rodilla" }],
      }),
    ).toEqual({
      titulo: "Pablo Vozzi terminó su entrenamiento y te dejó un comentario.",
      cuerpo: "Hoy me sentí muy bien",
    });
  });

  it("solo con comentarios de ejercicio: el primero, con el nombre del ejercicio adelante", () => {
    expect(
      textoEntrenamientoCompletado({
        nombreAlumno: "Pablo Vozzi",
        comentarioGeneral: null,
        comentariosEjercicios: [
          { nombre: "Sentadilla", comentario: "me molestó la rodilla" },
          { nombre: "Peso muerto", comentario: "pesado" },
        ],
      }),
    ).toEqual({
      titulo: "Pablo Vozzi terminó su entrenamiento y te dejó un comentario.",
      cuerpo: "Sentadilla: me molestó la rodilla",
    });
  });

  it("los comentarios en blanco no cuentan", () => {
    expect(
      textoEntrenamientoCompletado({
        nombreAlumno: "Pablo Vozzi",
        comentarioGeneral: "   ",
        comentariosEjercicios: [
          { nombre: "Sentadilla", comentario: "  " },
          { nombre: "Peso muerto", comentario: "último pesado" },
        ],
      }),
    ).toEqual({
      titulo: "Pablo Vozzi terminó su entrenamiento y te dejó un comentario.",
      cuerpo: "Peso muerto: último pesado",
    });
    expect(
      textoEntrenamientoCompletado({
        nombreAlumno: "Pablo Vozzi",
        comentarioGeneral: "\n",
        comentariosEjercicios: [{ nombre: "Sentadilla", comentario: " " }],
      }).cuerpo,
    ).toBeNull();
  });

  it("sin nombre cargado no queda un título cojo", () => {
    expect(
      textoEntrenamientoCompletado({ nombreAlumno: "  ", comentarioGeneral: null, comentariosEjercicios: [] }).titulo,
    ).toBe("Un alumno terminó su entrenamiento.");
  });
});

describe("recortarPreview", () => {
  it("deja igual un texto corto, en una sola línea", () => {
    expect(recortarPreview("Todo  bien\n\ncon la rutina")).toBe("Todo bien con la rutina");
  });

  it("corta un texto largo en el último espacio y agrega …", () => {
    const largo = "palabra ".repeat(40).trim();
    const preview = recortarPreview(largo);
    expect(Array.from(preview).length).toBeLessThanOrEqual(140);
    expect(preview.endsWith("palabra…")).toBe(true);
  });

  it("corta aunque no haya espacios, sin pasarse del largo", () => {
    const preview = recortarPreview("a".repeat(500));
    expect(Array.from(preview)).toHaveLength(140);
    expect(preview.endsWith("…")).toBe(true);
  });

  it("no parte un emoji al medio", () => {
    const preview = recortarPreview("💪".repeat(200));
    expect(preview).toBe(`${"💪".repeat(139)}…`);
  });
});

describe("mapearFilaNotificacion", () => {
  it("pasa la fila a camelCase y calcula si está leída", () => {
    expect(mapearFilaNotificacion(fila({ leida_at: "2026-10-05T13:00:00Z", cuerpo: "Bien" }))).toEqual({
      id: "33333333-3333-4333-8333-333333333333",
      tipo: "entrenamiento_completado",
      alumnoId: "44444444-4444-4444-8444-444444444444",
      titulo: "Pablo Vozzi terminó su entrenamiento.",
      cuerpo: "Bien",
      datos: { ...DATOS, fichas: [], hayDolor: false },
      leida: true,
      creadaEn: "2026-10-05T12:00:00Z",
    });
  });

  it("descarta un tipo que este código todavía no conoce", () => {
    expect(mapearFilaNotificacion(fila({ tipo: "pago_recibido" }))).toBeNull();
  });

  it("descarta datos que no sirven para navegar", () => {
    expect(mapearFilaNotificacion(fila({ datos: {} }))).toBeNull();
    expect(mapearFilaNotificacion(fila({ datos: { ...DATOS, diaId: 5 } }))).toBeNull();
    expect(mapearFilaNotificacion(fila({ datos: null }))).toBeNull();
  });

  it("tolera que falten los datos opcionales", () => {
    const minimos = { sesionId: DATOS.sesionId, diaId: DATOS.diaId, numeroSemana: 2, numeroDia: 3 };
    expect(mapearFilaNotificacion(fila({ datos: minimos }))?.datos).toEqual({
      ...minimos,
      nombreDia: null,
      duracionSegundos: null,
      fichas: [],
      hayDolor: false,
    });
  });
});

describe("entrenamiento_completado: link y detalle", () => {
  it("lleva al día del alumno", () => {
    expect(hrefNotificacion(notificacion("a"))).toBe(
      "/admin/entrenamientos/alumnos/44444444-4444-4444-8444-444444444444?dia=22222222-2222-4222-8222-222222222222",
    );
  });

  it("arma la línea de contexto como el título de ControlDia, con la duración en minutos", () => {
    expect(detalleNotificacion(notificacion("a"))).toBe("Semana 2 · Día 3 · Tren inferior · duró 52 min");
  });

  it("omite lo que no hay", () => {
    const sinExtras = mapearFilaNotificacion(fila({ datos: { ...DATOS, nombreDia: null, duracionSegundos: null } }))!;
    expect(detalleNotificacion(sinExtras)).toBe("Semana 2 · Día 3");
  });
});

describe("no leídas (el botón y su modal)", () => {
  const base: EstadoCampana = { notificaciones: [notificacion("b"), notificacion("a")], noLeidas: 2 };

  it("una nueva va arriba y suma al badge", () => {
    const estado = agregarNotificacion(base, notificacion("c"));
    expect(estado.notificaciones.map((n) => n.id)).toEqual(["c", "b", "a"]);
    expect(estado.noLeidas).toBe(3);
  });

  it("no duplica una que ya estaba (evento repetido de Realtime)", () => {
    expect(agregarNotificacion(base, notificacion("b"))).toBe(base);
  });

  it("una que ya llega leída no cambia nada", () => {
    expect(agregarNotificacion(base, notificacion("c", true))).toBe(base);
  });

  it("no pasa del límite de la lista", () => {
    const llena: EstadoCampana = {
      notificaciones: Array.from({ length: LIMITE_SIN_LEER }, (_, i) => notificacion(`n${i}`)),
      noLeidas: LIMITE_SIN_LEER,
    };
    const estado = agregarNotificacion(llena, notificacion("nueva"));
    expect(estado.notificaciones).toHaveLength(LIMITE_SIN_LEER);
    expect(estado.notificaciones[0].id).toBe("nueva");
    // El badge cuenta todas las no leídas, también las que ya no entran en la lista.
    expect(estado.noLeidas).toBe(LIMITE_SIN_LEER + 1);
  });

  it("marcar una como leída la saca de la lista y resta del badge una sola vez", () => {
    const estado = marcarLeidaEnEstado(base, "b");
    expect(estado.notificaciones.map((n) => n.id)).toEqual(["a"]);
    expect(estado.noLeidas).toBe(1);
    expect(marcarLeidaEnEstado(estado, "b")).toBe(estado);
  });

  it("marcar todas vacía la lista y deja el badge en cero", () => {
    expect(marcarTodasEnEstado()).toEqual({ notificaciones: [], noLeidas: 0 });
  });
});

describe("mensaje_alumno", () => {
  const fila_ = fila({
    id: "msg",
    tipo: "mensaje_alumno",
    titulo: "Pablo te escribió sobre Semana 2 · Día 1.",
    cuerpo: "¿Va con barra?",
    datos: { conversacionId: "c1", diaId: DATOS.diaId, numeroSemana: 2, numeroDia: 1, nombreDia: null },
  });

  it("se lee, lleva a la conversación del alumno y muestra semana y día", () => {
    const n = mapearFilaNotificacion(fila_)!;
    expect(n.tipo).toBe("mensaje_alumno");
    expect(hrefNotificacion(n)).toBe("/admin/conversaciones?alumno=44444444-4444-4444-8444-444444444444");
    expect(detalleNotificacion(n)).toBe("Semana 2 · Día 1");
  });

  it("un mensaje directo (sin día) se lee y no muestra detalle", () => {
    const n = mapearFilaNotificacion({
      ...fila_,
      datos: { conversacionId: "c1", diaId: null, numeroSemana: null, numeroDia: null, nombreDia: null },
    })!;
    expect(n).not.toBeNull();
    expect(detalleNotificacion(n)).toBeNull();
    expect(hrefNotificacion(n)).toBe("/admin/conversaciones?alumno=44444444-4444-4444-8444-444444444444");
  });

  it("sin la conversación no se puede mostrar", () => {
    expect(mapearFilaNotificacion({ ...fila_, datos: { diaId: DATOS.diaId, numeroSemana: 2, numeroDia: 1 } })).toBeNull();
  });
});

describe("actualizarNotificacion (UPDATE por Realtime)", () => {
  const base: EstadoCampana = { notificaciones: [notificacion("b"), notificacion("a")], noLeidas: 2 };

  it("la pendiente actualizada sube arriba sin sumar al badge", () => {
    const estado = actualizarNotificacion(base, { ...notificacion("a"), titulo: "nuevo" });
    expect(estado.notificaciones.map((n) => n.id)).toEqual(["a", "b"]);
    expect(estado.notificaciones[0].titulo).toBe("nuevo");
    expect(estado.noLeidas).toBe(2);
  });

  it("leída en otro lado: sale y resta", () => {
    expect(actualizarNotificacion(base, notificacion("a", true))).toEqual({ notificaciones: [base.notificaciones[0]], noLeidas: 1 });
  });

  it("una que no estaba cuenta como nueva", () => {
    expect(actualizarNotificacion(base, notificacion("c")).noLeidas).toBe(3);
  });
});

describe("fichas en entrenamiento_completado", () => {
  const conDolor = (id: string, leida = false): Notificacion => ({
    ...mapearFilaNotificacion(
      fila({
        id,
        datos: { ...DATOS, fichas: [{ nombre: "Sentadilla búlgara", ficha: "dolor" }], hayDolor: true },
      }),
    )!,
    leida,
  });

  it("una notificación vieja, sin fichas, sigue funcionando", () => {
    const n = notificacion("a");
    expect(n.tipo === "entrenamiento_completado" && n.datos.fichas).toEqual([]);
    expect(n.tipo === "entrenamiento_completado" && n.datos.hayDolor).toBe(false);
    expect(avisoDolor(n)).toBeNull();
  });

  it("el aviso de molestia es sobrio y nombra el ejercicio", () => {
    expect(avisoDolor(conDolor("b"))).toBe("Reportó una molestia en: Sentadilla búlgara");
  });

  it("las sin leer con molestia salen primero; las leídas no", () => {
    const orden = ordenarDolorPrimero([notificacion("x"), conDolor("d1"), conDolor("d2", true), notificacion("y")]);
    expect(orden.map((n) => n.id)).toEqual(["d1", "x", "d2", "y"]);
  });
});
