import { describe, expect, it } from "vitest";
import {
  agregarMensaje,
  mapearConversacion,
  coincideConAncla,
  mapearMensaje,
  mensajeDeError,
  ultimoDelProfeAnclado,
  mensajeTieneContenido,
  pesoSugeridoVigente,
  tieneSinLeer,
  type FilaConversacion,
  type FilaMensaje,
  type MensajeConversacion,
} from "./conversaciones";

function filaMensaje(cambios: Partial<FilaMensaje> = {}): FilaMensaje {
  return {
    id: "m1",
    conversacion_id: "c1",
    alumno_id: "a1",
    dia_id: "d1",
    autor: "alumno",
    autor_admin_id: null,
    texto: "¿Va con barra?",
    created_at: "2026-10-05T12:00:00Z",
    rutina_ejercicio_id: null,
    rutina_bloque_id: null,
    ejercicio_id_ancla: null,
    peso_sugerido: null,
    video_path: null,
    ...cambios,
  };
}

function filaConversacion(cambios: Partial<FilaConversacion> = {}): FilaConversacion {
  return {
    id: "c1",
    alumno_id: "a1",
    dia_id: "d1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: null,
    ...cambios,
  };
}

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return {
    id: "m",
    diaId: "d1",
    autor: "profe",
    texto: "ok",
    creadoEn: "2026-10-05T12:00:00Z",
    rutinaEjercicioId: null,
    rutinaBloqueId: null,
    ejercicioIdAncla: null,
    pesoSugerido: null,
    videoPath: null,
    ...cambios,
  };
}

describe("mapearMensaje", () => {
  it("pasa la fila a camelCase", () => {
    expect(mapearMensaje(filaMensaje())).toEqual({
      id: "m1",
      diaId: "d1",
      autor: "alumno",
      texto: "¿Va con barra?",
      creadoEn: "2026-10-05T12:00:00Z",
      rutinaEjercicioId: null,
      rutinaBloqueId: null,
      ejercicioIdAncla: null,
      pesoSugerido: null,
      videoPath: null,
    });
  });

  it("trae el ancla, el peso sugerido (numeric llega como texto) y el video", () => {
    const m = mapearMensaje(
      filaMensaje({ rutina_ejercicio_id: "e1", peso_sugerido: "42.50" as unknown as number, video_path: "a1/v.mp4" }),
    );
    expect(m).toMatchObject({ rutinaEjercicioId: "e1", pesoSugerido: 42.5, videoPath: "a1/v.mp4" });
  });

  it("descarta un autor desconocido", () => {
    expect(mapearMensaje(filaMensaje({ autor: "otro" }))).toBeNull();
  });
});

describe("tieneSinLeer", () => {
  it("el alumno tiene algo sin leer si el profe escribió después de su última lectura", () => {
    const c = mapearConversacion(
      filaConversacion({ ultimo_del_profe_at: "2026-10-05T13:00:00Z", leida_alumno_at: "2026-10-05T12:00:00Z" }),
    );
    expect(tieneSinLeer(c, "alumno")).toBe(true);
    expect(tieneSinLeer(c, "profe")).toBe(false);
  });

  it("sin lectura previa, cualquier mensaje del otro lado cuenta", () => {
    const c = mapearConversacion(filaConversacion({ ultimo_del_alumno_at: "2026-10-05T12:00:00Z" }));
    expect(tieneSinLeer(c, "profe")).toBe(true);
  });

  it("leído después del último mensaje: nada pendiente", () => {
    const c = mapearConversacion(
      filaConversacion({ ultimo_del_profe_at: "2026-10-05T12:00:00Z", leida_alumno_at: "2026-10-05T12:00:00Z" }),
    );
    expect(tieneSinLeer(c, "alumno")).toBe(false);
  });
});

describe("agregarMensaje", () => {
  const a = mensaje({ id: "a", autor: "alumno", texto: "1", creadoEn: "2026-10-05T12:00:00Z" });
  const b = mensaje({ id: "b", autor: "profe", texto: "2", creadoEn: "2026-10-05T12:01:00Z" });

  it("agrega en orden de llegada aunque lleguen desordenados", () => {
    expect(agregarMensaje([b], a).map((m) => m.id)).toEqual(["a", "b"]);
  });

  it("no duplica (el propio envío y el evento de Realtime)", () => {
    const lista = [a];
    expect(agregarMensaje(lista, a)).toBe(lista);
  });
});

describe("mensajeDeError", () => {
  it("traduce los errores de la base a algo que se entiende", () => {
    expect(mensajeDeError("ritmo_limitado")).toMatch(/unos segundos/);
    expect(mensajeDeError("fuera_de_periodo")).toMatch(/período/);
    expect(mensajeDeError("no_es_responsable")).toMatch(/responsable/);
    expect(mensajeDeError("algo raro")).toMatch(/No se pudo mandar/);
  });
});

describe("mensajeTieneContenido", () => {
  it("el texto solo alcanza", () => {
    expect(mensajeTieneContenido({ texto: "hola" })).toBe(true);
  });

  it("texto vacío es válido solo con ficha, peso o video", () => {
    expect(mensajeTieneContenido({ texto: "  " })).toBe(false);
    expect(mensajeTieneContenido({ texto: "", pesoSugerido: 40 })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", videoPath: "a/v.mp4" })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", ficha: "dolor" })).toBe(true);
  });

  it("un peso en null no cuenta", () => {
    expect(mensajeTieneContenido({ texto: "", pesoSugerido: null, videoPath: null })).toBe(false);
  });
});

describe("pesoSugeridoVigente", () => {
  // El ancla de vigencia es el ejercicio del catálogo ("c1"), no el del día: sirve para cualquier día o semana.
  const sug = (id: string, peso: number, creadoEn: string, extra: Partial<MensajeConversacion> = {}) =>
    mensaje({ id, autor: "profe", pesoSugerido: peso, rutinaEjercicioId: "e1", ejercicioIdAncla: "c1", creadoEn, ...extra });

  it("devuelve el peso del último mensaje del profe con peso para ese ejercicio del catálogo", () => {
    const lista = [sug("1", 40, "2026-10-05T10:00:00Z"), sug("2", 42.5, "2026-10-05T11:00:00Z")];
    expect(pesoSugeridoVigente(lista, "c1", [])).toBe(42.5);
  });

  it("vale aunque el ejercicio de rutina de ese día ya no exista (ancla nula) o sea de otro día", () => {
    const lista = [sug("1", 40, "2026-10-05T10:00:00Z", { rutinaEjercicioId: null, diaId: "otro-dia" })];
    expect(pesoSugeridoVigente(lista, "c1", [])).toBe(40);
  });

  it("ignora otros ejercicios, mensajes del alumno y mensajes sin peso", () => {
    const lista = [
      sug("1", 40, "2026-10-05T10:00:00Z", { ejercicioIdAncla: "c2" }),
      sug("2", 50, "2026-10-05T10:30:00Z", { autor: "alumno" }),
      mensaje({ id: "3", ejercicioIdAncla: "c1", creadoEn: "2026-10-05T11:00:00Z" }),
    ];
    expect(pesoSugeridoVigente(lista, "c1", [])).toBeNull();
  });

  it("deja de valer si una sesión posterior ya registró el ejercicio", () => {
    const lista = [sug("1", 40, "2026-10-05T10:00:00Z")];
    expect(pesoSugeridoVigente(lista, "c1", ["2026-10-05T12:00:00Z"])).toBeNull();
  });

  it("una sesión anterior al mensaje no lo anula", () => {
    const lista = [sug("1", 40, "2026-10-05T10:00:00Z")];
    expect(pesoSugeridoVigente(lista, "c1", ["2026-10-04T12:00:00Z"])).toBe(40);
  });

  it("un mensaje más nuevo revive la sugerencia tras una sesión", () => {
    const lista = [sug("1", 40, "2026-10-05T10:00:00Z"), sug("2", 45, "2026-10-06T10:00:00Z")];
    expect(pesoSugeridoVigente(lista, "c1", ["2026-10-05T12:00:00Z"])).toBe(45);
  });

  it("sin ejercicio o sin mensajes, null", () => {
    expect(pesoSugeridoVigente([], "c1", [])).toBeNull();
    expect(pesoSugeridoVigente([sug("1", 40, "2026-10-05T10:00:00Z")], "", [])).toBeNull();
  });
});

describe("anclas", () => {
  const a = mensaje({ id: "a", rutinaEjercicioId: "e1", creadoEn: "2026-10-05T10:00:00Z", texto: "viejo" });
  const b = mensaje({ id: "b", rutinaEjercicioId: "e1", creadoEn: "2026-10-05T11:00:00Z", texto: "nuevo" });
  const c = mensaje({ id: "c", rutinaBloqueId: "b1", creadoEn: "2026-10-05T12:00:00Z" });
  const delAlumno = mensaje({ id: "d", autor: "alumno", rutinaEjercicioId: "e1", creadoEn: "2026-10-05T13:00:00Z" });

  it("coincideConAncla compara ejercicio o bloque, y sin ancla nunca", () => {
    expect(coincideConAncla(a, { rutinaEjercicioId: "e1" })).toBe(true);
    expect(coincideConAncla(a, { rutinaEjercicioId: "e2" })).toBe(false);
    expect(coincideConAncla(c, { rutinaBloqueId: "b1" })).toBe(true);
    expect(coincideConAncla(c, {})).toBe(false);
  });

  it("ultimoDelProfeAnclado toma el más reciente del profe y no el del alumno", () => {
    expect(ultimoDelProfeAnclado([a, b, delAlumno], { rutinaEjercicioId: "e1" })?.id).toBe("b");
    expect(ultimoDelProfeAnclado([delAlumno], { rutinaEjercicioId: "e1" })).toBeNull();
    expect(ultimoDelProfeAnclado([c], { rutinaBloqueId: "b1" })?.id).toBe("c");
  });
});
