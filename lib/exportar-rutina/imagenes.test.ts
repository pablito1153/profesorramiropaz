import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepararFoto, prepararFotos } from "./imagenes";

async function webpGrande(): Promise<Buffer> {
  const ruido = Buffer.alloc(3000 * 2000 * 3);
  for (let i = 0; i < ruido.length; i++) ruido[i] = (i * 7919) % 251;
  return sharp(ruido, { raw: { width: 3000, height: 2000, channels: 3 } }).webp({ quality: 95 }).toBuffer();
}

describe("prepararFoto", () => {
  it("convierte WebP a JPEG y lo reduce al tamaño del estilo", async () => {
    const original = await webpGrande();
    const pro = await prepararFoto(original, "profesional");
    const facil = await prepararFoto(original, "lectura-facil");
    const mp = await sharp(pro).metadata();
    const mf = await sharp(facil).metadata();
    expect(mp.format).toBe("jpeg");
    expect(Math.max(mp.width!, mp.height!)).toBe(420);
    expect(Math.max(mf.width!, mf.height!)).toBe(1000);
    expect(pro.length).toBeLessThan(original.length);
  }, 60_000);
  it("no agranda una imagen chica", async () => {
    const chica = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#888" } }).png().toBuffer();
    const m = await sharp(await prepararFoto(chica, "lectura-facil")).metadata();
    expect([m.width, m.height]).toEqual([200, 100]);
  });
  it("un PNG con transparencia queda sobre blanco, no negro", async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    const { data } = await sharp(await prepararFoto(png, "profesional")).raw().toBuffer({ resolveWithObject: true });
    expect(data[0]).toBeGreaterThan(240);
  });
});

describe("prepararFotos", () => {
  const OK = "https://storage.test/a.webp";
  it("descarga una sola vez por URL y deja afuera lo que falla o no es imagen", async () => {
    const buena = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#112233" } }).png().toBuffer();
    const pedidas: string[] = [];
    const r = await prepararFotos([OK, OK, "https://storage.test/rota.webp", "https://storage.test/caida.webp"], "profesional", {
      origenPermitido: "https://storage.test",
      descargar: async (u) => {
        pedidas.push(u);
        if (u.includes("caida")) return null;
        if (u.includes("rota")) return Buffer.from("no soy una imagen");
        return buena;
      },
    });
    expect(pedidas.filter((u) => u === OK)).toHaveLength(1);
    expect([...r.keys()]).toEqual([OK]);
  });
  it("no baja nada de un origen que no es el Storage propio", async () => {
    let llamadas = 0;
    const r = await prepararFotos(["https://otro.sitio/x.jpg", "esto-no-es-url"], "profesional", {
      origenPermitido: "https://storage.test",
      descargar: async () => {
        llamadas++;
        return null;
      },
    });
    expect(llamadas).toBe(0);
    expect(r.size).toBe(0);
  });
});
