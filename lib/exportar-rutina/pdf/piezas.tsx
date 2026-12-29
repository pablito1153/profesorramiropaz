/* eslint-disable jsx-a11y/alt-text -- el <Image> de @react-pdf/renderer dibuja en el PDF, no es un <img> de HTML */
import { Image, Path, Rect, Svg, Text, View } from "@react-pdf/renderer";
import type { BloqueDoc, EjercicioDoc, MinutoEmom, PasoDoc } from "../modelo";
import { CRIMSON, FILETE, GRIS, TINTA, TINTA_SUAVE, colorBloquePapel, type Tema } from "./paleta";
import { matrizQr } from "./recursos";

/** Lo que comparten todas las piezas: tema, fotos ya descargadas y opciones. */
export type Ctx = {
  t: Tema;
  fotos: Map<string, Buffer>;
  anotar: boolean;
  logo: Buffer;
};

const DISPLAY = "Bebas Neue";
const TEXTO = "Inter";

// ---------------------------------------------------------------------------
// Marca: encabezado y pie fijos
// ---------------------------------------------------------------------------

export function EncabezadoFijo({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  return (
    <View
      fixed
      style={{ position: "absolute", top: 20, left: t.margen, right: t.margen, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}
    >
      <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: 7.5, letterSpacing: 2.2, color: GRIS }}>PROFESOR RAMIRO PAZ</Text>
      <Image src={{ data: ctx.logo, format: "png" }} style={{ width: 20 }} />
    </View>
  );
}

export function PieFijo({ ctx, alumno, dia }: { ctx: Ctx; alumno: string; dia: string | null }) {
  const { t } = ctx;
  const texto = { fontFamily: TEXTO, fontWeight: 500 as const, fontSize: t.estilo === "lectura-facil" ? 10 : 8, color: GRIS };
  return (
    <View
      fixed
      style={{ position: "absolute", bottom: 20, left: t.margen, right: t.margen, flexDirection: "row", justifyContent: "space-between", borderTopWidth: 0.6, borderTopColor: FILETE, paddingTop: 6 }}
    >
      <Text style={texto}>{dia ? `${alumno}  ·  ${dia}` : alumno}</Text>
      <Text style={texto} render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Cosas chicas
// ---------------------------------------------------------------------------

export function Qr({ url, lado }: { url: string; lado: number }) {
  const m = matrizQr(url);
  const n = m.length;
  const quiet = 2; // zona de silencio en módulos
  const total = n + quiet * 2;
  const rects: React.ReactElement[] = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) rects.push(<Rect key={`${x}-${y}`} x={x + quiet} y={y + quiet} width={1.02} height={1.02} fill={TINTA} />);
    }
  }
  return (
    <Svg width={lado} height={lado} viewBox={`0 0 ${total} ${total}`}>
      <Rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {rects}
    </Svg>
  );
}

/** Casillero para escribir a mano: contorno fino, sin relleno, con la unidad en un rincón. */
function Casillero({ ctx, unidad, ancho }: { ctx: Ctx; unidad: string; ancho?: number }) {
  const { casillero } = ctx.t;
  return (
    <View
      style={{
        width: ancho ?? casillero.ancho,
        height: casillero.alto,
        borderWidth: 0.9,
        borderColor: TINTA_SUAVE,
        borderRadius: 3,
        justifyContent: "flex-end",
        alignItems: "flex-end",
        paddingRight: 3,
        paddingBottom: 1.5,
      }}
    >
      <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: casillero.texto, color: GRIS }}>{unidad}</Text>
    </View>
  );
}

/** Una fila de series para anotar. Con muchas series se acomodan en varias filas, sin achicar los casilleros. */
function Anotar({ e, ctx }: { e: EjercicioDoc; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  const unidadMedida = e.anotarMedida === "tiempo" ? "tiempo" : "reps";
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: facil ? 12 : 7, columnGap: facil ? 18 : 12, rowGap: facil ? 10 : 6 }}>
      {Array.from({ length: e.seriesParaAnotar }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", columnGap: 4 }}>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.casillero.texto + (facil ? 1 : 0.5), color: TINTA, width: facil ? 24 : 16 }}>
            {e.bajadasParaAnotar > 0
              ? `${Math.floor(i / e.bajadasParaAnotar) + 1}.${(i % e.bajadasParaAnotar) + 1}`
              : facil
                ? `${i + 1}ª`
                : `S${i + 1}`}
          </Text>
          {e.anotarPeso ? <Casillero ctx={ctx} unidad="kg" /> : null}
          <Casillero ctx={ctx} unidad={unidadMedida} />
        </View>
      ))}
    </View>
  );
}

function NotaDelProfe({ texto, ctx }: { texto: string; ctx: Ctx }) {
  const { t } = ctx;
  return (
    <View style={{ marginTop: 6, borderLeftWidth: 2, borderLeftColor: CRIMSON, paddingLeft: 8 }}>
      <Text style={{ fontFamily: TEXTO, fontStyle: "italic", fontSize: t.nota, lineHeight: 1.42, color: TINTA }}>{texto}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Tarjeta de ejercicio (bloque normal y grupos)
// ---------------------------------------------------------------------------

/**
 * Un elemento "indivisible" más alto que una página hace fallar al generador
 * (react-pdf devuelve Infinity). Por eso se estima la altura y, sólo cuando
 * no entra con margen, se permite partir. Una página útil mide ~735 pt.
 */
const ALTURA_SEGURA = 620;

function lineas(texto: string | null | undefined, anchoEnCaracteres: number): number {
  if (!texto) return 0;
  return texto.split(/\n/).reduce((suma, parrafo) => suma + Math.max(1, Math.ceil(parrafo.length / anchoEnCaracteres)), 0);
}

export function alturaAproxTarjeta(e: EjercicioDoc, t: Tema, conFoto: boolean): number {
  const facil = t.estilo === "lectura-facil";
  const anchoTexto = facil ? 34 : 62;
  let h = t.padTarjeta * 2;
  h += lineas(e.nombre, anchoTexto * (facil ? 0.8 : 0.9)) * t.nombre * 1.25;
  h += t.prescripcion * 1.3 + (facil ? t.prescripcionLarga * 1.3 : 0);
  if (e.descanso) h += t.base * 1.5;
  h += lineas(e.nota, facil ? 52 : 98) * t.nota * 1.45 + (e.nota ? 8 : 0);
  if (e.seriesParaAnotar > 0) h += Math.ceil(e.seriesParaAnotar / (facil ? 2 : 3)) * (t.casillero.alto + 8) + 10;
  if (facil && conFoto) h += t.foto.alto + 10;
  if (facil && e.videoUrl) h = Math.max(h, t.qr + 40 + (e.nota ? 0 : 0));
  return h;
}

function alturaAproxPasoDoc(p: PasoDoc, ctx: Ctx): number {
  return p.ejercicios.reduce((s, e) => s + alturaAproxTarjeta(e, ctx.t, Boolean(e.fotoUrl && ctx.fotos.has(e.fotoUrl))), p.grupo ? 30 : 0);
}

/** Alto aproximado del título del día con su "Antes de empezar". */
export function alturaAproxCabecera(mensajePrevio: string | null, t: Tema): number {
  const facil = t.estilo === "lectura-facil";
  return t.tituloDia + 60 + (mensajePrevio ? 30 + lineas(mensajePrevio, facil ? 56 : 96) * (t.base + 1) * 1.45 : 0);
}

export function Tarjeta({ e, ctx, ultima = false }: { e: EjercicioDoc; ctx: Ctx; ultima?: boolean }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  const foto = e.fotoUrl ? ctx.fotos.get(e.fotoUrl) : undefined;
  const partible = alturaAproxTarjeta(e, t, Boolean(foto)) > ALTURA_SEGURA;
  const mostrarLarga = facil && e.prescripcionLarga !== e.prescripcion;

  const columnaDerecha =
    !facil && (foto || e.videoUrl) ? (
      <View style={{ width: foto ? t.foto.ancho : t.qr + 8, marginLeft: 12, alignItems: "flex-end", rowGap: 6 }}>
        {foto ? (
          <Image src={{ data: foto, format: "jpg" }} style={{ width: t.foto.ancho, height: t.foto.alto, objectFit: "cover", borderRadius: 4 }} />
        ) : null}
        {e.videoUrl ? (
          <View style={{ alignItems: "center" }}>
            <Qr url={e.videoUrl} lado={t.qr} />
            <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: t.qrLeyenda, color: TINTA_SUAVE, marginTop: 1 }}>Escaneá para ver el video</Text>
          </View>
        ) : null}
      </View>
    ) : null;

  return (
    <View
      wrap={partible}
      style={{ flexDirection: "row", paddingVertical: t.padTarjeta, borderBottomWidth: ultima ? 0 : 0.6, borderBottomColor: FILETE }}
    >
      <Text style={{ width: t.anchoEtiqueta, fontFamily: DISPLAY, fontSize: t.etiqueta, lineHeight: 1, color: CRIMSON }}>{e.etiqueta}</Text>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.nombre, lineHeight: 1.2, color: TINTA }}>{e.nombre}</Text>
            <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.prescripcion, lineHeight: 1.2, color: TINTA, marginTop: facil ? 5 : 3 }}>
              {e.prescripcion}
            </Text>
            {mostrarLarga ? (
              <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: t.prescripcionLarga, color: TINTA, marginTop: 2 }}>{e.prescripcionLarga}</Text>
            ) : null}
            {e.descanso ? (
              <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: facil ? t.base : t.base - 0.5, color: TINTA_SUAVE, marginTop: 3 }}>
                Descanso: {e.descanso}
              </Text>
            ) : null}
          </View>
          {facil && e.videoUrl ? (
            <View style={{ alignItems: "center", marginLeft: 12 }}>
              <Qr url={e.videoUrl} lado={t.qr} />
              <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.qrLeyenda, color: TINTA, marginTop: 1, width: t.qr + 10, textAlign: "center" }}>
                Escaneá para ver el video
              </Text>
            </View>
          ) : null}
        </View>
        {facil && foto ? (
          <Image src={{ data: foto, format: "jpg" }} style={{ width: "100%", height: t.foto.alto, objectFit: "cover", borderRadius: 6, marginTop: 10 }} />
        ) : null}
        {e.nota ? <NotaDelProfe texto={e.nota} ctx={ctx} /> : null}
        {ctx.anotar && e.seriesParaAnotar > 0 ? <Anotar e={e} ctx={ctx} /> : null}
      </View>
      {columnaDerecha}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Encabezado de bloque
// ---------------------------------------------------------------------------

export function EncabezadoBloque({ nombre, ctx, insignia }: { nombre: string; ctx: Ctx; insignia?: string }) {
  const { t } = ctx;
  const color = colorBloquePapel(nombre);
  return (
    <View wrap={false} style={{ flexDirection: "row", alignItems: "center", marginBottom: 6 }}>
      <View style={{ width: t.estilo === "lectura-facil" ? 12 : 9, height: t.estilo === "lectura-facil" ? 12 : 9, backgroundColor: color, marginRight: 8 }} />
      <Text style={{ fontFamily: DISPLAY, fontSize: t.tituloBloque, letterSpacing: 1.2, color: TINTA, textTransform: "uppercase" }}>{nombre}</Text>
      <View style={{ flex: 1, height: 0.8, backgroundColor: FILETE, marginLeft: 10 }} />
      {insignia ? (
        <View style={{ marginLeft: 10, borderWidth: 1.1, borderColor: TINTA, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.chip, letterSpacing: 1, color: TINTA }}>{insignia}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Filete({ color, children }: { color: string; children: React.ReactNode }) {
  return <View style={{ borderLeftWidth: 2.5, borderLeftColor: color, paddingLeft: 12 }}>{children}</View>;
}

// ---------------------------------------------------------------------------
// Grupos (biserie, triserie, circuito)
// ---------------------------------------------------------------------------

function Grupo({ paso, ctx }: { paso: PasoDoc; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  const g = paso.grupo!;
  // Un grupo muy largo se puede partir entre tarjetas (nunca dentro de una).
  const partible = pasoPartible(paso, ctx);
  return (
    <View wrap={partible} style={{ marginTop: 8, marginBottom: 6, borderWidth: 1.1, borderColor: TINTA, borderRadius: 7, paddingHorizontal: 10, paddingBottom: 2 }}>
      <View wrap={false} minPresenceAhead={90} style={{ flexDirection: "row", alignItems: "center", marginTop: -7, marginBottom: 2, columnGap: 8 }}>
        <View style={{ backgroundColor: TINTA, borderRadius: 3, paddingHorizontal: 8, paddingVertical: 2.5 }}>
          <Text style={{ color: "#ffffff", fontFamily: TEXTO, fontWeight: 700, fontSize: t.chip, letterSpacing: 1.2 }}>{g.nombre.toUpperCase()}</Text>
        </View>
        <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: facil ? t.base - 1 : t.base - 1.5, color: TINTA, backgroundColor: "#ffffff", paddingHorizontal: 3 }}>
          {g.seguido
            ? `Seguidos, sin parar · ${g.vueltas} ${g.vueltas === 1 ? "serie" : "series"}`
            : facil
              ? `Hacé un ejercicio y pasá al siguiente · ${g.vueltas} vueltas`
              : `Alterná los ejercicios · ${g.vueltas} vueltas`}
        </Text>
      </View>
      {paso.ejercicios.map((e, i) => (
        <Tarjeta key={i} e={e} ctx={ctx} ultima={i === paso.ejercicios.length - 1} />
      ))}
    </View>
  );
}

export function Pasos({ pasos, ctx }: { pasos: PasoDoc[]; ctx: Ctx }) {
  return (
    <>
      {pasos.map((p) =>
        p.grupo ? <Grupo key={p.numero} paso={p} ctx={ctx} /> : <Tarjeta key={p.numero} e={p.ejercicios[0]} ctx={ctx} />,
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// AMRAP y EMOM
// ---------------------------------------------------------------------------

function CajaCronometrada({ children, ctx }: { children: React.ReactNode; ctx: Ctx }) {
  return (
    <View
      style={{
        borderWidth: 1.3,
        borderColor: TINTA,
        borderRadius: 8,
        paddingHorizontal: 14,
        paddingTop: 10,
        paddingBottom: 12,
        marginTop: 2,
        ...(ctx.t.estilo === "lectura-facil" ? {} : {}),
      }}
    >
      {children}
    </View>
  );
}

function FilaCircuito({ e, ctx, etiqueta }: { e: EjercicioDoc; ctx: Ctx; etiqueta: string }) {
  const { t } = ctx;
  const foto = e.fotoUrl ? ctx.fotos.get(e.fotoUrl) : undefined;
  return (
    <View wrap={false} style={{ flexDirection: "row", alignItems: "center", paddingVertical: t.estilo === "lectura-facil" ? 9 : 5, borderBottomWidth: 0.5, borderBottomColor: FILETE }}>
      {etiqueta ? <Text style={{ width: t.anchoEtiqueta - 6, fontFamily: DISPLAY, fontSize: t.etiqueta * 0.75, color: CRIMSON, lineHeight: 1 }}>{etiqueta}</Text> : null}
      {foto ? (
        <Image src={{ data: foto, format: "jpg" }} style={{ width: t.estilo === "lectura-facil" ? 62 : 34, height: t.estilo === "lectura-facil" ? 62 : 34, objectFit: "cover", borderRadius: 4, marginRight: 8 }} />
      ) : null}
      <Text style={{ flex: 1, fontFamily: TEXTO, fontWeight: 700, fontSize: t.nombre - (t.estilo === "lectura-facil" ? 1 : 1.5), color: TINTA }}>{e.nombre}</Text>
      <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.prescripcion - (t.estilo === "lectura-facil" ? 2 : 1), color: TINTA, marginLeft: 8 }}>{e.prescripcion}</Text>
      {e.videoUrl ? (
        <View style={{ marginLeft: 10 }}>
          <Qr url={e.videoUrl} lado={t.estilo === "lectura-facil" ? 52 : 34} />
        </View>
      ) : null}
    </View>
  );
}

function Frase({ texto, ctx }: { texto: string; ctx: Ctx }) {
  return <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: ctx.t.base, lineHeight: 1.4, color: TINTA, marginBottom: 6 }}>{texto}</Text>;
}

function Linea({ etiqueta, ctx, ancho }: { etiqueta: string; ctx: Ctx; ancho: number }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", columnGap: 6 }}>
      <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: ctx.t.base, color: TINTA }}>{etiqueta}</Text>
      <View style={{ width: ancho, height: 0.9, backgroundColor: TINTA_SUAVE, marginBottom: 2 }} />
    </View>
  );
}

export function Amrap({ bloque, ctx }: { bloque: Extract<BloqueDoc, { tipo: "amrap" }>; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  return (
    <View>
      <EncabezadoBloque nombre={bloque.nombre} ctx={ctx} insignia={`AMRAP · ${bloque.minutos} MIN`} />
      <CajaCronometrada ctx={ctx}>
        <Frase texto={bloque.frase} ctx={ctx} />
        {bloque.ejercicios.map((e, i) => (
          <FilaCircuito key={i} e={e} ctx={ctx} etiqueta={e.etiqueta} />
        ))}
        {ctx.anotar ? (
          <View wrap={false} style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 22, rowGap: 8, marginTop: facil ? 14 : 10 }}>
            <Linea etiqueta="Vueltas completas:" ctx={ctx} ancho={facil ? 60 : 44} />
            <Linea etiqueta="+ repeticiones extra:" ctx={ctx} ancho={facil ? 60 : 44} />
          </View>
        ) : null}
      </CajaCronometrada>
    </View>
  );
}

function Minuto({ m, ctx }: { m: MinutoEmom; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  return (
    <View wrap={false} style={{ flexDirection: "row", paddingVertical: facil ? 8 : 5, borderBottomWidth: 0.5, borderBottomColor: FILETE }}>
      <View style={{ width: facil ? 84 : 62 }}>
        <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.chip, letterSpacing: 0.6, color: CRIMSON }}>MINUTO</Text>
        <Text style={{ fontFamily: DISPLAY, fontSize: t.etiqueta * 0.8, lineHeight: 1, color: CRIMSON }}>{m.minuto}</Text>
      </View>
      <View style={{ flex: 1 }}>
        {m.ejercicios.map((e, i) => (
          <FilaCircuito key={i} e={e} ctx={ctx} etiqueta="" />
        ))}
      </View>
    </View>
  );
}

function Tilde({ ctx }: { ctx: Ctx }) {
  const lado = ctx.t.estilo === "lectura-facil" ? 22 : 13;
  return <View style={{ width: lado, height: lado, borderWidth: 0.9, borderColor: TINTA_SUAVE, borderRadius: 3 }} />;
}

export function Emom({ bloque, ctx }: { bloque: Extract<BloqueDoc, { tipo: "emom" }>; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  return (
    <View>
      <EncabezadoBloque nombre={bloque.nombre} ctx={ctx} insignia={`EMOM · ${bloque.vueltas} ${bloque.vueltas === 1 ? "VUELTA" : "VUELTAS"} · ${bloque.minutosTotales} MIN`} />
      <CajaCronometrada ctx={ctx}>
        <Frase texto={bloque.frase} ctx={ctx} />
        {bloque.minutos.map((m) => (
          <Minuto key={m.minuto} m={m} ctx={ctx} />
        ))}
        <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.base, color: TINTA, marginTop: 8 }}>
          {bloque.vueltas === 1
            ? `Hacés el ciclo una vez (${bloque.minutosPorVuelta} ${bloque.minutosPorVuelta === 1 ? "minuto" : "minutos"}).`
            : `Repetí el ciclo ${bloque.vueltas} veces (${bloque.minutosTotales} minutos en total).`}
        </Text>
        {ctx.anotar ? (
          <View wrap={false} style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: facil ? 14 : 9, rowGap: 6, marginTop: 8 }}>
            <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.base, color: TINTA }}>Vueltas hechas:</Text>
            {Array.from({ length: bloque.vueltas }, (_, i) => (
              <View key={i} style={{ flexDirection: "row", alignItems: "center", columnGap: 4 }}>
                <Tilde ctx={ctx} />
                <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.base - 1, color: TINTA }}>{i + 1}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </CajaCronometrada>
    </View>
  );
}

/** Un paso se puede partir entre páginas sólo si es enorme (grupo largo o nota de varios párrafos). */
function pasoPartible(p: PasoDoc, ctx: Ctx): boolean {
  return p.ejercicios.length > 4 || alturaAproxPasoDoc(p, ctx) > ALTURA_SEGURA;
}

/**
 * `prefijo` es lo que va justo antes del primer bloque del día (título y "Antes de empezar"):
 * viaja pegado al primer ejercicio, así un título nunca queda solo al pie de una página.
 */
export function Bloque({
  bloque,
  ctx,
  prefijo,
  prefijoPartible = false,
}: {
  bloque: BloqueDoc;
  ctx: Ctx;
  prefijo?: React.ReactNode;
  prefijoPartible?: boolean;
}) {
  const { t } = ctx;
  const separacion = prefijo ? <View style={{ height: t.gapBloque }} /> : null;
  if (bloque.tipo === "normal") {
    // El encabezado viaja pegado al primer ejercicio: nunca queda solo al pie de una página.
    const [primero, ...resto] = bloque.pasos;
    const color = colorBloquePapel(bloque.nombre);
    return (
      <View style={{ marginTop: prefijo ? 0 : t.gapBloque }}>
        <View wrap={pasoPartible(primero, ctx) || prefijoPartible}>
          {prefijo}
          {separacion}
          <EncabezadoBloque nombre={bloque.nombre} ctx={ctx} />
          <Filete color={color}>
            <Pasos pasos={[primero]} ctx={ctx} />
          </Filete>
        </View>
        {resto.length > 0 ? (
          <Filete color={color}>
            <Pasos pasos={resto} ctx={ctx} />
          </Filete>
        ) : null}
      </View>
    );
  }
  const corto = bloque.tipo === "amrap" ? bloque.ejercicios.length <= 8 : bloque.minutos.length <= 8;
  return (
    <View wrap={!corto || prefijoPartible} style={{ marginTop: prefijo ? 0 : t.gapBloque }}>
      {prefijo}
      {separacion}
      {bloque.tipo === "amrap" ? <Amrap bloque={bloque} ctx={ctx} /> : <Emom bloque={bloque} ctx={ctx} />}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Registro del día
// ---------------------------------------------------------------------------

export function RegistroDia({ ctx }: { ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  const circulo = facil ? 26 : 18;
  return (
    <View wrap={false} style={{ marginTop: t.gapBloque + 6, borderTopWidth: 1.3, borderTopColor: TINTA, paddingTop: 10 }}>
      <Text style={{ fontFamily: DISPLAY, fontSize: t.tituloBloque, letterSpacing: 1.2, color: TINTA }}>REGISTRO DEL DÍA</Text>
      <View style={{ flexDirection: "row", alignItems: "flex-end", columnGap: 8, marginTop: 8 }}>
        <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.base, color: TINTA }}>Fecha:</Text>
        <View style={{ width: facil ? 150 : 110, height: 0.9, backgroundColor: TINTA_SUAVE, marginBottom: 2 }} />
      </View>
      <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.base, color: TINTA, marginTop: 10 }}>
        ¿Cómo te sentiste? Marcá con un círculo (1 = muy suave · 10 = lo máximo)
      </Text>
      <View style={{ flexDirection: "row", columnGap: facil ? 8 : 6, marginTop: 6 }}>
        {Array.from({ length: 10 }, (_, i) => (
          <View key={i} style={{ width: circulo, height: circulo, borderRadius: circulo / 2, borderWidth: 0.9, borderColor: TINTA_SUAVE, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: facil ? 13 : 9, color: TINTA }}>{i + 1}</Text>
          </View>
        ))}
      </View>
      <Text style={{ fontFamily: TEXTO, fontWeight: 600, fontSize: t.base, color: TINTA, marginTop: 12 }}>¿Qué le querés contar a tu profe?</Text>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ height: t.lineaNota, borderBottomWidth: 0.8, borderBottomColor: TINTA_SUAVE }} />
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Adornos de portada
// ---------------------------------------------------------------------------

/** Paralelogramo con el corte inclinado del logo RP: un solo gesto de marca, poca tinta. */
export function CorteMarca({ ancho, alto }: { ancho: number; alto: number }) {
  const inc = alto * 1.1;
  return (
    <Svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`}>
      <Path d={`M ${inc} 0 L ${ancho} 0 L ${ancho - inc} ${alto} L 0 ${alto} Z`} fill={CRIMSON} />
    </Svg>
  );
}
