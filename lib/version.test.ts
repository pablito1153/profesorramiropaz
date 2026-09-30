import { describe, expect, it } from "vitest";
import { VERSION_NOVEDADES } from "./novedades";
import { VERSION_APP, versionMayor } from "./version";

describe("versión de la app", () => {
  it("sigue el esquema mayor.00 (2.0, 2.01, 2.02…)", () => {
    expect(VERSION_APP).toMatch(/^\d+\.(0|\d{2})$/);
  });

  it("versionMayor se queda con el número grande", () => {
    expect(versionMayor("2.07")).toBe("2.0");
    expect(versionMayor("2.0")).toBe("2.0");
    expect(versionMayor("3.12")).toBe("3.0");
  });

  it("las Novedades vigentes son las de esta versión mayor (al pasar a 3.0 hay que armar las nuevas)", () => {
    expect(VERSION_NOVEDADES).toBe(versionMayor(VERSION_APP));
  });
});
