import { describe, expect, it } from "vitest";
import {
  bloquesDesdePlantilla,
  bloquesDesdePlantillaDia,
  bloquesParaVistaPrevia,
  conMediaDelCatalogo,
  type EjercicioBorrador,
} from "./tipos";
import type { BloquePlanificado } from "@/lib/rutinas";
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
    observaciones: null,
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
    ejercicio("Banco plano", 1, { series: 3, repeticiones: "8-8-6", sinPeso: true, observaciones: "bajar lento" }),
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
      ejercicios: [
        ejercicio("Sentadilla", 1, { observaciones: "bajar lento" }),
        ejercicio("Prensa", 2, { agrupadoConAnterior: true }),
      ],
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

  it("preserva las observaciones: son parte del bloque que se guardó como plantilla", () => {
    const [banco, remo] = bloquesDesdePlantilla(plantillaBloque)[0].ejercicios;
    expect(banco.observaciones).toBe("bajar lento");
    expect(remo.observaciones).toBeNull();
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

  it("preserva las observaciones: la plantilla de día sale de un día concreto y hay que poder duplicarlo con sus comentarios", () => {
    const fuerza = bloquesDesdePlantillaDia(plantillaDia)[1];
    expect(fuerza.ejercicios.map((e) => e.observaciones)).toEqual(["bajar lento", null]);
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

/** Tarjeta del borrador con lo mínimo, para no repetir los diez campos en cada caso. */
function tarjeta(nombre: string, extra: Partial<EjercicioBorrador> = {}): EjercicioBorrador {
  return {
    id: null,
    clave: `local-${nombre}`,
    ejercicioId: `ej-${nombre}`,
    nombre,
    series: 4,
    repeticiones: "10",
    observaciones: null,
    porLado: false,
    tipoMedida: "repeticiones",
    unidadTiempo: "segundos",
    sinPeso: false,
    alFallo: false,
    agrupadoConAnterior: false,
    ...extra,
  };
}

describe("bloquesParaVistaPrevia", () => {
  it("usa la clave local como id cuando la tarjeta todavía no existe en la base", () => {
    const [bloque] = bloquesParaVistaPrevia([
      { id: null, clave: "bloque-local-1", nombre: "Fuerza", ejercicios: [tarjeta("Sentadilla")] },
    ]);
    expect(bloque.id).toBe("bloque-local-1");
    expect(bloque.ejercicios[0].id).toBe("local-Sentadilla");
  });

  it("prefiere el id real cuando la tarjeta ya está guardada", () => {
    const [bloque] = bloquesParaVistaPrevia(
      [
        {
          id: "bloque-guardado",
          clave: "bloque-guardado",
          nombre: "Fuerza",
          ejercicios: [tarjeta("Sentadilla", { id: "re-1" })],
        },
      ],
    );
    expect(bloque.id).toBe("bloque-guardado");
    expect(bloque.ejercicios[0].id).toBe("re-1");
  });

  it("numera bloques y ejercicios por su posición", () => {
    const bloques = bloquesParaVistaPrevia(
      [
        { id: null, clave: "b1", nombre: "Entrada en calor", ejercicios: [tarjeta("Movilidad")] },
        { id: null, clave: "b2", nombre: "Fuerza", ejercicios: [tarjeta("Sentadilla"), tarjeta("Prensa")] },
      ],
    );
    expect(bloques.map((b) => b.orden)).toEqual([1, 2]);
    expect(bloques[1].ejercicios.map((e) => e.orden)).toEqual([1, 2]);
  });

  it("desagrupa al primero del bloque: no hay anterior con quien alternar", () => {
    const [bloque] = bloquesParaVistaPrevia(
      [
        {
          id: null,
          clave: "b",
          nombre: "Fuerza",
          ejercicios: [
            tarjeta("Sentadilla", { agrupadoConAnterior: true }),
            tarjeta("Prensa", { agrupadoConAnterior: true }),
          ],
        },
      ],
    );
    expect(bloque.ejercicios.map((e) => e.agrupadoConAnterior)).toEqual([false, true]);
  });

  it("conserva las marcas que cambian lo que ve el alumno", () => {
    const [bloque] = bloquesParaVistaPrevia(
      [
        {
          id: null,
          clave: "b",
          nombre: "Fuerza",
          ejercicios: [
            tarjeta("Plancha", { tipoMedida: "tiempo", unidadTiempo: "minutos", sinPeso: true, repeticiones: "2" }),
            tarjeta("Dominadas", { alFallo: true, porLado: true, observaciones: "bajar lento" }),
          ],
        },
      ],
    );
    expect(bloque.ejercicios[0]).toMatchObject({ tipoMedida: "tiempo", unidadTiempo: "minutos", sinPeso: true });
    expect(bloque.ejercicios[1]).toMatchObject({ alFallo: true, porLado: true, observaciones: "bajar lento" });
  });
});

describe("conMediaDelCatalogo", () => {
  const catalogo = [
    {
      id: "ej-Sentadilla",
      nombre: "Sentadilla",
      categoria: "Piernas",
      favorito: false,
      comentarioDefault: null,
      media: [{ id: "m-1", tipo: "youtube" as const, url: "abc123" }],
    },
  ];

  /** Un plan como el que devuelve el admin: sin media, hay que ir a buscarla. */
  function plan(...ejercicioIds: string[]): BloquePlanificado[] {
    return [
      {
        id: "b-1",
        nombre: "Fuerza",
        orden: 1,
        ejercicios: ejercicioIds.map((ejercicioId, i) => ({
          id: `re-${i}`,
          ejercicioId,
          nombre: ejercicioId,
          series: 4,
          repeticiones: "10",
          orden: i + 1,
          observaciones: null,
          porLado: false,
          tipoMedida: "repeticiones" as const,
          unidadTiempo: "segundos" as const,
          sinPeso: false,
          alFallo: false,
          agrupadoConAnterior: false,
          media: [],
        })),
      },
    ];
  }

  it("le pega la media del catálogo a cada ejercicio del plan", () => {
    const [bloque] = conMediaDelCatalogo(plan("ej-Sentadilla"), catalogo);
    expect(bloque.ejercicios[0].media).toEqual(catalogo[0].media);
  });

  it("deja vacío lo que no está en el catálogo, sin romperse", () => {
    const [bloque] = conMediaDelCatalogo(plan("ej-Borrado"), catalogo);
    expect(bloque.ejercicios[0].media).toEqual([]);
  });

  it("no toca el resto del plan", () => {
    const original = plan("ej-Sentadilla");
    const [bloque] = conMediaDelCatalogo(original, catalogo);
    expect(bloque).toMatchObject({ id: "b-1", nombre: "Fuerza", orden: 1 });
    expect(bloque.ejercicios[0]).toMatchObject({ id: "re-0", series: 4, repeticiones: "10" });
    // El plan que entra queda como estaba: la vista previa no le pisa la media
    // al plan que el resto de la pantalla sigue usando.
    expect(original[0].ejercicios[0].media).toEqual([]);
  });
});
