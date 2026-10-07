import { describe, expect, it } from "vitest";
import {
  CONFIG_NORMAL,
  CUENTA_REGRESIVA_MS,
  duracionTotalSegundos,
  ejerciciosEjecutados,
  esCronometrada,
  esModalidad,
  estadoAmrap,
  estadoEmom,
  etiquetaBloque,
  filaResultado,
  firmaBloque,
  formatearReloj,
  formatearResultadoAmrap,
  formatearResultadoEmom,
  iniciarReloj,
  leerResultadosBloques,
  mapearSesionBloque,
  minutosDelCiclo,
  normalizarConfig,
  pausarReloj,
  prescripcion,
  reanudarReloj,
  resumenResultado,
  transcurridoMs,
  validarModalidad,
  validarResultado,
  type BloqueDelPlan,
  type ResultadoBloque,
} from "./bloques-cronometrados";

function ej(ejercicioId: string, repeticiones: string, extra: Partial<Parameters<typeof firmaBloque>[1][number]> = {}) {
  return {
    ejercicioId,
    nombre: ejercicioId,
    repeticiones,
    tipoMedida: "repeticiones" as const,
    unidadTiempo: "segundos" as const,
    porLado: false,
    agrupadoConAnterior: false,
    ...extra,
  };
}

const resultadoVacio: ResultadoBloque = { rondas: null, repsExtra: null, minutosCompletados: null, rpe: null, comentario: null };

describe("modalidades", () => {
  it("reconoce las tres modalidades y nada más", () => {
    expect(esModalidad("normal")).toBe(true);
    expect(esModalidad("amrap")).toBe(true);
    expect(esModalidad("emom")).toBe(true);
    expect(esModalidad("tabata")).toBe(false);
    expect(esModalidad(undefined)).toBe(false);
  });

  it("el bloque normal no es cronometrado", () => {
    expect(esCronometrada("normal")).toBe(false);
    expect(esCronometrada("amrap")).toBe(true);
    expect(esCronometrada("emom")).toBe(true);
  });

  it("normalizar deja en null lo que la modalidad no usa", () => {
    expect(normalizarConfig({ modalidad: "normal", duracionSegundos: 600, vueltas: 3 })).toEqual(CONFIG_NORMAL);
    expect(normalizarConfig({ modalidad: "amrap", duracionSegundos: 720, vueltas: 3 })).toEqual({
      modalidad: "amrap",
      duracionSegundos: 720,
      vueltas: null,
    });
    expect(normalizarConfig({ modalidad: "emom", duracionSegundos: 720, vueltas: 4 })).toEqual({
      modalidad: "emom",
      duracionSegundos: null,
      vueltas: 4,
    });
  });
});

describe("ciclo del EMOM", () => {
  it("cada ejercicio suelto es un minuto", () => {
    expect(minutosDelCiclo([ej("a", "10"), ej("b", "12"), ej("c", "10")])).toBe(3);
  });

  it("los agrupados comparten minuto", () => {
    const ejercicios = [ej("a", "5"), ej("b", "10", { agrupadoConAnterior: true }), ej("c", "10")];
    expect(minutosDelCiclo(ejercicios)).toBe(2);
  });

  it("ciclo de 3 minutos × 4 vueltas = 12 minutos, sin cargar los 12 a mano", () => {
    const ejercicios = [ej("a", "10"), ej("b", "12"), ej("c", "10")];
    expect(duracionTotalSegundos({ modalidad: "emom", duracionSegundos: null, vueltas: 4 }, ejercicios)).toBe(720);
  });

  it("el AMRAP dura lo que dice su duración y el normal no tiene duración", () => {
    expect(duracionTotalSegundos({ modalidad: "amrap", duracionSegundos: 720, vueltas: null }, [ej("a", "10")])).toBe(720);
    expect(duracionTotalSegundos(CONFIG_NORMAL, [ej("a", "10")])).toBeNull();
  });
});

describe("validarModalidad", () => {
  const unEjercicio = [ej("a", "10")];

  it("un bloque normal siempre es válido, aunque esté vacío", () => {
    expect(validarModalidad(CONFIG_NORMAL, [])).toBeNull();
  });

  it("AMRAP: duración entre 1 y 90 minutos", () => {
    expect(validarModalidad({ modalidad: "amrap", duracionSegundos: 720, vueltas: null }, unEjercicio)).toBeNull();
    expect(validarModalidad({ modalidad: "amrap", duracionSegundos: 30, vueltas: null }, unEjercicio)).toMatch(/duración/);
    expect(validarModalidad({ modalidad: "amrap", duracionSegundos: 91 * 60, vueltas: null }, unEjercicio)).toMatch(/duración/);
    expect(validarModalidad({ modalidad: "amrap", duracionSegundos: null, vueltas: null }, unEjercicio)).toMatch(/duración/);
  });

  it("AMRAP y EMOM necesitan al menos un ejercicio", () => {
    expect(validarModalidad({ modalidad: "amrap", duracionSegundos: 720, vueltas: null }, [])).toMatch(/al menos un ejercicio/);
    expect(validarModalidad({ modalidad: "emom", duracionSegundos: null, vueltas: 4 }, [])).toMatch(/al menos un ejercicio/);
  });

  it("EMOM: vueltas entre 1 y 60 y no más de 90 minutos en total", () => {
    expect(validarModalidad({ modalidad: "emom", duracionSegundos: null, vueltas: 4 }, unEjercicio)).toBeNull();
    expect(validarModalidad({ modalidad: "emom", duracionSegundos: null, vueltas: 0 }, unEjercicio)).toMatch(/vueltas/);
    expect(validarModalidad({ modalidad: "emom", duracionSegundos: null, vueltas: 2.5 }, unEjercicio)).toMatch(/vueltas/);
    const tresMinutos = [ej("a", "10"), ej("b", "10"), ej("c", "10")];
    expect(validarModalidad({ modalidad: "emom", duracionSegundos: null, vueltas: 31 }, tresMinutos)).toMatch(/90 minutos/);
  });
});

describe("prescripcion", () => {
  it("repeticiones, tiempo y por lado; una sola serie", () => {
    expect(prescripcion(ej("a", "10"))).toBe("10");
    expect(prescripcion(ej("a", "30", { tipoMedida: "tiempo" }))).toBe("30s");
    expect(prescripcion(ej("a", "12", { porLado: true }))).toBe("12 c/lado");
    // Una fila que venía de un bloque normal con valores por serie: manda el primero.
    expect(prescripcion(ej("a", "8-8-6"))).toBe("8");
  });
});

describe("reloj", () => {
  it("arranca con la cuenta regresiva y después cuenta desde cero", () => {
    const reloj = iniciarReloj(1_000);
    expect(transcurridoMs(reloj, 1_000)).toBe(-CUENTA_REGRESIVA_MS);
    expect(transcurridoMs(reloj, 1_000 + CUENTA_REGRESIVA_MS)).toBe(0);
    expect(transcurridoMs(reloj, 1_000 + CUENTA_REGRESIVA_MS + 5_000)).toBe(5_000);
  });

  it("se calcula desde el inicio: volver de segundo plano 40 segundos después muestra 40 segundos más", () => {
    const reloj = iniciarReloj(0);
    // No importa cuántas veces se consultó en el medio: el valor depende sólo de "ahora".
    expect(transcurridoMs(reloj, CUENTA_REGRESIVA_MS + 40_000)).toBe(40_000);
  });

  it("pausado se congela y al reanudar descuenta la pausa", () => {
    let reloj = iniciarReloj(0);
    reloj = pausarReloj(reloj, CUENTA_REGRESIVA_MS + 10_000);
    expect(transcurridoMs(reloj, CUENTA_REGRESIVA_MS + 60_000)).toBe(10_000);
    reloj = reanudarReloj(reloj, CUENTA_REGRESIVA_MS + 60_000);
    expect(transcurridoMs(reloj, CUENTA_REGRESIVA_MS + 65_000)).toBe(15_000);
  });

  it("pausar dos veces o reanudar sin pausa no cambia nada", () => {
    const reloj = pausarReloj(iniciarReloj(0), 5_000);
    expect(pausarReloj(reloj, 9_000)).toBe(reloj);
    const corriendo = iniciarReloj(0);
    expect(reanudarReloj(corriendo, 9_000)).toBe(corriendo);
  });
});

describe("estadoAmrap", () => {
  it("cuenta regresiva 3, 2, 1", () => {
    expect(estadoAmrap(-3000, 720)).toMatchObject({ fase: "cuenta", cuentaRegresiva: 3 });
    expect(estadoAmrap(-2500, 720)).toMatchObject({ fase: "cuenta", cuentaRegresiva: 3 });
    expect(estadoAmrap(-100, 720)).toMatchObject({ fase: "cuenta", cuentaRegresiva: 1 });
  });

  it("tiempo restante y progreso mientras corre", () => {
    expect(estadoAmrap(60_000, 720)).toMatchObject({ fase: "corriendo", restanteTotalMs: 660_000 });
    expect(estadoAmrap(360_000, 720).progreso).toBeCloseTo(0.5);
  });

  it("termina justo al llegar a la duración, y sigue terminado después", () => {
    expect(estadoAmrap(720_000, 720)).toMatchObject({ fase: "terminado", restanteTotalMs: 0, progreso: 1 });
    expect(estadoAmrap(900_000, 720).fase).toBe("terminado");
  });
});

describe("estadoEmom", () => {
  // Ciclo de 3 minutos × 4 vueltas = 12 minutos.
  it("minuto 4 de 12 con 38 segundos por delante: segunda vuelta, primer ejercicio del ciclo", () => {
    const estado = estadoEmom(3 * 60_000 + 22_000, 3, 4);
    expect(estado).toMatchObject({
      fase: "corriendo",
      intervalo: 3,
      totalIntervalos: 12,
      restanteIntervaloMs: 38_000,
      indiceEnCiclo: 0,
      vuelta: 2,
      indiceSiguiente: 1,
    });
    expect(formatearReloj(estado.restanteIntervaloMs)).toBe("0:38");
  });

  it("el próximo del último minuto del ciclo es el primero de la vuelta siguiente", () => {
    expect(estadoEmom(2 * 60_000 + 1, 3, 4)).toMatchObject({ indiceEnCiclo: 2, indiceSiguiente: 0 });
  });

  it("en el último minuto del bloque no hay próximo", () => {
    expect(estadoEmom(11 * 60_000 + 5_000, 3, 4)).toMatchObject({ intervalo: 11, indiceSiguiente: null });
  });

  it("el cambio de minuto cae exacto en el borde", () => {
    expect(estadoEmom(59_999, 3, 4).intervalo).toBe(0);
    expect(estadoEmom(60_000, 3, 4).intervalo).toBe(1);
  });

  it("al volver de segundo plano varios minutos después salta directo al minuto correcto", () => {
    expect(estadoEmom(7 * 60_000 + 10_000, 3, 4)).toMatchObject({ intervalo: 7, indiceEnCiclo: 1, vuelta: 3 });
  });

  it("durante la cuenta regresiva muestra el primer minuto entero; al terminar, nada por delante", () => {
    expect(estadoEmom(-2000, 3, 4)).toMatchObject({ fase: "cuenta", intervalo: 0, restanteIntervaloMs: 60_000 });
    expect(estadoEmom(12 * 60_000, 3, 4)).toMatchObject({ fase: "terminado", intervalo: 11, restanteIntervaloMs: 0 });
  });
});

describe("formatearReloj", () => {
  it("redondea para arriba y formatea minutos y horas", () => {
    expect(formatearReloj(720_000)).toBe("12:00");
    expect(formatearReloj(37_001)).toBe("0:38");
    expect(formatearReloj(0)).toBe("0:00");
    expect(formatearReloj(-500)).toBe("0:00");
    expect(formatearReloj(3_900_000)).toBe("1:05:00");
  });
});

describe("resultados", () => {
  it("AMRAP: 4 rondas + 8 reps", () => {
    expect(formatearResultadoAmrap(4, 8)).toBe("4 rondas + 8 reps");
    expect(formatearResultadoAmrap(1, 1)).toBe("1 ronda + 1 rep");
    expect(formatearResultadoAmrap(5, 0)).toBe("5 rondas");
    expect(formatearResultadoAmrap(0, 12)).toBe("0 rondas + 12 reps");
  });

  it("EMOM: completo o cuántos minutos", () => {
    expect(formatearResultadoEmom(12, 12)).toBe("Completo · 12 minutos");
    expect(formatearResultadoEmom(10, 12)).toBe("10 de 12 minutos");
  });

  it("validar AMRAP: enteros, no negativos, algo registrado", () => {
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: 4, repsExtra: 8 }, 12)).toBeNull();
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: 0, repsExtra: 12 }, 12)).toBeNull();
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: 0, repsExtra: 0 }, 12)).toMatch(/al menos/);
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: -1, repsExtra: 0 }, 12)).toMatch(/rondas/);
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: 2.5, repsExtra: 0 }, 12)).toMatch(/rondas/);
    expect(validarResultado("amrap", { ...resultadoVacio, rondas: 3, repsExtra: null }, 12)).toMatch(/extra/);
  });

  it("validar EMOM: minutos completados entre 0 y el total", () => {
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: 12 }, 12)).toBeNull();
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: 0 }, 12)).toBeNull();
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: 13 }, 12)).toMatch(/0 a 12/);
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: null }, 12)).toMatch(/0 a 12/);
  });

  it("el esfuerzo percibido es opcional pero va de 1 a 10", () => {
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: 12, rpe: 7 }, 12)).toBeNull();
    expect(validarResultado("emom", { ...resultadoVacio, minutosCompletados: 12, rpe: 11 }, 12)).toMatch(/1 a 10/);
  });
});

describe("etiquetaBloque", () => {
  it("resume la modalidad para el encabezado del bloque", () => {
    const tres = [ej("a", "10"), ej("b", "12"), ej("c", "10")];
    expect(etiquetaBloque({ modalidad: "amrap", duracionSegundos: 720, vueltas: null }, tres)).toBe("AMRAP · 12 min");
    expect(etiquetaBloque({ modalidad: "emom", duracionSegundos: null, vueltas: 4 }, tres)).toBe("EMOM · 12 min (3 × 4)");
    expect(etiquetaBloque(CONFIG_NORMAL, tres)).toBe("");
  });
});

describe("copia de lo ejecutado y firma", () => {
  const circuito = [ej("burpees", "10"), ej("swings", "12"), ej("flexiones", "10")];

  it("EMOM: cada ejercicio queda con su minuto, los agrupados con el mismo", () => {
    const conGrupo = [ej("a", "5"), ej("b", "10", { agrupadoConAnterior: true }), ej("c", "8-8")];
    expect(ejerciciosEjecutados("emom", conGrupo).map((e) => [e.ejercicioId, e.minuto, e.repeticiones])).toEqual([
      ["a", 1, "5"],
      ["b", 1, "10"],
      ["c", 2, "8"],
    ]);
  });

  it("AMRAP: sin minuto", () => {
    expect(ejerciciosEjecutados("amrap", circuito).every((e) => e.minuto === null)).toBe(true);
  });

  it("mismo bloque en otra semana (otros ids de bloque) tiene la misma firma", () => {
    const config = { modalidad: "amrap" as const, duracionSegundos: 720, vueltas: null };
    expect(firmaBloque(config, circuito)).toBe(firmaBloque(config, circuito.map((e) => ({ ...e }))));
  });

  it("cambiar la duración, las reps o el orden cambia la firma", () => {
    const config = { modalidad: "amrap" as const, duracionSegundos: 720, vueltas: null };
    const firma = firmaBloque(config, circuito);
    expect(firmaBloque({ ...config, duracionSegundos: 600 }, circuito)).not.toBe(firma);
    expect(firmaBloque(config, [ej("burpees", "15"), circuito[1], circuito[2]])).not.toBe(firma);
    expect(firmaBloque(config, [circuito[1], circuito[0], circuito[2]])).not.toBe(firma);
  });

  it("un tiempo guardado en minutos y el mismo en segundos firman igual", () => {
    const config = { modalidad: "amrap" as const, duracionSegundos: 720, vueltas: null };
    const enSegundos = [ej("plancha", "60", { tipoMedida: "tiempo" })];
    const enMinutos = [ej("plancha", "1", { tipoMedida: "tiempo", unidadTiempo: "minutos" })];
    expect(firmaBloque(config, enSegundos)).toBe(firmaBloque(config, enMinutos));
  });
});

describe("leerResultadosBloques", () => {
  it("sólo toma los bloques marcados y parsea sus campos", () => {
    const resultados = leerResultadosBloques([
      ["bloque-b1", "1"],
      ["bloqueRondas-b1", "4"],
      ["bloqueRepsExtra-b1", "8"],
      ["bloqueRpe-b1", "7"],
      ["bloqueComentario-b1", "  Duro  "],
      // Un bloque que el alumno no hizo: sin marca, no cuenta.
      ["bloqueRondas-b2", "3"],
      // Campos de ejercicios de siempre: no son de bloques.
      ["rpe-e1", "5"],
      ["comentario-e1", "bien"],
    ]);
    expect([...resultados.keys()]).toEqual(["b1"]);
    expect(resultados.get("b1")).toEqual({ rondas: 4, repsExtra: 8, minutosCompletados: null, rpe: 7, comentario: "Duro", ficha: null });
  });

  it("los campos vacíos quedan en null", () => {
    const resultados = leerResultadosBloques([
      ["bloque-b1", "1"],
      ["bloqueMinutos-b1", "10"],
      ["bloqueRpe-b1", ""],
    ]);
    expect(resultados.get("b1")).toMatchObject({ minutosCompletados: 10, rpe: null, comentario: null });
  });
});

describe("filaResultado (lo que se guarda en sesion_bloques)", () => {
  const circuito = [ej("burpees", "10"), ej("swings", "12"), ej("flexiones", "10")];
  const amrap: BloqueDelPlan = { id: "b1", nombre: "Metcon", orden: 2, modalidad: "amrap", duracionSegundos: 720, vueltas: null, ejercicios: circuito };
  const emom: BloqueDelPlan = { id: "b2", nombre: "EMOM", orden: 3, modalidad: "emom", duracionSegundos: null, vueltas: 4, ejercicios: circuito };
  const normal: BloqueDelPlan = { id: "b3", nombre: "Fuerza", orden: 1, modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios: circuito };

  it("AMRAP: guarda rondas, reps extra, la copia de lo ejecutado y la firma", () => {
    const fila = filaResultado(amrap, { ...resultadoVacio, rondas: 4, repsExtra: 8, rpe: 8 });
    expect(fila).toMatchObject({
      rutina_bloque_id: "b1",
      modalidad: "amrap",
      duracion_segundos: 720,
      vueltas: null,
      rondas: 4,
      reps_extra: 8,
      minutos_completados: null,
      rpe: 8,
      firma: firmaBloque(amrap, circuito),
    });
    expect("configuracion" in fila && fila.configuracion.map((e) => e.ejercicioId)).toEqual(["burpees", "swings", "flexiones"]);
  });

  it("EMOM: la duración sale del plan (ciclo × vueltas), no del cliente", () => {
    const fila = filaResultado(emom, { ...resultadoVacio, minutosCompletados: 12 });
    expect(fila).toMatchObject({ modalidad: "emom", duracion_segundos: 720, vueltas: 4, minutos_completados: 12, rondas: null });
  });

  it("EMOM: más minutos completados que los del plan se rechaza", () => {
    expect(filaResultado(emom, { ...resultadoVacio, minutosCompletados: 13 })).toEqual({ error: "Los minutos completados van de 0 a 12." });
  });

  it("un resultado para un bloque normal se rechaza", () => {
    expect(filaResultado(normal, { ...resultadoVacio, rondas: 3, repsExtra: 0 })).toEqual({ error: "Ese bloque no es un AMRAP ni un EMOM." });
  });

  it("un AMRAP sin nada registrado se rechaza", () => {
    expect(filaResultado(amrap, { ...resultadoVacio, rondas: 0, repsExtra: 0 })).toEqual({ error: "Registrá al menos una repetición." });
  });

  it("lo guardado se vuelve a leer igual para el historial", () => {
    const fila = filaResultado(amrap, { ...resultadoVacio, rondas: 4, repsExtra: 8 });
    if ("error" in fila) throw new Error(fila.error);
    const leido = mapearSesionBloque({ ...fila, configuracion: JSON.parse(JSON.stringify(fila.configuracion)) });
    expect(resumenResultado(leido)).toBe("4 rondas + 8 reps");
    expect(leido.ejercicios.map((e) => e.nombre)).toEqual(["burpees", "swings", "flexiones"]);
  });
});
