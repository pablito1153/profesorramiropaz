import { Group, Mesh, MeshPhysicalMaterial, Quaternion, Vector2, Vector3, type MeshPhysicalMaterialParameters } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { cargarTexturas, crearEstudio, type Escena3D } from "./estudio";

/** Los archivos se guardan un año en el celular (next.config.ts): si cambian, subir este número. */
const VERSION = 2;
const archivo = (nombre: string) => `/bowl/${nombre}?v=${VERSION}`;

/** El modelo está en metros (el bowl mide 30 cm): acá se agranda. */
const ESCALA = 5.4;
/** Cuánto antes de que salten las frutas baja el bowl a tomar impulso, en segundos. */
const IMPULSO = 0.1;

/** La piel de cada pieza: el nombre es el del modelo. Lo que no figura va mate. */
const PIEL: Record<string, MeshPhysicalMaterialParameters> = {
  bowl: { roughness: 1.15, envMapIntensity: 0.6, normalScale: new Vector2(0.55, 0.55) },
  food_apple_01: { roughness: 0.8, clearcoat: 0.55, clearcoatRoughness: 0.22 },
  food_pomegranate_01: { roughness: 0.85, clearcoat: 0.3, clearcoatRoughness: 0.35 },
  food_lime_01: { roughness: 0.75, clearcoat: 0.25, clearcoatRoughness: 0.35 },
  lemon: { roughness: 0.75, clearcoat: 0.2, clearcoatRoughness: 0.4 },
  food_pears_asian_01: { roughness: 0.85, clearcoat: 0.2, clearcoatRoughness: 0.4 },
};

/** Cuánta luz le llega a cada punto entre las demás piezas (viene calculado en el modelo). Al saltar, la fruta queda a plena luz. */
function conSombraDeContacto(material: MeshPhysicalMaterial) {
  const enElAire = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.enElAire = enElAire;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float _ao;\nvarying float vContacto;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvContacto = _ao;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float enElAire;\nvarying float vContacto;")
      .replace(
        "#include <aomap_fragment>",
        `float contacto = mix(vContacto, 1.0, enElAire);
        reflectedLight.indirectDiffuse *= contacto;
        reflectedLight.indirectSpecular *= contacto * contacto;
        reflectedLight.directDiffuse *= mix(0.45, 1.0, contacto);
        reflectedLight.directSpecular *= contacto;`,
      );
  };
  material.customProgramCacheKey = () => "contacto";
  return enElAire;
}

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
  enElAire: { value: number };
};

/** El bowl con frutas de Nutrición: gira despacio y, al tocarlo, las frutas saltan como en un salteado y caen cada una en su lugar. */
export async function crearBowl(canvas: HTMLCanvasElement): Promise<Escena3D> {
  const [gltf, texturas] = await Promise.all([
    new GLTFLoader().loadAsync(archivo("modelo.glb")),
    cargarTexturas(["color", "normal", "rugosidad"], (nombre) => archivo(`${nombre}.webp`)),
  ]);
  const { plataforma, camara, principal, apuntado, poner } = crearEstudio(canvas, {
    base: 0.5,
    altura: 0.5,
    sube: 1.75,
    distancia: 4,
    ronda: 0.22,
    nitidez: 3,
  });
  // La sombra de las frutas en el aire cae lejos: que no se corte.
  Object.assign(principal.shadow.camera, { left: -2, right: 2.4, bottom: -2 });

  const todo = new Group();
  todo.scale.setScalar(ESCALA);
  const frutas: Fruta[] = [];
  gltf.scene.updateMatrixWorld(true);
  for (const malla of [...gltf.scene.children]) {
    if (!(malla instanceof Mesh)) continue;
    const esFruta = malla.name.startsWith("fruta");
    const material = new MeshPhysicalMaterial({
      map: texturas.color,
      normalMap: texturas.normal,
      roughnessMap: texturas.rugosidad,
      ...PIEL[malla.name.replace(/^fruta-\d+-/, "")],
    });
    malla.material = material;
    const enElAire = conSombraDeContacto(material);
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
      enElAire,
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
        f.enElAire.value = Math.min(1, vuelo * 1.6);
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
