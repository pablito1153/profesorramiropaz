import {
  ACESFilmicToneMapping,
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  RingGeometry,
  Scene,
  ShadowMaterial,
  Sprite,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
  type MeshStandardMaterial,
  type Object3D,
  type Texture,
  BufferAttribute,
  BufferGeometry,
  Points,
  PointsMaterial,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** Lo que `Modelo3D` le pide a cualquier escena de una portada. */
export interface Escena3D {
  medir(ancho: number, alto: number): void;
  andar(si: boolean): void;
  girar(radianes: number): void;
  soltar(velocidad: number): void;
  /** Un toque, en coordenadas de -1 a 1 (y hacia arriba). */
  tocar(x: number, y: number): void;
  destruir(): void;
}

type Encuadre = {
  /** Ángulo de reposo, en radianes. */
  base: number;
  /** Altura a la que apunta la cámara y cuánto más arriba está. */
  altura: number;
  sube: number;
  /** Fija, o según la proporción del marco (ancho / alto). */
  distancia: number | ((aspecto: number) => number);
  /** Radio de la plataforma sobre la que se apoya el modelo. */
  disco?: number;
  /** Si gira sola, a cuántos radianes por segundo. Si no, vuelve a su ángulo un rato después de soltarla. */
  ronda?: number;
};

/** Las cuatro texturas de un modelo van aparte del GLB: adentro, la CSP no deja leerlas. */
export async function cargarTexturas<const N extends string>(nombres: readonly N[], ruta: (nombre: N) => string) {
  const cargador = new TextureLoader();
  const pares = await Promise.all(
    nombres.map(async (nombre) => {
      const textura = await cargador.loadAsync(ruta(nombre));
      textura.flipY = false;
      textura.anisotropy = 4;
      if (nombre === "color") textura.colorSpace = SRGBColorSpace;
      return [nombre, textura] as const;
    }),
  );
  return Object.fromEntries(pares) as Record<N, Texture>;
}

/** El rojo de la marca y el gris de la plataforma. */
export const ROJO = 0xe0283a;
const ACERO = 0x9aa5b5;

const liso = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });

/** El borde de la plataforma: tres arcos, que giran con el modelo y muestran que se puede girar. */
function aro(radio: number): Group {
  const grupo = new Group();
  const LUZ = 0.16;
  for (let i = 0; i < 3; i++) {
    const largo = (Math.PI * 2) / 3 - LUZ;
    const arco = new Mesh(new RingGeometry(radio * 0.955, radio, 64, 1, i * (largo + LUZ), largo), liso(i === 0 ? ROJO : ACERO, i === 0 ? 1 : 0.45));
    arco.rotation.x = -Math.PI / 2;
    arco.position.y = 0.004;
    grupo.add(arco);
  }
  return grupo;
}

/** Una pizca de polvo: un punto redondo de borde blando. */
function granos(cuantos: number, tamano: number, opacity: number) {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = 32;
  const pluma = lienzo.getContext("2d");
  if (pluma) {
    const luz = pluma.createRadialGradient(16, 16, 0, 16, 16, 16);
    luz.addColorStop(0, "#fff");
    luz.addColorStop(0.35, "rgb(255 255 255 / 55%)");
    luz.addColorStop(1, "rgb(255 255 255 / 0%)");
    pluma.fillStyle = luz;
    pluma.fillRect(0, 0, 32, 32);
  }
  const lugares = new BufferAttribute(new Float32Array(cuantos * 3), 3);
  const forma = new BufferGeometry().setAttribute("position", lugares);
  const material = new PointsMaterial({ map: new CanvasTexture(lienzo), color: 0xf3ece6, size: tamano, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const malla = new Points(forma, material);
  malla.frustumCulled = false;
  return { malla, lugares, material };
}

/**
 * Magnesia en el aire, la que se ponen en las manos para levantar: unas motas
 * que flotan alrededor y, con `soplar`, la nubecita que levanta al caer.
 */
export function crearMagnesia() {
  const grupo = new Group();
  const TECHO = 2.3;
  const motas = granos(60, 0.036, 0.8);
  const datos = Array.from({ length: motas.lugares.count }, (_, i) => ({
    angulo: i * 2.4,
    radio: 0.35 + Math.random() * 0.95,
    y: Math.random() * TECHO,
    sube: 0.02 + Math.random() * 0.045,
    fase: Math.random() * 6.28,
  }));
  const nube = granos(56, 0.15, 0);
  const vuelo = Array.from({ length: nube.lugares.count }, () => new Vector3());
  grupo.add(motas.malla, nube.malla);
  let hora = 0;
  let vida = 0;
  return {
    grupo,
    soplar() {
      vida = 1;
      vuelo.forEach((v, i) => {
        const a = (i / vuelo.length) * Math.PI * 2 + Math.random() * 0.3;
        nube.lugares.setXYZ(i, Math.cos(a) * 0.14, 0.02, Math.sin(a) * 0.14);
        const fuerza = 0.5 + Math.random() * 1.1;
        v.set(Math.cos(a) * fuerza, 0.12 + Math.random() * 0.45, Math.sin(a) * fuerza);
      });
    },
    mover(dt: number) {
      hora += dt;
      datos.forEach((d, i) => {
        d.y = (d.y + d.sube * dt) % TECHO;
        const a = d.angulo + hora * 0.035 + Math.sin(hora * 0.4 + d.fase) * 0.09;
        motas.lugares.setXYZ(i, Math.cos(a) * d.radio, d.y, Math.sin(a) * d.radio);
      });
      motas.lugares.needsUpdate = true;
      if (vida <= 0) return;
      vida = Math.max(0, vida - dt / 1.2);
      const freno = Math.exp(-3.4 * dt);
      vuelo.forEach((v, i) => {
        v.multiplyScalar(freno);
        nube.lugares.setXYZ(i, nube.lugares.getX(i) + v.x * dt, nube.lugares.getY(i) + v.y * dt, nube.lugares.getZ(i) + v.z * dt);
      });
      nube.lugares.needsUpdate = true;
      nube.material.opacity = vida * vida * 0.45;
    },
  };
}

/**
 * Hace que un material se revele por altura: lo que está por encima de `frente`
 * todavía no se ve, y el borde se enciende en rojo mientras sube.
 */
export function revelar(material: MeshStandardMaterial) {
  const frente = { value: -0.1 };
  material.onBeforeCompile = (programa) => {
    programa.uniforms.uFrente = frente;
    programa.vertexShader = programa.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vLugar;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvLugar = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    programa.fragmentShader = programa.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vLugar;
        uniform float uFrente;
        float grano(vec3 p) { return fract(sin(dot(floor(p * 90.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        float falta = uFrente - vLugar.y;
        if (falta < 0.16 * grano(vLugar)) discard;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.07, 0.11) * 1.6 * (1.0 - smoothstep(0.0, 0.2, falta));`,
      );
  };
  return frente;
}

/** Las luces, el piso, la cámara y el giro con inercia: lo mismo para todas las portadas en 3D. */
export function crearEstudio(canvas: HTMLCanvasElement, { base, altura, sube, distancia, disco, ronda = 0 }: Encuadre) {
  const render = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  render.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  render.toneMapping = ACESFilmicToneMapping;
  render.toneMappingExposure = 1.05;
  render.shadowMap.enabled = true;
  render.shadowMap.type = PCFShadowMap;

  const escena = new Scene();
  const entorno = new PMREMGenerator(render);
  escena.environment = entorno.fromScene(new RoomEnvironment(), 0.04).texture;
  escena.environmentIntensity = 0.34;
  entorno.dispose();
  const principal = new DirectionalLight(0xfff4ea, 3.1);
  principal.position.set(-1.6, 4.2, 2.6);
  principal.castShadow = true;
  principal.shadow.mapSize.set(1024, 1024);
  principal.shadow.radius = 6;
  principal.shadow.bias = -0.0006;
  principal.shadow.normalBias = 0.02;
  Object.assign(principal.shadow.camera, { left: -1.6, right: 1.6, top: 2, bottom: -1.6, near: 0.5, far: 9 });
  const contraluz = new DirectionalLight(0xcfe0ff, 4.2);
  contraluz.position.set(1.2, 2.8, -3);
  // El filo de luz del otro lado, que despega la silueta del fondo.
  const canto = new DirectionalLight(0xffffff, 1.6);
  canto.position.set(-3, 1.6, -2.2);
  escena.add(principal, contraluz, canto);

  const plataforma = new Group();
  const piso = new Mesh(new PlaneGeometry(6, 6), new ShadowMaterial({ opacity: 0.42 }));
  piso.rotation.x = -Math.PI / 2;
  piso.receiveShadow = true;
  escena.add(plataforma, piso);
  if (disco) plataforma.add(aro(disco));

  const camara = new PerspectiveCamera(26, 1, 0.1, 40);
  const ubicar = (aspecto: number) => {
    camara.position.set(0, altura + sube, typeof distancia === "number" ? distancia : distancia(aspecto));
    camara.lookAt(0, altura, 0);
  };
  ubicar(1);

  const rayo = new Raycaster();
  const punto = new Vector2();

  return {
    render,
    escena,
    plataforma,
    camara,
    principal,
    /** El primero de `objetos` que hay debajo del dedo. */
    apuntado(x: number, y: number, objetos: Object3D[]): Object3D | null {
      rayo.setFromCamera(punto.set(x, y), camara);
      return rayo.intersectObjects(objetos, false)[0]?.object ?? null;
    },
    /** Arranca la escena. `cuadro` corre en cada paso, con la plataforma ya girada. */
    poner({ cuadro, tocar, alSalir }: { cuadro(dt: number): void; tocar(x: number, y: number): void; alSalir?: () => void }): Escena3D {
      let angulo = base;
      let velocidad = ronda;
      let agarrado = false;
      let quieto = 0;
      let pedido = 0;
      let antes = 0;

      const dibujar = (dt: number) => {
        if (!agarrado) {
          angulo += velocidad * dt;
          velocidad = ronda + (velocidad - ronda) * Math.exp(-2.6 * dt);
          quieto += dt;
          // Un rato después de soltarlo vuelve solo a su lugar, por el camino más corto.
          if (!ronda && quieto > 2.5) {
            const falta = Math.atan2(Math.sin(base - angulo), Math.cos(base - angulo));
            angulo += falta * (1 - Math.exp(-2.2 * dt));
          }
        }
        plataforma.rotation.y = angulo;
        cuadro(dt);
        render.render(escena, camara);
      };
      const paso = (ahora: number) => {
        pedido = requestAnimationFrame(paso);
        dibujar(Math.min((ahora - antes) / 1000, 0.05));
        antes = ahora;
      };

      return {
        medir(ancho, alto) {
          if (!ancho || !alto) return;
          render.setSize(ancho, alto, false);
          camara.aspect = ancho / alto;
          ubicar(camara.aspect);
          camara.updateProjectionMatrix();
          dibujar(0);
        },
        andar(si) {
          cancelAnimationFrame(pedido);
          if (!si) return;
          antes = performance.now();
          pedido = requestAnimationFrame(paso);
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
        tocar,
        destruir() {
          cancelAnimationFrame(pedido);
          alSalir?.();
          escena.traverse((o) => {
            if (!(o instanceof Mesh || o instanceof Sprite || o instanceof Points)) return;
            o.geometry.dispose();
            for (const m of [o.material].flat()) {
              for (const valor of Object.values(m)) if ((valor as Texture | null)?.isTexture) (valor as Texture).dispose();
              m.dispose();
            }
          });
          escena.environment?.dispose();
          render.dispose();
          // Safari admite pocos contextos a la vez: se devuelve al salir de la pantalla.
          render.forceContextLoss();
        },
      };
    },
  };
}
