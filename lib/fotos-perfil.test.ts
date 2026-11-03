import { describe, expect, it } from "vitest";
import { caraDelProfe, inicialesNombre, rutaFotoPerfilValida } from "./fotos-perfil";

describe("rutaFotoPerfilValida", () => {
  it("acepta una foto en la carpeta de su dueño", () => {
    expect(rutaFotoPerfilValida("alumnos", "a1", "alumnos/a1/x.webp")).toBe(true);
    expect(rutaFotoPerfilValida("admins", "p1", "admins/p1/x.jpg")).toBe(true);
  });

  it("rechaza la carpeta de otro, otra extensión o rutas con ..", () => {
    expect(rutaFotoPerfilValida("alumnos", "a1", "alumnos/a2/x.webp")).toBe(false);
    expect(rutaFotoPerfilValida("alumnos", "a1", "admins/a1/x.webp")).toBe(false);
    expect(rutaFotoPerfilValida("alumnos", "a1", "alumnos/a1/x.pdf")).toBe(false);
    expect(rutaFotoPerfilValida("alumnos", "a1", "alumnos/a1/../a2/x.webp")).toBe(false);
    expect(rutaFotoPerfilValida("alumnos", "", "alumnos//x.webp")).toBe(false);
  });
});

describe("caraDelProfe", () => {
  const rami = { url: "url-rami", nombre: "Ramiro Paz" };
  const otro = { url: null, nombre: "Otro Profe" };
  const fotos = { alumno: null, admins: { rami, otro }, responsableId: "rami" };

  it("usa la cara del admin que escribió, aunque no tenga foto", () => {
    expect(caraDelProfe(fotos, "otro")).toEqual(otro);
  });

  it("sin autor guardado, la del responsable", () => {
    expect(caraDelProfe(fotos, null)).toEqual(rami);
    expect(caraDelProfe({ ...fotos, responsableId: null }, null)).toBeNull();
  });

  it("un admin que ya no existe no tiene cara", () => {
    expect(caraDelProfe(fotos, "borrado")).toBeNull();
  });
});

describe("inicialesNombre", () => {
  it("hasta dos iniciales en mayúscula", () => {
    expect(inicialesNombre("ana maría pérez")).toBe("AM");
    expect(inicialesNombre("  Rami ")).toBe("R");
  });
});
