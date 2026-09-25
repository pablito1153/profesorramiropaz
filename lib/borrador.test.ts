import { describe, expect, it } from "vitest";
import { parsearBorrador, parsearConfigModalidad } from "./borrador";

const ejercicio = {
  id: null,
  ejercicioId: "ej-1",
  series: 4,
  repeticiones: "10",
  observaciones: null,
  porLado: false,
  tipoMedida: "repeticiones",
  unidadTiempo: "segundos",
  sinPeso: false,
  alFallo: false,
  agrupadoConAnterior: false,
};

describe("parsearConfigModalidad", () => {
  it("sin modalidad es un bloque normal: así manda el borrador un bundle viejo", () => {
    expect(parsearConfigModalidad({})).toEqual({ modalidad: "normal", duracionSegundos: null, vueltas: null });
  });

  it("lee AMRAP y EMOM y descarta el parámetro que no usan", () => {
    expect(parsearConfigModalidad({ modalidad: "amrap", duracionSegundos: 720, vueltas: 3 })).toEqual({
      modalidad: "amrap",
      duracionSegundos: 720,
      vueltas: null,
    });
    expect(parsearConfigModalidad({ modalidad: "emom", duracionSegundos: 720, vueltas: 4 })).toEqual({
      modalidad: "emom",
      duracionSegundos: null,
      vueltas: 4,
    });
  });

  it("rechaza modalidades desconocidas y parámetros que no son enteros", () => {
    expect(parsearConfigModalidad({ modalidad: "tabata" })).toBeNull();
    expect(parsearConfigModalidad({ modalidad: "amrap", duracionSegundos: "720" })).toBeNull();
    expect(parsearConfigModalidad({ modalidad: "emom", vueltas: 2.5 })).toBeNull();
  });
});

describe("parsearBorrador", () => {
  it("un borrador de antes de AMRAP/EMOM sigue siendo válido y queda normal", () => {
    const bloques = parsearBorrador(JSON.stringify([{ id: null, nombre: "Fuerza", ejercicios: [ejercicio] }]));
    expect(bloques).toEqual([
      { id: null, nombre: "Fuerza", modalidad: "normal", duracionSegundos: null, vueltas: null, ejercicios: [ejercicio] },
    ]);
  });

  it("un bloque AMRAP viaja con su duración", () => {
    const bloques = parsearBorrador(
      JSON.stringify([{ id: null, nombre: "Metcon", modalidad: "amrap", duracionSegundos: 720, vueltas: null, ejercicios: [ejercicio] }]),
    );
    expect(bloques?.[0]).toMatchObject({ modalidad: "amrap", duracionSegundos: 720, vueltas: null });
  });

  it("sin la clave de descanso no la manda (el guardado conserva lo que había)", () => {
    const bloques = parsearBorrador(JSON.stringify([{ id: null, nombre: "Fuerza", ejercicios: [ejercicio] }]));
    const enviado = JSON.parse(JSON.stringify(bloques));
    expect("descansoSegundos" in enviado[0].ejercicios[0]).toBe(false);
  });

  it("el descanso viaja: null es el de siempre y un valor en rango se respeta", () => {
    const conNull = parsearBorrador(JSON.stringify([{ id: null, nombre: "F", ejercicios: [{ ...ejercicio, descansoSegundos: null }] }]));
    expect(conNull?.[0].ejercicios[0].descansoSegundos).toBeNull();
    const conValor = parsearBorrador(JSON.stringify([{ id: null, nombre: "F", ejercicios: [{ ...ejercicio, descansoSegundos: 180 }] }]));
    expect(conValor?.[0].ejercicios[0].descansoSegundos).toBe(180);
  });

  it("un descanso fuera de rango invalida el borrador", () => {
    expect(parsearBorrador(JSON.stringify([{ id: null, nombre: "F", ejercicios: [{ ...ejercicio, descansoSegundos: 5 }] }]))).toBeNull();
  });

  it("una modalidad inválida invalida el borrador entero", () => {
    expect(parsearBorrador(JSON.stringify([{ id: null, nombre: "X", modalidad: "fortime", ejercicios: [] }]))).toBeNull();
  });
});
