import {
  AnimationClip,
  AnimationMixer,
  CylinderGeometry,
  DirectionalLight,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Scene,
  ShadowMaterial,
  SkinnedMesh,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import type { Ejercicio } from "@/lib/personaje";

/** Los archivos se guardan un año en el celular (next.config.ts): si cambian, subir este número. */
const VERSION = 6;
const archivo = (nombre: string) => `/personaje/${nombre}?v=${VERSION}`;

/**
 * `giro` en grados, `altura` a la que apunta la cámara, `adelante`, lo que se
 * corre para girar sobre su centro, y `arranque`, la parte del movimiento (0 a 1)
 * en la que empieza. Las imágenes quietas de `public/personaje/` son ese primer
 * cuadro: si algo de esto cambia, hay que sacarlas de nuevo.
 */
const ENCUADRE: Record<
  Ejercicio,
  { giro: number; altura: number; distancia: number; adelante: number; arranque: number }
> = {
  correr: { giro: 52, altura: 1.02, distancia: 4.95, adelante: 0, arranque: 0 },
  sentadillas: { giro: 48, altura: 0.97, distancia: 5.1, adelante: 0, arranque: 0.36 },
  saltos: { giro: 24, altura: 1.08, distancia: 5.2, adelante: 0, arranque: 0.4 },
  flexiones: { giro: 58, altura: 0.72, distancia: 4.7, adelante: 0.18, arranque: 0 },
  estocadas: { giro: 55, altura: 0.93, distancia: 5.25, adelante: 0.15, arranque: 0.2 },
  press: { giro: 28, altura: 1.08, distancia: 5.2, adelante: 0, arranque: 0.36 },
};

const RAD = Math.PI / 180;
/** Altura de la cadera cuando está parado, en metros. */
const CADERA_PARADO = 0.97;
/** Entre qué momentos del salto está en el aire: ahí entra la vuelta entera. */
const AIRE = [0.33, 0.72] as const;

export interface EscenaPersonaje {
  medir(lado: number): void;
  andar(si: boolean): void;
  girar(radianes: number): void;
  soltar(velocidad: number): void;
  reaccionar(): void;
  destruir(): void;
}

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

export async function crearEscena(canvas: HTMLCanvasElement, ejercicio: Ejercicio): Promise<EscenaPersonaje> {
  const render = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  render.shadowMap.enabled = true;
  render.shadowMap.type = PCFShadowMap;

  const texturas = new TextureLoader();
  const textura = async (nombre: string) => {
    const t = await texturas.loadAsync(archivo(nombre));
    t.flipY = false;
    t.anisotropy = 4;
    return t;
  };
  const [gltf, map, normalMap, roughnessMap] = await Promise.all([
    new GLTFLoader().loadAsync(archivo("modelo.glb")),
    textura("color.webp"),
    textura("normal.webp"),
    textura("rugosidad.webp"),
  ]);
  map.colorSpace = SRGBColorSpace;

  const escena = new Scene();
  const entorno = new PMREMGenerator(render);
  escena.environment = entorno.fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.55;
  entorno.dispose();
  const principal = new DirectionalLight(0xffffff, 2.2);
  principal.position.set(-1.6, 4.2, 2.6);
  principal.castShadow = true;
  principal.shadow.mapSize.set(1024, 1024);
  principal.shadow.radius = 6;
  principal.shadow.bias = -0.0006;
  principal.shadow.normalBias = 0.02;
  Object.assign(principal.shadow.camera, { left: -1.6, right: 1.6, top: 2, bottom: -1.6, near: 0.5, far: 9 });
  const contraluz = new DirectionalLight(0xbcd6ff, 1.9);
  contraluz.position.set(1.2, 2.8, -3);
  escena.add(principal, contraluz);

  const material = new MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: 1, metalness: 0 });
  gltf.scene.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    o.material = material;
    o.frustumCulled = false;
    o.castShadow = true;
  });
  const { giro, altura, distancia, adelante, arranque } = ENCUADRE[ejercicio];
  gltf.scene.position.z = -adelante;
  const plataforma = new Group();
  plataforma.add(gltf.scene);
  const piso = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: 0.42 }));
  piso.rotation.x = -Math.PI / 2;
  piso.receiveShadow = true;
  escena.add(plataforma, piso);

  const camara = new PerspectiveCamera(26, 1, 0.1, 20);
  camara.position.set(0, altura + 0.42, distancia);
  camara.lookAt(0, altura, 0);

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

  const cadera = hueso("Hips");
  const base = giro * RAD;
  let angulo = base;
  let velocidad = 0;
  let agarrado = false;
  let quieto = 0;
  let saltando = false;
  let saltos = 0;
  let cuadro = 0;
  let antes = 0;

  mezcla.addEventListener("finished", () => {
    saltando = false;
    rutina.reset().play();
    gracia.crossFadeTo(rutina, 0.25, false);
  });

  const dibujar = (dt: number) => {
    mezcla.update(dt);
    if (!agarrado) {
      angulo += velocidad * dt;
      velocidad *= Math.exp(-2.6 * dt);
      quieto += dt;
      // Un rato después de soltarlo vuelve solo a su lugar, por el camino más corto.
      if (quieto > 2.5) {
        const falta = Math.atan2(Math.sin(base - angulo), Math.cos(base - angulo));
        angulo += falta * (1 - Math.exp(-2.2 * dt));
      }
    }
    let vuelta = 0;
    if (saltando && ejercicio !== "flexiones" && saltos % 3 === 0) {
      const t = Math.min(1, Math.max(0, (gracia.time / clipGracia.duration - AIRE[0]) / (AIRE[1] - AIRE[0])));
      vuelta = t * t * (3 - 2 * t) * Math.PI * 2;
    }
    plataforma.rotation.y = angulo + vuelta;
    plataforma.updateMatrixWorld(true);
    if (pesas.length) llevarPesas();
    // La cámara acompaña el salto a medias: se nota igual y la cabeza no tapa el saludo.
    const subida = saltando ? Math.max(0, cadera.getWorldPosition(a).y - CADERA_PARADO) : 0;
    camara.position.y = altura + 0.42 + subida * 0.6;
    render.render(escena, camara);
  };
  const paso = (ahora: number) => {
    cuadro = requestAnimationFrame(paso);
    dibujar(Math.min((ahora - antes) / 1000, 0.05));
    antes = ahora;
  };

  return {
    medir(lado) {
      render.setSize(lado, lado, false);
      dibujar(0);
    },
    andar(si) {
      cancelAnimationFrame(cuadro);
      if (!si) return;
      antes = performance.now();
      cuadro = requestAnimationFrame(paso);
    },
    girar(radianes) {
      agarrado = true;
      velocidad = 0;
      angulo += radianes;
    },
    soltar(v) {
      agarrado = false;
      quieto = 0;
      velocidad = Math.max(-14, Math.min(14, v));
    },
    reaccionar() {
      if (saltando) return;
      saltando = true;
      saltos++;
      gracia.reset().play();
      rutina.crossFadeTo(gracia, 0.16, false);
    },
    destruir() {
      cancelAnimationFrame(cuadro);
      mezcla.stopAllAction();
      escena.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat()) m.dispose();
      });
      for (const t of [map, normalMap, roughnessMap]) t.dispose();
      escena.environment?.dispose();
      render.dispose();
      // Safari admite pocos contextos a la vez: se devuelve al salir de la pantalla.
      render.forceContextLoss();
    },
  };
}
