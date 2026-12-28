import { Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { cargarTexturas, crearEstudio, type Escena3D } from "./estudio";

/** Los archivos se guardan un año en el celular (next.config.ts): si cambian, subir este número. */
const VERSION = 1;
const archivo = (nombre: string) => `/bowl/${nombre}?v=${VERSION}`;

/** El modelo está en metros (el bowl mide 31 cm): acá se agranda. */
const ESCALA = 4.9;
/** Cuánto antes de que salten las frutas baja el bowl a tomar impulso, en segundos. */
const IMPULSO = 0.1;

type Fruta = {
  malla: Mesh;
  lugar: Vector3;
  pose: Quaternion;
  /** Segundos desde que salió; negativo mientras espera y null si está apoyada. */
  t: number | null;
  alto: number;
  dura: number;
  eje: Vector3;
  vueltas: number;
};

/** El bowl con frutas de Nutrición: gira despacio y, al tocarlo, las frutas saltan como en un salteado y caen cada una en su lugar. */
export async function crearBowl(canvas: HTMLCanvasElement): Promise<Escena3D> {
  const [gltf, texturas] = await Promise.all([
    new GLTFLoader().loadAsync(archivo("modelo.glb")),
    cargarTexturas(["color", "normal", "rugosidad"], (nombre) => archivo(`${nombre}.webp`)),
  ]);
  const { plataforma, camara, apuntado, poner } = crearEstudio(canvas, {
    base: 0.5,
    altura: 0.5,
    sube: 1.75,
    distancia: 4,
    ronda: 0.22,
    disco: 0.98,
  });

  const material = new MeshStandardMaterial({
    map: texturas.color,
    normalMap: texturas.normal,
    roughnessMap: texturas.rugosidad,
    roughness: 0.85,
    metalness: 0,
  });
  // La madera, más cálida y sin brillo: el reflejo del estudio la lavaba.
  const madera = material.clone();
  madera.color.set(0xe0b48a);
  madera.roughness = 1.25;
  madera.envMapIntensity = 0.45;
  const todo = new Group();
  todo.scale.setScalar(ESCALA);
  const frutas: Fruta[] = [];
  gltf.scene.updateMatrixWorld(true);
  for (const malla of [...gltf.scene.children]) {
    if (!(malla instanceof Mesh)) continue;
    const esFruta = malla.name.startsWith("fruta");
    malla.material = esFruta ? material : madera;
    malla.castShadow = true;
    malla.receiveShadow = true;
    todo.add(malla);
    if (!esFruta) continue;
    frutas.push({
      malla,
      lugar: malla.position.clone(),
      pose: malla.quaternion.clone(),
      t: null,
      alto: 0,
      dura: 0,
      eje: new Vector3(),
      vueltas: 1,
    });
  }
  plataforma.add(todo);

  const mallas = frutas.map((f) => f.malla);
  const giro = new Quaternion();
  const alturaCamara = camara.position.y;
  let hundido = 0;
  let empuje = 0;
  let ladeo = 0;
  let balanceo = 0;
  let toques = 0;

  return poner({
    cuadro(dt) {
      // El bowl es un resorte: baja a tomar impulso, sube y se acomoda.
      empuje += (-190 * hundido - 15 * empuje) * dt;
      hundido += empuje * dt;
      balanceo += (-120 * ladeo - 9 * balanceo) * dt;
      ladeo += balanceo * dt;
      todo.position.y = Math.max(-0.05, hundido) + 0.05;
      todo.rotation.set(ladeo * 0.6, 0, ladeo);

      let arriba = 0;
      for (const f of frutas) {
        if (f.t === null) continue;
        f.t += dt;
        const s = Math.min(1, Math.max(0, f.t / f.dura));
        const vuelo = 4 * s * (1 - s);
        // Se abren apenas en el aire, así no se atraviesan.
        f.malla.position.copy(f.lugar).multiplyScalar(1 + vuelo * 0.22);
        f.malla.position.y = f.lugar.y + vuelo * f.alto;
        f.malla.quaternion.copy(giro.setFromAxisAngle(f.eje, s * f.vueltas * Math.PI * 2)).multiply(f.pose);
        arriba = Math.max(arriba, vuelo * f.alto);
        if (s < 1) continue;
        f.malla.position.copy(f.lugar);
        f.malla.quaternion.copy(f.pose);
        f.t = null;
        empuje -= 0.12;
        balanceo += f.lugar.x * 1.6;
      }
      camara.position.y = alturaCamara + arriba * ESCALA * 0.3;
    },
    tocar(x, y) {
      if (frutas.some((f) => f.t !== null)) return;
      toques++;
      empuje = -0.9;
      const elegida = apuntado(x, y, mallas);
      frutas.forEach((f, i) => {
        // Alturas y giros distintos en cada toque, sin azar: siempre caen bien.
        const suerte = ((i * 7 + toques * 5) % 9) / 8;
        f.alto = f.malla === elegida ? 0.2 : 0.085 + suerte * 0.075;
        f.dura = 2.05 * Math.sqrt(f.alto);
        f.t = -IMPULSO - suerte * 0.07;
        f.eje.set(Math.cos(i * 2.4 + toques), 0.35, Math.sin(i * 2.4 + toques)).normalize();
        f.vueltas = f.malla === elegida ? 2 : i % 2 ? 1 : -1;
      });
    },
  });
}
