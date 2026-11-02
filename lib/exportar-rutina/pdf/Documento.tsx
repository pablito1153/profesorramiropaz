/* eslint-disable jsx-a11y/alt-text -- el <Image> de @react-pdf/renderer dibuja en el PDF, no es un <img> de HTML */
import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import type { DiaDoc, DocumentoModelo, ItemLeyenda, PortadaDoc } from "../modelo";
import { CRIMSON, FILETE, GRIS, TINTA, TINTA_SUAVE, temaDe } from "./paleta";
import { Bloque, CorteMarca, EncabezadoFijo, PieFijo, RegistroDia, alturaAproxCabecera, type Ctx } from "./piezas";

const DISPLAY = "Bebas Neue";
const TEXTO = "Inter";

// ---------------------------------------------------------------------------
// Portada
// ---------------------------------------------------------------------------

function Portada({ p, ctx }: { p: PortadaDoc; ctx: Ctx }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  return (
    <Page size="A4" style={{ backgroundColor: "#ffffff", paddingHorizontal: t.margen + 8, paddingTop: 64, paddingBottom: 56 }}>
      <View style={{ flexDirection: "row", alignItems: "center", columnGap: 14 }}>
        <Image src={{ data: ctx.logo, format: "png" }} style={{ width: 62 }} />
        <View>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: 10, letterSpacing: 3.2, color: TINTA }}>PROFESOR</Text>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: 10, letterSpacing: 3.2, color: CRIMSON }}>RAMIRO PAZ</Text>
        </View>
      </View>

      <View style={{ marginTop: 150 }}>
        <CorteMarca ancho={120} alto={11} />
        <Text style={{ fontFamily: DISPLAY, fontSize: 86, lineHeight: 0.92, color: TINTA, marginTop: 20, letterSpacing: 0.5 }}>PLAN DE</Text>
        <Text style={{ fontFamily: DISPLAY, fontSize: 86, lineHeight: 0.92, color: TINTA, letterSpacing: 0.5 }}>ENTRENAMIENTO</Text>
      </View>

      <View style={{ marginTop: 34 }}>
        <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: 9.5, letterSpacing: 2.4, color: CRIMSON }}>PREPARADO PARA</Text>
        <Text style={{ fontFamily: DISPLAY, fontSize: facil ? 52 : 46, lineHeight: 1, color: TINTA, marginTop: 4, textTransform: "uppercase" }}>{p.alumno}</Text>
        <View style={{ marginTop: 12, rowGap: 3 }}>
          {p.periodo ? <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: facil ? 17 : 13, color: TINTA }}>{p.periodo}</Text> : null}
          <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: facil ? 17 : 13, color: TINTA }}>{p.incluye}</Text>
          {p.fechas ? <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: facil ? 17 : 13, color: TINTA }}>{p.fechas}</Text> : null}
        </View>
      </View>

      {p.mensaje ? (
        <View wrap={false} style={{ marginTop: 44, borderLeftWidth: 3, borderLeftColor: CRIMSON, paddingLeft: 14 }}>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: 8.5, letterSpacing: 2.2, color: CRIMSON, marginBottom: 6 }}>MENSAJE DE TU PROFE</Text>
          <Text style={{ fontFamily: TEXTO, fontStyle: "italic", fontSize: facil ? 15 : 12.5, lineHeight: 1.5, color: TINTA }}>{p.mensaje}</Text>
        </View>
      ) : null}

      <Text style={{ position: "absolute", bottom: 40, left: t.margen + 8, fontFamily: TEXTO, fontWeight: 600, fontSize: 8.5, letterSpacing: 2, color: GRIS }}>
        RP ENTRENAMIENTO
      </Text>
    </Page>
  );
}

// ---------------------------------------------------------------------------
// Cómo leer esta guía
// ---------------------------------------------------------------------------

function Leyenda({ items, ctx, aparte }: { items: ItemLeyenda[]; ctx: Ctx; aparte: boolean }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  return (
    <View wrap={false} style={{ marginBottom: aparte ? 0 : 18 }}>
      <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.eyebrow, letterSpacing: 2.2, color: CRIMSON }}>ANTES DE EMPEZAR</Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: aparte ? t.tituloDia : t.tituloDia * 0.62, lineHeight: 1, color: TINTA, marginTop: 4 }}>CÓMO LEER ESTA GUÍA</Text>
      <View style={{ marginTop: 12, borderTopWidth: 1.1, borderTopColor: TINTA }}>
        {items.map((i) => (
          <View key={i.clave} style={{ flexDirection: "row", paddingVertical: facil ? 11 : 6, borderBottomWidth: 0.6, borderBottomColor: FILETE }}>
            <Text style={{ width: facil ? 150 : 108, fontFamily: TEXTO, fontWeight: 700, fontSize: facil ? 16 : 11, color: TINTA }}>{i.titulo}</Text>
            <Text style={{ flex: 1, fontFamily: TEXTO, fontWeight: 400, fontSize: t.base, lineHeight: 1.4, color: TINTA }}>{i.texto}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Materiales
// ---------------------------------------------------------------------------

function Materiales({ items, ctx, aparte }: { items: string[]; ctx: Ctx; aparte: boolean }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  const lado = facil ? 15 : 10;
  return (
    <View wrap={items.length > 14} style={{ marginBottom: aparte ? 26 : 22 }}>
      <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.eyebrow, letterSpacing: 2.2, color: CRIMSON }}>PARA ENTRENAR</Text>
      <Text style={{ fontFamily: DISPLAY, fontSize: aparte ? t.tituloDia : t.tituloDia * 0.62, lineHeight: 1, color: TINTA, marginTop: 4 }}>
        MATERIALES QUE NECESITÁS
      </Text>
      <View style={{ marginTop: 12, borderTopWidth: 1.1, borderTopColor: TINTA, flexDirection: "row", flexWrap: "wrap" }}>
        {items.map((m, i) => (
          <View
            key={i}
            wrap={false}
            style={{
              width: facil ? "100%" : "50%",
              flexDirection: "row",
              alignItems: "center",
              columnGap: facil ? 14 : 9,
              paddingVertical: facil ? 11 : 6,
              paddingRight: facil ? 0 : 10,
              borderBottomWidth: 0.6,
              borderBottomColor: FILETE,
            }}
          >
            <View style={{ width: lado, height: lado, borderWidth: 1, borderColor: TINTA_SUAVE, borderRadius: 3 }} />
            <Text style={{ flex: 1, fontFamily: TEXTO, fontWeight: facil ? 600 : 500, fontSize: facil ? t.base + 3 : t.base + 0.5, lineHeight: 1.3, color: TINTA }}>{m}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Día
// ---------------------------------------------------------------------------

function Dia({ d, ctx, primero }: { d: DiaDoc; ctx: Ctx; primero: boolean }) {
  const { t } = ctx;
  const facil = t.estilo === "lectura-facil";
  // Título + nota + primer ejercicio viajan juntos sólo si el conjunto entra con margen en una página.
  const previoLargo = alturaAproxCabecera(d.mensajePrevio, t) > 300;

  const cabecera = (
    <View>
      <View wrap={false}>
        <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.eyebrow, letterSpacing: 2.4, color: CRIMSON }}>{d.eyebrow}</Text>
        <Text style={{ fontFamily: DISPLAY, fontSize: t.tituloDia, lineHeight: 1, color: TINTA, marginTop: 3, textTransform: "uppercase" }}>{d.titulo}</Text>
        <View style={{ marginTop: 8, flexDirection: "row", alignItems: "center", columnGap: 10 }}>
          <CorteMarca ancho={44} alto={5} />
          {d.resumen ? <Text style={{ fontFamily: TEXTO, fontWeight: 500, fontSize: t.base, color: TINTA_SUAVE }}>{d.resumen}</Text> : null}
        </View>
      </View>
      {d.mensajePrevio ? (
        <View wrap={previoLargo} style={{ marginTop: 14, borderLeftWidth: 3, borderLeftColor: CRIMSON, paddingLeft: 12 }}>
          <Text style={{ fontFamily: TEXTO, fontWeight: 700, fontSize: t.eyebrow - 0.5, letterSpacing: 2, color: CRIMSON, marginBottom: 4 }}>ANTES DE EMPEZAR</Text>
          <Text style={{ fontFamily: TEXTO, fontWeight: 400, fontSize: facil ? t.base + 1 : t.base + 0.5, lineHeight: 1.45, color: TINTA }}>{d.mensajePrevio}</Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={{ marginTop: primero ? 0 : 30 }}>
      {d.vacio ? (
        <>
          {cabecera}
          <Text style={{ marginTop: 22, fontFamily: TEXTO, fontStyle: "italic", fontSize: t.base + 1, color: TINTA_SUAVE }}>
            Este día todavía no tiene ejercicios cargados.
          </Text>
        </>
      ) : (
        d.bloques.map((b, i) => (
          <Bloque key={i} bloque={b} ctx={ctx} prefijo={i === 0 ? cabecera : undefined} prefijoPartible={i === 0 && previoLargo} />
        ))
      )}

      {ctx.anotar && !d.vacio ? <RegistroDia ctx={ctx} /> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Documento
// ---------------------------------------------------------------------------

export function DocumentoPdf({ modelo, fotos, logo }: { modelo: DocumentoModelo; fotos: Map<string, Buffer>; logo: Buffer }) {
  const t = temaDe(modelo.opciones.estilo);
  const ctx: Ctx = { t, fotos, anotar: modelo.opciones.anotar, logo };
  const facil = t.estilo === "lectura-facil";
  const hayLeyenda = modelo.leyenda.length > 0;
  const hayMateriales = modelo.materiales.length > 0;
  const hayPrevias = hayLeyenda || hayMateriales;
  /** Lo que va antes del primer día: los materiales primero (lo que hay que preparar) y después cómo leer la guía. */
  const previas = (aparte: boolean) => (
    <>
      {hayMateriales ? <Materiales items={modelo.materiales} ctx={ctx} aparte={aparte} /> : null}
      {hayLeyenda ? <Leyenda items={modelo.leyenda} ctx={ctx} aparte={aparte} /> : null}
    </>
  );
  const estiloPagina = {
    backgroundColor: "#ffffff",
    paddingTop: 52,
    paddingBottom: 54,
    paddingHorizontal: t.margen,
    fontFamily: TEXTO,
    color: TINTA,
  } as const;

  const paginasDias = facil ? (
    modelo.dias.map((d, i) => (
      <Page key={d.id} size="A4" style={estiloPagina}>
        <EncabezadoFijo ctx={ctx} />
        <PieFijo ctx={ctx} alumno={modelo.alumno} dia={`Semana ${d.numeroSemana} · Día ${d.numeroDia}`} />
        {i === 0 && !modelo.portada ? previas(false) : null}
        <Dia d={d} ctx={ctx} primero />
      </Page>
    ))
  ) : modelo.dias.length > 0 ? (
    // Profesional: los días cortos comparten página; el título del día no queda huérfano (ver minPresenceAhead).
    <Page size="A4" style={estiloPagina}>
      <EncabezadoFijo ctx={ctx} />
      <PieFijo ctx={ctx} alumno={modelo.alumno} dia={null} />
      {!modelo.portada ? previas(false) : null}
      {modelo.dias.map((d, i) => (
        <Dia key={d.id} d={d} ctx={ctx} primero={i === 0} />
      ))}
    </Page>
  ) : (
    <Page size="A4" style={estiloPagina}>
      <PieFijo ctx={ctx} alumno={modelo.alumno} dia={null} />
      <Text style={{ fontFamily: TEXTO, fontSize: t.base }}>No hay días para mostrar.</Text>
    </Page>
  );

  return (
    <Document title={modelo.nombreArchivo.replace(/\.pdf$/, "")} author="Profesor Ramiro Paz" subject="Plan de entrenamiento" creator="RP Entrenamiento" producer="RP Entrenamiento">
      {modelo.portada ? <Portada p={modelo.portada} ctx={ctx} /> : null}
      {modelo.portada && hayPrevias ? (
        <Page size="A4" style={estiloPagina}>
          <EncabezadoFijo ctx={ctx} />
          <PieFijo ctx={ctx} alumno={modelo.alumno} dia={null} />
          {previas(true)}
        </Page>
      ) : null}
      {paginasDias}
    </Document>
  );
}
