import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Group,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Sprite,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderer,
  type Object3D,
  type Texture,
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
  /** Si gira sola, a cuántos radianes por segundo. Si no, vuelve a su ángulo un rato después de soltarla. */
  ronda?: number;
  /** Hasta cuántos puntos por píxel se dibuja en pantallas densas. */
  nitidez?: number;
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

/** El rojo de la marca. */
export const ROJO = 0xe0283a;

/** Las luces, el piso, la cámara y el giro con inercia: lo mismo para todas las portadas en 3D. */
export function crearEstudio(canvas: HTMLCanvasElement, { base, altura, sube, distancia, ronda = 0, nitidez = 2 }: Encuadre) {
  const render = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  render.setPixelRatio(Math.min(window.devicePixelRatio, nitidez));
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
            if (!(o instanceof Mesh || o instanceof Sprite)) return;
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
