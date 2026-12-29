import {
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  type BufferGeometry,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ROJO, crearEstudio, type Escena3D } from "./estudio";

/** Medio largo del agarre: de ahí para afuera van los discos. */
const AGARRE = 0.46;
const TOPE = 0.05;
const RADIO = 0.5;
/** La altura del eje cuando descansa en el soporte. */
const EJE = 0.62;
/** Desde qué distancia entra un disco. */
const LEJOS = 0.75;

type Pesas = {
  /** Días entrenados y días de la semana: un disco por lado para cada uno. */
  hechos: number;
  total: number;
  /** Cuántos de los hechos entran a la vista (los últimos); los demás ya están puestos. */
  entran: number;
  /** Cuándo entra el primero, en segundos, y si el último golpea fuerte. */
  espera: number;
  conGolpe?: boolean;
  /** Lo que llevan escrito arriba los discos, en mayúsculas. */
  nombre: string;
  alCompletar?: () => void;
};

/** Un grano finito para que la goma no parezca plástico. */
function grano(): DataTexture {
  const lado = 128;
  const datos = new Uint8Array(lado * lado * 4);
  let n = 7;
  for (let i = 0; i < datos.length; i += 4) {
    n = (Math.imul(n, 1103515245) + 12345) >>> 0;
    datos.fill(110 + ((n >>> 16) % 90), i, i + 3);
    datos[i + 3] = 255;
  }
  const textura = new DataTexture(datos, lado, lado);
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.repeat.set(14, 6);
  textura.needsUpdate = true;
  return textura;
}

function lienzoDe(lado: number, dibujar: (pluma: CanvasRenderingContext2D) => void): CanvasTexture {
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = lado;
  const pluma = lienzo.getContext("2d");
  if (pluma) dibujar(pluma);
  return new CanvasTexture(lienzo);
}

/** Los rombos del agarre. */
function moleteado(): CanvasTexture {
  const textura = lienzoDe(64, (p) => {
    p.fillStyle = "#fff";
    p.fillRect(0, 0, 64, 64);
    p.strokeStyle = "#000";
    p.lineWidth = 9;
    for (const x of [-64, 0, 64]) {
      p.beginPath();
      p.moveTo(x, 0);
      p.lineTo(x + 64, 64);
      p.moveTo(x + 64, 0);
      p.lineTo(x, 64);
      p.stroke();
    }
  });
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.repeat.set(9, 34);
  textura.anisotropy = 4;
  return textura;
}

/** Lo que va escrito en la cara del disco, en arco: el nombre arriba, achicado si llega a la altura de la barra (que le taparía las puntas). */
function letras(familia: string, nombre: string): CanvasTexture {
  const textura = lienzoDe(1024, (p) => {
    p.translate(512, 512);
    p.fillStyle = "#f4f1ee";
    p.textAlign = "center";
    p.textBaseline = "middle";
    const arco = (texto: string, abajo: boolean) => {
      const radio = 398;
      const medir = (cuerpo: number) => {
        p.font = `700 ${cuerpo}px ${familia}`;
        return [...texto].map((l) => p.measureText(l).width + cuerpo * 0.09);
      };
      const largo = medir(122).reduce((a, b) => a + b, 0);
      const anchos = medir(122 * Math.min(1, (radio * Math.PI * 0.82) / largo));
      let angulo = -anchos.reduce((a, b) => a + b, 0) / radio / 2;
      [...texto].forEach((letra, i) => {
        angulo += anchos[i] / radio / 2;
        p.save();
        p.rotate(abajo ? -angulo : angulo);
        p.translate(0, abajo ? radio : -radio);
        p.fillText(letra, 0, 0);
        p.restore();
        angulo += anchos[i] / radio / 2;
      });
    };
    arco(nombre, false);
    arco("ENTRENAMIENTO", true);
  });
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = 8;
  return textura;
}

/** El perfil de un disco de goma: borde redondeado, cara hundida y centro en relieve. */
function perfilDisco(grueso: number): LatheGeometry {
  const h = grueso / 2;
  const cara: [number, number][] = [
    [0.105, h * 0.86],
    [0.16, h * 0.86],
    [0.172, h * 0.8],
    [0.186, h * 0.5],
    [0.196, h * 0.44],
    [0.4, h * 0.44],
    [0.408, h * 0.5],
    [0.422, h * 0.92],
    [0.434, h],
    [0.474, h],
    [0.492, h * 0.84],
    [RADIO, h * 0.56],
  ];
  // De abajo para arriba: al revés, las caras quedan mirando para adentro y el disco se ve hueco.
  const puntos = [...cara.map(([r, y]) => [r, -y]), ...[...cara].reverse()].map(([r, y]) => new Vector2(r, y));
  return new LatheGeometry(puntos, 96);
}

/**
 * La barra de la semana: un disco por lado por cada entrenamiento hecho y el
 * lugar marcado de los que faltan. Al tocarla se levanta del soporte y cae.
 */
export async function crearPesas(
  canvas: HTMLCanvasElement,
  { hechos, total, entran, espera, conGolpe = false, nombre, alCompletar }: Pesas,
): Promise<Escena3D> {
  const familia = getComputedStyle(canvas).fontFamily;
  await document.fonts.load(`700 122px ${familia}`, nombre).catch(() => []);

  const grueso = Math.min(0.13, 0.5 / total);
  const manga = total * grueso + 0.14;
  const medio = AGARRE + TOPE + manga;
  const { plataforma, principal, poner } = crearEstudio(canvas, {
    base: -0.72,
    // Apunta arriba del eje: queda aire para el saludo y para el salto.
    altura: 0.84,
    sube: 0.95,
    // Que entre toda la barra, sea cual sea la forma del marco.
    distancia: (aspecto) => Math.max(4.1, (medio * 1.72 + 0.85) / (0.462 * aspecto)),
    nitidez: 3,
  });
  Object.assign(principal.shadow.camera, { left: -2, right: 2.4, bottom: -2 });

  const acero = new MeshStandardMaterial({ color: 0xc9ced6, metalness: 1, roughness: 0.26, envMapIntensity: 2.6 });
  const agarre = new MeshStandardMaterial({
    color: 0xaab0b9,
    metalness: 1,
    roughness: 0.42,
    envMapIntensity: 2.4,
    bumpMap: moleteado(),
    bumpScale: 1.2,
  });
  const pintura = new MeshStandardMaterial({ color: 0x161c27, metalness: 0.35, roughness: 0.5, envMapIntensity: 1.4 });
  const goma = new MeshStandardMaterial({ color: 0x9c0e1b, roughness: 0.6, bumpMap: grano(), bumpScale: 0.5, envMapIntensity: 1.1 });
  const escrito = new MeshStandardMaterial({
    map: letras(familia, nombre),
    transparent: true,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });

  const pieza = (forma: BufferGeometry, material: Material, x = 0, y = 0, z = 0) => {
    const malla = new Mesh(forma, material);
    malla.position.set(x, y, z);
    malla.castShadow = malla.receiveShadow = true;
    return malla;
  };
  const cilindro = (radio: number, largo: number, x: number, material: Material) =>
    pieza(new CylinderGeometry(radio, radio, largo, 48).rotateZ(Math.PI / 2), material, x);

  const barra = new Group();
  barra.add(cilindro(0.031, AGARRE * 2, 0, agarre));
  for (const lado of [-1, 1]) {
    barra.add(
      cilindro(0.088, TOPE, lado * (AGARRE + TOPE / 2), acero),
      cilindro(0.052, manga, lado * (AGARRE + TOPE + manga / 2), acero),
      cilindro(0.04, 0.012, lado * (medio + 0.006), pintura),
    );
  }
  plataforma.add(barra);

  // El soporte: dos patas con su horquilla y un travesaño.
  const apoyo = AGARRE * 0.62;
  for (const lado of [-1, 1]) {
    const x = lado * apoyo;
    plataforma.add(
      pieza(new RoundedBoxGeometry(0.07, 0.05, 0.62, 3, 0.015), pintura, x, 0.025),
      pieza(new RoundedBoxGeometry(0.06, EJE - 0.06, 0.07, 3, 0.012), pintura, x, (EJE - 0.06) / 2),
      pieza(new RoundedBoxGeometry(0.06, 0.12, 0.022, 3, 0.008), pintura, x, EJE - 0.03, 0.046),
      pieza(new RoundedBoxGeometry(0.06, 0.12, 0.022, 3, 0.008), pintura, x, EJE - 0.03, -0.046),
    );
  }
  plataforma.add(pieza(new RoundedBoxGeometry(apoyo * 2, 0.045, 0.045, 3, 0.012), pintura, 0, 0.16));

  const formaGoma = perfilDisco(grueso * 0.95);
  const formaCentro = new CylinderGeometry(0.108, 0.108, grueso * 0.9, 48);
  const formaCara = new RingGeometry(0.2, 0.398, 96);
  const lugarDe = (i: number) => AGARRE + TOPE + grueso * (i + 0.5);
  const discos = Array.from({ length: hechos }, (_, i) => {
    const turno = i - (hechos - entran);
    const lados = [-1, 1].map((lado) => {
      const disco = new Group();
      const cuerpo = new Group();
      cuerpo.rotation.z = Math.PI / 2;
      cuerpo.add(pieza(formaGoma, goma), pieza(formaCentro, acero));
      disco.add(cuerpo);
      for (const cara of [-1, 1]) {
        const texto = new Mesh(formaCara, escrito);
        texto.receiveShadow = true;
        texto.rotation.y = (cara * Math.PI) / 2;
        texto.position.x = cara * grueso * 0.95 * 0.225;
        disco.add(texto);
      }
      // Cada disco quedó puesto en otra posición, como en el gimnasio.
      disco.rotation.x = (i === hechos - 1 ? 0.12 : i * 1.9) * lado;
      barra.add(disco);
      return { lado, disco };
    });
    return { lados, lugar: lugarDe(i), falta: turno < 0 ? 0 : LEJOS, ritmo: 0, nace: turno < 0 ? 0 : espera + turno * 0.17, puesto: turno < 0 };
  });

  // Los que faltan: el contorno del disco en su lugar. El próximo late en rojo.
  const vacios = Array.from({ length: total - hechos }, (_, i) => {
    const material = new MeshBasicMaterial({ color: i ? 0x9fb0c8 : ROJO, transparent: true, opacity: 0, depthWrite: false });
    for (const lado of [-1, 1]) {
      const aro = new Mesh(new TorusGeometry(RADIO - 0.012, 0.0055, 10, 96), material);
      aro.rotation.y = Math.PI / 2;
      aro.position.x = lado * lugarDe(hechos + i);
      barra.add(aro);
    }
    return material;
  });

  let reloj = 0;
  let alto = 0;
  let subiendo = 0;
  let ladeo = 0;
  let balanceo = 0;
  let vuelta = 0;
  let meta = 0;
  let avisado = entran === 0;
  let golpes = 0;

  const saltar = (fuerza: number) => {
    subiendo = fuerza;
    meta += Math.PI * 2;
    golpes++;
    balanceo += (golpes % 2 ? 1 : -1) * 0.5;
  };

  return poner({
    cuadro(dt) {
      reloj += dt;
      discos.forEach((d, i) => {
        if (reloj >= d.nace && (d.falta > 0 || d.ritmo !== 0)) {
          d.ritmo += 7.5 * dt;
          d.falta -= d.ritmo * dt;
          if (d.falta <= 0) {
            d.falta = 0;
            const fuerza = d.ritmo;
            // Rebota apenas contra el de al lado y se queda.
            d.ritmo = fuerza > 0.5 ? -fuerza * 0.2 : 0;
            if (!d.puesto) {
              d.puesto = true;
              balanceo += (i % 2 ? 1 : -1) * 0.22;
              if (i === hechos - 1) {
                if (conGolpe) saltar(1.75);
                if (!avisado) alCompletar?.();
                avisado = true;
              }
            }
          }
        }
        const aparece = Math.min(1, Math.max(0, d.puesto ? 1 : (reloj - d.nace) / 0.16));
        for (const { lado, disco } of d.lados) {
          disco.position.x = lado * (d.lugar + d.falta);
          disco.scale.setScalar(Math.max(0.001, aparece));
        }
      });
      vacios.forEach((material, i) => {
        const entra = Math.min(1, Math.max(0, (reloj - 0.5) * 1.6));
        material.opacity = entra * (i ? 0.3 : 0.62 + 0.3 * Math.sin(reloj * 2.6));
      });

      if (alto > 0 || subiendo > 0) {
        subiendo -= 9.2 * dt;
        alto += subiendo * dt;
        if (alto <= 0) {
          alto = 0;
          const fuerza = -subiendo;
          subiendo = fuerza > 0.45 ? fuerza * 0.26 : 0;
          balanceo += (golpes % 2 ? -1 : 1) * fuerza * 0.16;
          // Los discos se corren un pelo con el golpe y vuelven.
          discos.forEach((d, i) => (d.ritmo = -fuerza * 0.05 * (i + 1)));
        }
      }
      balanceo += (-150 * ladeo - 11 * balanceo) * dt;
      ladeo += balanceo * dt;
      vuelta += (meta - vuelta) * (1 - Math.exp(-4.2 * dt));
      barra.position.y = EJE + 0.031 + alto;
      barra.rotation.set(vuelta, 0, ladeo);
    },
    tocar() {
      if (alto > 0.02) return;
      saltar(2.15);
    },
  });
}
