import { describe, expect, it } from "vitest";
import { bloquesDesdePlantilla, bloquesDesdePlantillaDia } from "./tipos";
import type { EjercicioPlantilla, Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";

function ejercicio(nombre: string, orden: number, extra: Partial<EjercicioPlantilla> = {}): EjercicioPlantilla {
  return {
    id: `pe-${nombre}`,
    ejercicioId: `ej-${nombre}`,
    nombre,
    series: 4,
    repeticiones: "10",
    orden,
    porLado: false,
    tipoMedida: "repeticiones",
    unidadTiempo: "segundos",
    sinPeso: false,
    alFallo: false,
    agrupadoConAnterior: false,
    ...extra,
  };
}

const plantillaBloque: Plantilla = {
  id: "pl-1",
  nombre: "Calentamiento tren superior",
  ejercicios: [
    ejercicio("Banco plano", 1, { series: 3, repeticiones: "8-8-6", sinPeso: true }),
    ejercicio("Remo", 2, { porLado: true, tipoMedida: "tiempo", agrupadoConAnterior: true }),
  ],
};

const plantillaDia: PlantillaDia = {
  id: "pd-1",
  nombre: "Full body A",
  bloques: [
    { id: "b-1", nombre: "Entrada en calor", orden: 1, ejercicios: [ejercicio("Movilidad", 1)] },
    {
      id: "b-2",
      nombre: "Fuerza",
      orden: 2,
      ejercicios: [ejercicio("Sentadilla", 1), ejercicio("Prensa", 2, { agrupadoConAnterior: true })],
    },
  ],
};

/** Todos los ids del resultado, de bloques y de ejercicios. */
function todosLosIds(bloques: ReturnType<typeof bloquesDesdePlantillaDia>) {
  return [...bloques.map((b) => b.id), ...bloques.flatMap((b) => b.ejercicios.map((e) => e.id))];
}

describe("bloquesDesdePlantilla", () => {
  it("devuelve un único bloque con el nombre de la plantilla", () => {
    const bloques = bloquesDesdePlantilla(plantillaBloque);
    expect(bloques).toHaveLength(1);
    expect(bloques[0].nombre).toBe("Calentamiento tren superior");
    expect(bloques[0].ejercicios.map((e) => e.nombre)).toEqual(["Banco plano", "Remo"]);
  });

  it("no deja ningún id: la plantilla se copia, nunca se referencia", () => {
    expect(todosLosIds(bloquesDesdePlantilla(plantillaBloque))).toEqual([null, null, null]);
  });

  it("preserva series, repeticiones y los flags de cada ejercicio", () => {
    const [banco, remo] = bloquesDesdePlantilla(plantillaBloque)[0].ejercicios;
    expect(banco).toMatchObject({
      ejercicioId: "ej-Banco plano",
      series: 3,
      repeticiones: "8-8-6",
      sinPeso: true,
      porLado: false,
      tipoMedida: "repeticiones",
      agrupadoConAnterior: false,
    });
    expect(remo).toMatchObject({ porLado: true, tipoMedida: "tiempo", agrupadoConAnterior: true });
  });

  it("descarta las observaciones: son de la rutina de un alumno, no de la plantilla", () => {
    expect(bloquesDesdePlantilla(plantillaBloque)[0].ejercicios.every((e) => e.observaciones === null)).toBe(true);
  });

  it("con una plantilla vacía devuelve el bloque sin ejercicios", () => {
    const bloques = bloquesDesdePlantilla({ id: "pl-0", nombre: "Vacía", ejercicios: [] });
    expect(bloques).toHaveLength(1);
    expect(bloques[0].ejercicios).toEqual([]);
  });
});

describe("bloquesDesdePlantillaDia", () => {
  it("trae todos los bloques con su nombre y en orden", () => {
    const bloques = bloquesDesdePlantillaDia(plantillaDia);
    expect(bloques.map((b) => b.nombre)).toEqual(["Entrada en calor", "Fuerza"]);
    expect(bloques[1].ejercicios.map((e) => e.nombre)).toEqual(["Sentadilla", "Prensa"]);
  });

  it("no deja ningún id, ni en los bloques ni en los ejercicios", () => {
    expect(todosLosIds(bloquesDesdePlantillaDia(plantillaDia)).every((id) => id === null)).toBe(true);
  });

  it("preserva el agrupamiento en biserie", () => {
    const fuerza = bloquesDesdePlantillaDia(plantillaDia)[1];
    expect(fuerza.ejercicios.map((e) => e.agrupadoConAnterior)).toEqual([false, true]);
  });

  it("una plantilla sin bloques devuelve una lista vacía", () => {
    expect(bloquesDesdePlantillaDia({ id: "pd-0", nombre: "Vacía", bloques: [] })).toEqual([]);
  });
});

describe("claves de React", () => {
  it("son únicas dentro de un mismo resultado", () => {
    const bloques = bloquesDesdePlantillaDia(plantillaDia);
    const claves = [...bloques.map((b) => b.clave), ...bloques.flatMap((b) => b.ejercicios.map((e) => e.clave))];
    expect(new Set(claves).size).toBe(claves.length);
  });

  it("no se repiten entre dos llamadas, así aplicar la misma plantilla dos veces no colisiona", () => {
    const primera = bloquesDesdePlantillaDia(plantillaDia);
    const segunda = bloquesDesdePlantillaDia(plantillaDia);
    const clavesPrimera = new Set(primera.map((b) => b.clave));
    expect(segunda.some((b) => clavesPrimera.has(b.clave))).toBe(false);
  });
});
