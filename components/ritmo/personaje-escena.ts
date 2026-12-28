import {
  AnimationClip,
  AnimationMixer,
  BoxGeometry,
  CylinderGeometry,
  Group,
  LoopOnce,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Object3D,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Ejercicio } from "@/lib/personaje";
import { ROJO, cargarTexturas, crearEscala, crearEstudio, crearMagnesia, revelar, type Escena3D } from "./estudio";

/** Los ejercicios del día y el festejo al terminar un entrenamiento. */
export type Gesto = Ejercicio | "festejo";

/** Los archivos se guardan un año en el celular (next.config.ts): si cambian, subir este número. */
const VERSION = 7;
const archivo = (nombre: string) => `/personaje/${nombre}?v=${VERSION}`;

/**
 * `giro` en grados, `altura` a la que apunta la cámara, `adelante`, lo que se
 * corre para girar sobre su centro, y `arranque`, la parte del movimiento (0 a 1)
 * en la que empieza. Las imágenes quietas de `public/personaje/` son ese primer
 * cuadro: si algo de esto cambia, hay que sacarlas de nuevo.
 */
const ENCUADRE: Record<
  Gesto,
  { giro: number; altura: number; distancia: number; adelante: number; arranque: number }
> = {
  correr: { giro: 52, altura: 1.02, distancia: 4.95, adelante: 0, arranque: 0 },
  sentadillas: { giro: 48, altura: 0.97, distancia: 5.1, adelante: 0, arranque: 0.36 },
  saltos: { giro: 24, altura: 1.08, distancia: 5.2, adelante: 0, arranque: 0.4 },
  flexiones: { giro: 58, altura: 0.72, distancia: 4.7, adelante: 0.18, arranque: 0 },
  estocadas: { giro: 55, altura: 0.93, distancia: 5.25, adelante: 0.15, arranque: 0.2 },
  press: { giro: 28, altura: 1.08, distancia: 5.2, adelante: 0, arranque: 0.36 },
  festejo: { giro: 16, altura: 1.14, distancia: 5.5, adelante: 0, arranque: 0.25 },
};

const RAD = Math.PI / 180;
/** Cuánto más arriba que su objetivo está la cámara. */
const SUBE = 0.42;
/** Altura de la cadera cuando está parado, en metros. */
const CADERA_PARADO = 0.97;
/** La medición: de dónde a dónde sube la línea y cuánto tarda, en segundos. */
const TOPE_MEDICION = 2.1;
const DURA_MEDICION = 1.25;
/** Entre qué momentos del salto está en el aire: ahí entra la vuelta entera. */
const AIRE = [0.33, 0.72] as const;

function mancuerna(): Group {
  const grupo = new Group();
  const acero = new MeshStandardMaterial({ color: 0xc9d0da, metalness: 0.9, roughness: 0.3 });
  const goma = new MeshStandardMaterial({ color: 0x1b2230, roughness: 0.65 });
  const rojo = new MeshStandardMaterial({ color: 0xc91725, roughness: 0.5 });
  const pieza = (radio: number, largo: number, x: number, material: MeshStandardMaterial) => {
    const malla = new Mesh(new CylinderGeometry(radio, radio, largo, 28), material);
    malla.rotation.z = Math.PI / 2;
    malla.position.x = x;
    malla.castShadow = true;
    grupo.add(malla);
  };
  pieza(0.014, 0.26, 0, acero);
  for (const lado of [-1, 1]) {
    pieza(0.066, 0.05, lado * 0.093, goma);
    pieza(0.052, 0.03, lado * 0.132, goma);
    pieza(0.067, 0.008, lado * 0.093, rojo);
  }
  return grupo;
}

/** El salto con los puños cerrados del press, para que no suelte las mancuernas. */
function conPunosDe(clip: AnimationClip, punos: AnimationClip): AnimationClip {
  const dedo = /Hand(Index|Middle|Ring|Pinky|Thumb)/;
  return new AnimationClip(`${clip.name}-punos`, clip.duration, [
    ...clip.tracks.filter((t) => !dedo.test(t.name)),
    ...punos.tracks.filter((t) => dedo.test(t.name)),
  ]);
}

export async function crearEscena(canvas: HTMLCanvasElement, ejercicio: Gesto): Promise<Escena3D> {
  const [gltf, texturas] = await Promise.all([
    new GLTFLoader().loadAsync(archivo("modelo.glb")),
    cargarTexturas(["color", "normal", "rugosidad"], (nombre) => archivo(`${nombre}.webp`)),
  ]);
  const { giro, altura, distancia, adelante, arranque } = ENCUADRE[ejercicio];
  const { escena, plataforma, camara, poner } = crearEstudio(canvas, { base: giro * RAD, altura, sube: SUBE, distancia, disco: 0.62 });

  const material = new MeshStandardMaterial({
    map: texturas.color,
    normalMap: texturas.normal,
    roughnessMap: texturas.rugosidad,
    roughness: 1,
    metalness: 0,
  });
  const medicion = revelar(material);
  gltf.scene.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    o.material = material;
    o.frustumCulled = false;
    o.castShadow = true;
  });
  gltf.scene.position.z = -adelante;
  plataforma.add(gltf.scene);

  const clip = (nombre: string) => {
    const encontrado = AnimationClip.findByName(gltf.animations, nombre);
    if (!encontrado) throw new Error(`Falta el movimiento ${nombre}`);
    return encontrado;
  };
  const mezcla = new AnimationMixer(gltf.scene);
  const rutina = mezcla.clipAction(clip(ejercicio)).play();
  rutina.time = arranque * rutina.getClip().duration;
  const clipGracia =
    ejercicio === "flexiones" ? clip("flexion_extra") : ejercicio === "press" ? conPunosDe(clip("salto"), clip("press")) : clip("salto");
  const gracia = mezcla.clipAction(clipGracia).setLoop(LoopOnce, 1);
  gracia.clampWhenFinished = true;

  const hueso = (nombre: string): Object3D => {
    const encontrado = gltf.scene.getObjectByName(nombre);
    if (!encontrado) throw new Error(`Falta el hueso ${nombre}`);
    return encontrado;
  };
  const pesas =
    ejercicio === "press"
      ? (["Left", "Right"] as const).map((lado) => {
          const pesa = mancuerna();
          escena.add(pesa);
          return {
            pesa,
            palma: [hueso(`${lado}HandMiddle1`), hueso(`${lado}HandMiddle3`), hueso(`${lado}HandRing1`), hueso(`${lado}HandRing3`)],
            eje: [hueso(`${lado}HandPinky1`), hueso(`${lado}HandIndex1`)] as const,
          };
        })
      : [];
  const a = new Vector3();
  const b = new Vector3();
  const EJE_X = new Vector3(1, 0, 0);
  const rotacion = new Quaternion();
  const llevarPesas = () => {
    for (const { pesa, palma, eje } of pesas) {
      pesa.position.set(0, 0, 0);
      for (const h of palma) pesa.position.addScaledVector(h.getWorldPosition(a), 1 / palma.length);
      eje[0].getWorldPosition(a);
      eje[1].getWorldPosition(b).sub(a).normalize();
      pesa.quaternion.copy(rotacion.setFromUnitVectors(EJE_X, b));
    }
  };

  // La escala va quieta detrás; la línea roja recorre el cuerpo al entrar y en cada toque.
  const { grupo: escala, cursor } = crearEscala(getComputedStyle(canvas).fontFamily);
  escala.position.set(1.02, 0, -0.45);
  const linea = new Mesh(
    new BoxGeometry(1.9, 0.004, 0.002),
    new MeshBasicMaterial({ color: ROJO, transparent: true, depthWrite: false, toneMapped: false }),
  );
  linea.position.z = -0.4;
  escena.add(escala, linea);
  let midiendo = 0;
  let primera = true;
  const medir = (dt: number) => {
    if (midiendo > 1) return;
    midiendo += dt / DURA_MEDICION;
    const t = Math.min(1, midiendo);
    const y = t * t * (3 - 2 * t) * TOPE_MEDICION;
    if (primera) medicion.frente.value = y + 0.08;
    else medicion.banda.value = y;
    linea.position.y = y;
    linea.material.opacity = Math.min(1, (1 - t) * 5) * 0.9;
    // Al terminar, el cursor queda en la altura del personaje.
    cursor.position.y = Math.min(y, 1.78);
    if (midiendo <= 1) return;
    primera = false;
    medicion.frente.value = 99;
    medicion.banda.value = -9;
  };

  const magnesia = crearMagnesia();
  escena.add(magnesia.grupo);

  const cadera = hueso("Hips");
  let porCaer = false;
  let saltando = false;
  let saltos = 0;
  let daVuelta = false;
  // El festejo abre con un salto con vuelta, sin que lo toquen.
  let paraSaltar = ejercicio === "festejo" ? 1.3 : Infinity;
  const saltar = () => {
    if (saltando) return;
    saltando = true;
    porCaer = true;
    saltos++;
    if (!primera) midiendo = 0;
    daVuelta = ejercicio === "festejo" ? saltos % 2 === 1 : ejercicio !== "flexiones" && saltos % 3 === 0;
    gracia.reset().play();
    rutina.crossFadeTo(gracia, 0.16, false);
  };

  mezcla.addEventListener("finished", () => {
    saltando = false;
    rutina.reset().play();
    gracia.crossFadeTo(rutina, 0.25, false);
  });

  return poner({
    cuadro(dt) {
      mezcla.update(dt);
      medir(dt);
      magnesia.mover(dt);
      if (porCaer && gracia.time / clipGracia.duration > AIRE[1]) {
        porCaer = false;
        magnesia.soplar();
      }
      paraSaltar -= dt;
      if (paraSaltar <= 0) {
        paraSaltar = Infinity;
        saltar();
      }
      if (saltando && daVuelta) {
        const t = Math.min(1, Math.max(0, (gracia.time / clipGracia.duration - AIRE[0]) / (AIRE[1] - AIRE[0])));
        plataforma.rotation.y += t * t * (3 - 2 * t) * Math.PI * 2;
      }
      plataforma.updateMatrixWorld(true);
      if (pesas.length) llevarPesas();
      // La cámara acompaña el salto a medias: se nota igual y la cabeza no tapa el saludo.
      const subida = saltando ? Math.max(0, cadera.getWorldPosition(a).y - CADERA_PARADO) : 0;
      camara.position.y = altura + SUBE + subida * 0.6;
    },
    tocar: saltar,
    alSalir: () => mezcla.stopAllAction(),
  });
}
