import {
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { topeDeDias, type SemanaRacha } from "@/lib/racha";
import { ROJO, crearEstudio, type Escena3D } from "./estudio";

const ANCHO = 0.36;
const PASO = 0.5;
const FONDO = 0.44;
const ALTO_MAXIMO = 1.95;
/** La luz que queda entre dos placas. */
const RANURA = 0.022;

const CLARO = new Color(0xc4e4fa);

/** La pila de placas de una máquina: una por cada día entrenado. Sin días queda la base sola. */
function pila(placas: number, altoPlaca: number) {
  const alto = placas ? altoPlaca - RANURA : 0.03;
  const formas = Array.from({ length: Math.max(1, placas) }, (_, i) =>
    new RoundedBoxGeometry(ANCHO, alto, FONDO, 3, Math.min(0.022, alto / 2.2)).translate(0, i * altoPlaca + alto / 2, 0),
  );
  const junta = mergeGeometries(formas);
  for (const forma of formas) forma.dispose();
  return junta;
}

/** Un número dibujado con la letra de los títulos. */
function numero(texto: string, familia: string, color: string): Sprite {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 128;
  const pluma = lienzo.getContext("2d");
  if (pluma) {
    pluma.font = `680 104px ${familia}`;
    pluma.textAlign = "center";
    pluma.textBaseline = "middle";
    pluma.fillStyle = color;
    pluma.fillText(texto, 64, 70);
  }
  const map = new CanvasTexture(lienzo);
  map.colorSpace = SRGBColorSpace;
  const cartel = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false }));
  cartel.scale.setScalar(0.36);
  return cartel;
}

/**
 * Las últimas semanas del alumno como pilas de placas de una máquina, una placa
 * por día: en celeste las que llegaron a la meta. Crecen al entrar y se pueden girar; al
 * tocar una rebota y avisa cuál es (`alElegir`); al tocar afuera pasa una ola.
 */
export async function crearBarras(
  canvas: HTMLCanvasElement,
  semanas: SemanaRacha[],
  meta: number | null,
  alElegir: (indice: number) => void,
): Promise<Escena3D> {
  const familia = getComputedStyle(canvas).fontFamily;
  await document.fonts.load(`680 104px ${familia}`).catch(() => []);

  const largo = semanas.length * PASO;
  const { plataforma, principal, apuntado, poner } = crearEstudio(canvas, {
    base: -0.42,
    altura: 1.02,
    sube: 1.7,
    // Que entre todo el ancho, sea cual sea la forma del marco.
    distancia: (aspecto) => Math.max(5.6, (largo + 0.95) / (0.462 * aspecto)),
  });
  Object.assign(principal.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 12 });
  principal.shadow.camera.updateProjectionMatrix();

  const tope = topeDeDias(semanas, meta);
  const altoPlaca = ALTO_MAXIMO / tope;

  const barras = semanas.map((semana, i) => {
    const alto = Math.max(0.03, semana.dias * altoPlaca);
    const forma = pila(semana.dias, altoPlaca);
    // Más oscura hacia el piso.
    const puntos = forma.getAttribute("position");
    const tonos = new Float32Array(puntos.count * 3);
    for (let n = 0; n < puntos.count; n++) tonos.fill(0.42 + 0.58 * (puntos.getY(n) / ALTO_MAXIMO) ** 0.6, n * 3, n * 3 + 3);
    forma.setAttribute("color", new BufferAttribute(tonos, 3));
    const material = new MeshStandardMaterial(
      semana.cumplida
        ? { color: 0x2a6c9e, roughness: 0.46, metalness: 0.4, emissive: 0x1b6fa3, emissiveIntensity: 0.05 }
        : { color: 0x4a5362, roughness: 0.4, metalness: 0.6, emissive: 0x1b6fa3, emissiveIntensity: 0 },
    );
    material.vertexColors = true;
    const malla = new Mesh(forma, material);
    malla.castShadow = true;
    malla.receiveShadow = true;
    const cartel = numero(String(semana.dias), familia, semana.cumplida ? "#ffffff" : "#b9c3d1");
    const grupo = new Group();
    grupo.position.x = (i - (semanas.length - 1) / 2) * PASO;
    grupo.add(malla, cartel);
    plataforma.add(grupo);
    return {
      grupo,
      malla,
      material,
      cartel,
      alto,
      brillo: material.emissiveIntensity,
      color: material.color.clone(),
      /** Cuánto creció (1 es su alto real) y a qué velocidad: un resorte. */
      crece: 0,
      ritmo: 0,
      nace: 0.12 + i * 0.07,
      /** El salto: a qué altura está, a qué velocidad y cuándo le toca salir. */
      y: 0,
      subiendo: 0,
      sale: null as number | null,
      fuerza: 0,
      luz: 0,
    };
  });

  if (meta) {
    const linea = new Mesh(
      new CylinderGeometry(0.011, 0.011, largo + 0.25, 12),
      new MeshBasicMaterial({ color: ROJO, toneMapped: false }),
    );
    linea.rotation.z = Math.PI / 2;
    linea.position.set(0, meta * altoPlaca - RANURA / 2, FONDO / 2 + 0.05);
    plataforma.add(linea);
  }

  const mallas = barras.map((b) => b.malla);
  const saltar = (i: number, fuerza: number, espera = 0) => {
    barras[i].fuerza = fuerza;
    barras[i].sale = reloj + espera;
  };
  let elegida = -1;
  let reloj = 0;

  return poner({
    cuadro(dt) {
      reloj += dt;
      barras.forEach((b, i) => {
        b.ritmo += (190 * ((reloj >= b.nace ? 1 : 0) - b.crece) - 15 * b.ritmo) * dt;
        if (b.sale !== null && reloj >= b.sale) {
          b.sale = null;
          b.subiendo = b.fuerza;
          b.ritmo += b.fuerza;
          b.luz = 1;
        }
        if (b.y > 0 || b.subiendo > 0) {
          b.y += b.subiendo * dt;
          b.subiendo -= 9.5 * dt;
          if (b.y <= 0) {
            // Al caer se aplasta un poco.
            b.ritmo -= b.fuerza;
            b.y = 0;
            b.subiendo = 0;
          }
        }
        b.crece += b.ritmo * dt;
        b.luz *= Math.exp(-3 * dt);

        const alto = Math.max(0.02, b.crece);
        const ancho = 1 + (1 - alto) * 0.3;
        b.malla.scale.set(ancho, alto, ancho);
        b.grupo.position.y = b.y;
        b.cartel.position.set(0, b.alto * alto + 0.2, 0);
        b.cartel.material.opacity = Math.min(1, Math.max(0, b.crece * 1.6 - 0.6));
        // La semana en curso late apenas: todavía puede crecer.
        const late = i === barras.length - 1 ? 0.12 + 0.1 * Math.sin(reloj * 2.4) : 0;
        b.material.emissiveIntensity = b.brillo + late + b.luz * 0.7;
        // La elegida se aclara hasta casi blanca.
        b.material.color.lerp(i === elegida ? CLARO : b.color, 1 - Math.exp(-9 * dt));
      });
    },
    tocar(x, y) {
      const tocada = apuntado(x, y, mallas);
      const i = mallas.findIndex((m) => m === tocada);
      if (i < 0) return barras.forEach((_, n) => saltar(n, 1.7, n * 0.055));
      elegida = i;
      saltar(i, 2.7);
      alElegir(i);
    },
  });
}
