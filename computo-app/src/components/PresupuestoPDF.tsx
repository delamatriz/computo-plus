import type { ReactElement } from "react";
import path from "path";
import { Document, Page, Text, View, StyleSheet, Image, Font } from "@react-pdf/renderer";
import { AUC_PCT_DEFAULT, COEFICIENTE_BPS_OBRA_PUBLICA_DEFAULT } from "@/lib/auc";
import { fmtUR, montoEnUR } from "@/lib/monedaUR";
import { CAJA_PROFESIONALES_ETIQUETA, CAJA_PROFESIONALES_PCT, montoCajaProfesionales, normalizarTipoCaja } from "@/lib/cajaProfesionales";
import { fechaUruguay } from "@/lib/fechaUruguay";
import { calcularMontoIva } from "@/lib/costoAgregado";
import { rutParaMostrar } from "@/lib/rut";

// DM Sans — tipografía de marca de CÓMPUTO+ (ver CLAUDE.md), registrada acá
// en vez de depender de las fuentes estándar de PDFKit (Helvetica), que no
// son Unicode reales. Instancias estáticas por peso (no la fuente variable
// de Google Fonts) — registrar el MISMO archivo variable dos veces bajo
// distinto fontWeight confundía a pdfkit/fontkit al resolver glifos entre
// pesos (confirmado: la letra "y" se reemplazaba por "C" en texto real con
// la variable registrada así). Archivos de Fontsource (fontsource.org,
// reempaquetado MIT de Google Fonts en instancias estáticas, mismo origen
// que next/font/google usa en la web). Este componente solo se importa
// desde la ruta de API del PDF (server-side), por eso puede usar "path".
const FONTS_DIR = path.join(process.cwd(), "public", "fonts", "dm-sans");
Font.register({
  family: "DM Sans",
  fonts: [
    { src: path.join(FONTS_DIR, "DMSans-Regular.ttf"), fontWeight: 400 },
    { src: path.join(FONTS_DIR, "DMSans-Bold.ttf"), fontWeight: 700 },
    { src: path.join(FONTS_DIR, "DMSans-Italic.ttf"), fontStyle: "italic" },
  ],
});

/* ─── Tipos ───────────────────────────────────────────────── */
interface RubroPDF {
  id: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  precioUnit: number;
}

interface CapituloPDF {
  id: string;
  nombre: string;
  codigo: string;
  tituloId: string | null;
  rubros: RubroPDF[];
}

// Título — agrupador opcional de capítulos (ver model Titulo en
// schema.prisma). El código "N.M" que se imprime en el PDF se calcula acá
// en el render (BloqueTitulo/BloqueCapitulo), nunca sale de un campo
// guardado — mismo criterio que ya regía para capitulo.codigo, que hoy es
// básicamente basura sin uso real (nunca lo completa el formulario de
// "Agregar capítulo") y se ignora a propósito.
interface TituloPDF {
  id: string;
  nombre: string;
  color: string;
}

// "cerrado" — entrega a cliente chico/privado: capítulos agregados, sin
// desglose de rubros; "abierto" (default) — entrega a obra grande/pública:
// detalle rubro por rubro, igual que siempre; "interno" — copia de trabajo
// propia, mismo detalle que "abierto" pero sin Memoria Descriptiva (no es
// un documento de entrega). Utilidad nunca se muestra como línea separada
// en ninguno de los 3 — sigue prorrateada dentro de cada precioUnit
// (decisión de hace meses, sin cambios acá).
export type ModoPDF = "cerrado" | "abierto" | "interno";

interface EmpresaPDF {
  nombre: string;
  rut: string | null;
  direccion: string | null;
  telefono: string | null;
  email: string | null;
  web: string | null;
  logo: string | null;
}

export interface ProyectoConCapitulos {
  id: string;
  nombre: string;
  subtitulo: string | null;
  cliente: string | null;
  clienteRut: string | null;
  tipo: string;
  area: number | null;
  direccion: string | null;
  moneda: string;
  empresa: EmpresaPDF | null;
  titulos: TituloPDF[];
  capitulos: CapituloPDF[];
  // Costo Directo, Costos Indirectos y Utilidad agregados — mismos 3
  // términos que ya calcula costoAgregado.ts para la cascada de tarjetas
  // (SeccionCostoPrecioFinal, fuente de verdad). Antes este componente
  // recibía un solo "gastosGenerales" ya combinado, que en modo
  // Porcentaje ignoraba el % de Costos Indirectos configurado —
  // costosIndirectosAgregados ahora es correcto en los 2 modos.
  costoDirectoAgregado: number;
  costosIndirectosAgregados: number;
  // Porción de costosIndirectosAgregados con exentoIVA (Timbres CJP y
  // similares, ver gastosGenerales.ts) — se resta de la base del 22%
  // más abajo, sin salir de costoTotal/precioFinal.
  costosIndirectosExento: number;
  utilidadAgregada: number;
  // "Días Estimados de Obra" — caso empresa chica (una cuadrilla de
  // referencia de dos a tres personas), ver lib/diasObra.ts. Distinto
  // del "Plazo de obra" (plazoObra/diasLaborales, campos manuales
  // cargados a mano) — este es calculado.
  diasObra: number;
  incluyeIVA: boolean;
  // false = no suma IVA (empresa literal E o monotributo, ver Proyecto.facturaConIva).
  facturaConIva: boolean;
  montoImponibleMO: number | null;
  // % de AUC del proyecto (LeyesSociales.aucPct, fracción). null → default legal.
  aucPct: number | null;
  // Caja de Profesionales (Ley 17.738) — informativa, junto al AUC; nunca se
  // suma a Precio Final. null → default (Arquitectura). Ver cajaProfesionales.ts.
  cajaProfesionalesTipo: string | null;
  // Obra pública (tipoContratacion "PUBLICA"): las leyes sociales son monto
  // imponible × coeficiente BPS (LeyesSociales.coeficienteBpsPublica,
  // fracción; null → default) y las paga el Estado — no va el bloque AUC.
  tipoContratacion: string;
  coeficienteBpsPublica: number | null;
  // Contrato en UR (solo obra pública): Precio Final también en UR, con el
  // valor de la UR y su fecha BCU. tipoCambio pasa a pesos un proyecto en U$S.
  monedaContrato: string;
  valorUR: number | null;
  fechaValorUR: string | Date | null;
  tipoCambio: number;
  fechaInicio?: string | Date | null;
  fechaPresupuesto?: string | Date | null;
  plazoObra?: number | null;
  diasLaborales?: number | null;
  garantiaFielCumplimiento?: string | null;
  garantiaViciosOcultos?: string | null;
  garantiaResponsabilidad?: string | null;
  memoriaDescriptiva?: string | null;
  // Notas del Presupuesto (SeccionNotas.tsx, campo Proyecto.notasPresupuesto
  // — distinto de Proyecto.notas, que es del Visor de Planos/Metraje) —
  // texto plano simple sin Markdown, visible en Cerrado/Abierto igual que
  // Memoria Descriptiva, oculta en "interno".
  notasPresupuesto?: string | null;
}

export const TEXTO_LEGAL_RESPONSABILIDAD_DEFAULT =
  "Conforme al artículo 1844 del Código Civil (Ley 19.726): 10 años por defectos estructurales, " +
  "5 años por vicios de menor entidad y 2 años por defectos de terminación y acabado, contados " +
  "desde la recepción de la obra.";

/* ─── Formato de números ──────────────────────────────────── */
function fmtNum(v: number): string {
  return Math.round(v)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function fmtMon(v: number, simbolo: string): string {
  if (!v) return "—";
  return `${simbolo} ${fmtNum(v)}`;
}

/** Precio unitario: 2 decimales fijos, separador de miles (.) y decimales (,) */
function fmtNumDecimal(v: number): string {
  const [entero, decimales] = v.toFixed(2).split(".");
  return `${entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimales}`;
}

/** Cantidad: hasta 2 decimales sin ceros de más (2.5 -> "2,5", 600 -> "600") — a diferencia de
 *  fmtNum, no redondea al entero, para no perder la cantidad real cargada en el rubro. */
function fmtNumCantidad(v: number): string {
  const redondeado = Math.round(v * 100) / 100;
  const [entero, decimales] = redondeado.toString().split(".");
  const enteroConMiles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return decimales ? `${enteroConMiles},${decimales}` : enteroConMiles;
}

function fmtMonDecimal(v: number, simbolo: string): string {
  if (!v) return "—";
  return `${simbolo} ${fmtNumDecimal(v)}`;
}

/** % de incidencia de un monto sobre el subtotal de obra — "—" si el subtotal es 0 (evita división por cero) */
function fmtPctIncidencia(monto: number, subtotalObra: number): string {
  if (subtotalObra <= 0) return "—";
  const [entero, decimal] = ((monto / subtotalObra) * 100).toFixed(1).split(".");
  return `${entero},${decimal}%`;
}

/** Igual que fmtMon pero sin el fallback "—" — para líneas de totales/resumen
 *  donde un monto en cero es un valor real (ej. Gastos Generales sin cargar). */
function fmtMonTotal(v: number, simbolo: string): string {
  return `${simbolo} ${fmtNum(v)}`;
}

/* ─── Memoria Descriptiva ──────────────────────────────────── */
// Mismo criterio que markdownBasicoAHtml en SeccionMemoriaDescriptiva.tsx
// (encabezados "#", listas "-"/"*", negrita "**texto**") — memorias
// generadas antes de que el modelo devolviera texto plano pueden traer
// estos símbolos crudos. Acá se parsea a bloques tipados en vez de HTML,
// porque @react-pdf/renderer no interpreta markup arbitrario.
type BloqueMemoria =
  | { tipo: "heading"; texto: string }
  | { tipo: "item"; texto: string }
  | { tipo: "parrafo"; texto: string };

function parsearMemoriaDescriptiva(texto: string): BloqueMemoria[] {
  const bloques: BloqueMemoria[] = [];
  for (const linea of texto.split("\n")) {
    const trim = linea.trim();
    if (!trim) continue;

    const heading = trim.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      bloques.push({ tipo: "heading", texto: heading[1] });
      continue;
    }

    const item = trim.match(/^[-*]\s+(.*)$/);
    if (item) {
      bloques.push({ tipo: "item", texto: item[1] });
      continue;
    }

    bloques.push({ tipo: "parrafo", texto: trim });
  }
  return bloques;
}

/* ─── Notas del Presupuesto ────────────────────────────────── */
// Texto plano simple, sin Markdown (a diferencia de Memoria Descriptiva,
// que sí necesita parsearMemoriaDescriptiva por su historial de memorias
// generadas con sintaxis vieja) — cada línea no vacía es un párrafo.
function parsearNotasPresupuesto(texto: string): string[] {
  return texto
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
}

/** Divide un texto por segmentos "**negrita**", para renderizar <Text> anidados
 *  sin dejar los asteriscos crudos visibles en el PDF. */
function segmentosConNegrita(texto: string): (string | ReactElement)[] {
  return texto.split(/(\*\*.+?\*\*)/g).map((parte, i) => {
    const m = parte.match(/^\*\*(.+)\*\*$/);
    return m ? (
      <Text key={i} style={{ fontFamily: "DM Sans", fontWeight: 700 }}>
        {m[1]}
      </Text>
    ) : (
      parte
    );
  });
}

function simboloMoneda(moneda: string): string {
  return moneda === "USD" ? "U$S" : "$";
}

function fechaHoy(): string {
  // Hoy en hora de Uruguay: el PDF se genera en el servidor, que corre en UTC.
  return fechaUruguay();
}

// timeZone: "UTC" — fechaInicio/fechaPresupuesto son fechas "solo día"
// (YYYY-MM-DD desde un <input type="date">), que new Date() parsea como
// medianoche UTC. Formateadas en huso local (Uruguay UTC-3) esa fecha
// calendario se corre un día para atrás (mismo bug documentado y resuelto
// para convenioFechaVigente en lib/convenioSunca.ts).
function fmtFecha(valor: string | Date | null | undefined): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
}

/* ─── Estilos ─────────────────────────────────────────────── */
const styles = StyleSheet.create({
  page: {
    paddingTop: 56,
    paddingBottom: 56,
    paddingHorizontal: 56,
    fontFamily: "DM Sans",
    fontSize: 9,
    color: "#1E293B",
  },

  // Header
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 6,
  },
  empresaNombre: {
    fontSize: 10,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },
  fecha: {
    fontSize: 8,
    color: "#94A3B8",
  },
  tituloProyecto: {
    fontSize: 18,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    marginTop: 8,
  },
  subtitulo: {
    fontSize: 9,
    color: "#64748B",
    marginTop: 3,
  },
  separador: {
    borderBottomWidth: 2,
    borderBottomColor: "#2563EB",
    marginTop: 12,
    marginBottom: 16,
  },

  // Memoria Descriptiva — antes de la tabla de rubros, mismo peso visual
  // que el bloque de Garantías (título uppercase + separador propio al
  // cierre, para no quedar "pegada" a la tabla de capítulos).
  bloqueMemoria: {
    marginBottom: 16,
  },
  tituloMemoria: {
    fontSize: 9,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  memoriaHeading: {
    fontSize: 9,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1E293B",
    marginTop: 6,
    marginBottom: 3,
  },
  memoriaParrafo: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.4,
    marginBottom: 5,
  },
  memoriaItem: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.4,
    marginBottom: 3,
    marginLeft: 10,
  },
  separadorMemoria: {
    borderTopWidth: 0.5,
    borderTopColor: "#CBD5E1",
    marginTop: 6,
  },

  // Título — más peso visual que un capítulo (fondo más oscuro, texto más
  // grande, franja de color a la izquierda con titulo.color) para que se
  // note de un vistazo que agrupa varios capítulos.
  filaTitulo: {
    flexDirection: "row",
    backgroundColor: "#0F2942",
    paddingVertical: 7,
    paddingHorizontal: 8,
    marginTop: 16,
    borderLeftWidth: 4,
  },
  textoTitulo: {
    color: "#FFFFFF",
    fontFamily: "DM Sans", fontWeight: 700,
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  filaSubtotalTitulo: {
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "#E2E8F0",
    paddingVertical: 6,
    paddingHorizontal: 6,
    marginBottom: 6,
  },
  textoSubtotalTituloLabel: {
    fontSize: 9.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    marginRight: 12,
  },
  textoSubtotalTituloMonto: {
    fontSize: 9.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },

  // Capítulo
  filaCapitulo: {
    flexDirection: "row",
    backgroundColor: "#1A3A5C",
    paddingVertical: 5,
    paddingHorizontal: 6,
    marginTop: 12,
  },
  textoCapitulo: {
    color: "#FFFFFF",
    fontFamily: "DM Sans", fontWeight: 700,
    fontSize: 9,
    textTransform: "uppercase",
    letterSpacing: 0.4,
  },

  // Encabezado de columnas
  filaEncabezado: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  textoEncabezado: {
    fontSize: 7.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },

  // Filas de rubro
  filaRubro: {
    flexDirection: "row",
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: "#F1F5F9",
  },
  filaRubroPar: {
    backgroundColor: "#F8FAFC",
  },
  filaRubroImpar: {
    backgroundColor: "#FFFFFF",
  },

  // Subtotal
  filaSubtotal: {
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "#F0F4F8",
    paddingVertical: 5,
    paddingHorizontal: 6,
    marginBottom: 2,
  },
  textoSubtotalLabel: {
    fontSize: 8.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    marginRight: 12,
  },
  textoSubtotalMonto: {
    fontSize: 8.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },

  // Columnas
  colNum: { width: "5%" },
  colDescripcion: { width: "33%" },
  colUnidad: { width: "10%", textAlign: "center" },
  colCantidad: { width: "13%", textAlign: "right" },
  colPrecio: { width: "13%", textAlign: "right" },
  colTotal: { width: "13%", textAlign: "right" },
  colIncidencia: { width: "13%", textAlign: "right" },

  textoCelda: {
    fontSize: 8.5,
    color: "#334155",
  },
  textoCeldaMuted: {
    fontSize: 8.5,
    color: "#94A3B8",
  },

  // Líneas finales — Costo Directo, Gastos Generales y Beneficio, Costo
  // Total, IVA, Precio Final (destacado), Leyes Sociales/BPS.
  bloqueFinal: {
    marginTop: 14,
  },
  separadorFinal: {
    borderBottomWidth: 1,
    borderBottomColor: "#CBD5E1",
    marginTop: 10,
    marginBottom: 10,
  },
  filaResumenLinea: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  labelResumenLinea: {
    fontSize: 9.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },
  montoResumenLinea: {
    fontSize: 9.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },
  separadorTotal: {
    borderBottomWidth: 2,
    borderBottomColor: "#1A3A5C",
    marginTop: 10,
    marginBottom: 10,
  },
  filaTotalGeneral: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 6,
  },
  labelTotalGeneral: {
    fontSize: 12,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  montoTotalGeneral: {
    fontSize: 16,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
  },

  // Plazo de obra
  filaPlazo: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  labelPlazo: {
    fontSize: 8.5,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#64748B",
  },
  montoPlazo: {
    fontSize: 8.5,
    color: "#334155",
  },

  // Garantías
  bloqueGarantias: {
    marginTop: 18,
  },
  separadorGarantias: {
    borderTopWidth: 0.5,
    borderTopColor: "#CBD5E1",
    marginBottom: 10,
  },
  tituloGarantias: {
    fontSize: 9,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  itemGarantia: {
    marginBottom: 8,
  },
  labelGarantia: {
    fontSize: 8,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#64748B",
    marginBottom: 2,
  },
  textoGarantia: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.4,
  },

  // Notas del Presupuesto — mismo peso visual que Garantías, justo después
  // en el documento (mismo orden que en la app: Garantías → Notas).
  bloqueNotas: {
    marginTop: 18,
  },
  separadorNotas: {
    borderTopWidth: 0.5,
    borderTopColor: "#CBD5E1",
    marginBottom: 10,
  },
  tituloNotas: {
    fontSize: 9,
    fontFamily: "DM Sans", fontWeight: 700,
    color: "#1A3A5C",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  textoNota: {
    fontSize: 8,
    color: "#475569",
    lineHeight: 1.4,
    marginBottom: 5,
  },

  // Portada
  portadaPage: {
    paddingTop: 80,
    paddingHorizontal: 64,
    fontFamily: "DM Sans",
    fontSize: 9,
    color: "#1E293B",
    justifyContent: "flex-start",
  },

  // Footer
  footer: {
    position: "absolute",
    bottom: 24,
    left: 56,
    right: 56,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 0.5,
    borderTopColor: "#E2E8F0",
    paddingTop: 6,
  },
  textoFooter: {
    fontSize: 7.5,
    color: "#94A3B8",
  },
});

/* ─── Sub-componentes ─────────────────────────────────────── */
function EncabezadoColumnas() {
  return (
    <View style={styles.filaEncabezado}>
      <Text style={[styles.textoEncabezado, styles.colNum]}>#</Text>
      <Text style={[styles.textoEncabezado, styles.colDescripcion]}>Descripción</Text>
      <Text style={[styles.textoEncabezado, styles.colUnidad]}>Unidad</Text>
      <Text style={[styles.textoEncabezado, styles.colCantidad]}>Cantidad</Text>
      <Text style={[styles.textoEncabezado, styles.colPrecio]}>Precio unit.</Text>
      <Text style={[styles.textoEncabezado, styles.colTotal]}>Total</Text>
      <Text style={[styles.textoEncabezado, styles.colIncidencia]}>% Incid.</Text>
    </View>
  );
}

function FilaRubro({
  rubro,
  index,
  simbolo,
  subtotalObra,
}: {
  rubro: RubroPDF;
  index: number;
  simbolo: string;
  subtotalObra: number;
}) {
  const total = rubro.cantidad * rubro.precioUnit;
  const sinPrecio = !rubro.precioUnit;
  return (
    <View style={[styles.filaRubro, index % 2 === 0 ? styles.filaRubroPar : styles.filaRubroImpar]} wrap={false}>
      <Text style={[styles.textoCelda, styles.colNum]}>{index + 1}</Text>
      <Text style={[styles.textoCelda, styles.colDescripcion]}>{rubro.descripcion || "—"}</Text>
      <Text style={[styles.textoCelda, styles.colUnidad]}>{rubro.unidad || "—"}</Text>
      <Text style={[styles.textoCelda, styles.colCantidad]}>{fmtNumCantidad(rubro.cantidad)}</Text>
      <Text style={[sinPrecio ? styles.textoCeldaMuted : styles.textoCelda, styles.colPrecio]}>
        {sinPrecio ? "—" : fmtMonDecimal(rubro.precioUnit, simbolo)}
      </Text>
      <Text style={[sinPrecio ? styles.textoCeldaMuted : styles.textoCelda, styles.colTotal]}>
        {sinPrecio ? "—" : fmtMon(total, simbolo)}
      </Text>
      <Text style={[sinPrecio ? styles.textoCeldaMuted : styles.textoCelda, styles.colIncidencia]}>
        {sinPrecio ? "—" : fmtPctIncidencia(total, subtotalObra)}
      </Text>
    </View>
  );
}

function BloqueCapitulo({
  capitulo,
  codigo,
  simbolo,
  subtotalObra,
  modo,
}: {
  capitulo: CapituloPDF;
  codigo: string;
  simbolo: string;
  subtotalObra: number;
  modo: ModoPDF;
}) {
  const subtotal = capitulo.rubros.reduce((acc, r) => acc + r.cantidad * r.precioUnit, 0);
  return (
    <View>
      <View style={styles.filaCapitulo} wrap={false}>
        <Text style={styles.textoCapitulo}>
          {codigo} · {capitulo.nombre}
        </Text>
      </View>
      {/* Modo "cerrado" — el capítulo es una sola línea agregada, sin
          desglose de rubros individuales ni encabezado de columnas. */}
      {modo !== "cerrado" && (
        <>
          <EncabezadoColumnas />
          {capitulo.rubros.length === 0 ? (
            <View style={styles.filaRubro}>
              <Text style={styles.textoCeldaMuted}>Sin rubros cargados en este capítulo</Text>
            </View>
          ) : (
            capitulo.rubros.map((r, i) => (
              <FilaRubro key={r.id} rubro={r} index={i} simbolo={simbolo} subtotalObra={subtotalObra} />
            ))
          )}
        </>
      )}
      <View style={styles.filaSubtotal} wrap={false}>
        <Text style={styles.textoSubtotalLabel}>SUBTOTAL {capitulo.nombre.toUpperCase()}</Text>
        <Text style={styles.textoSubtotalMonto}>{fmtMon(subtotal, simbolo)}</Text>
        <Text style={[styles.textoSubtotalMonto, { width: 50, marginLeft: 12, textAlign: "right" }]}>
          {fmtPctIncidencia(subtotal, subtotalObra)}
        </Text>
      </View>
    </View>
  );
}

// Envuelve varios BloqueCapitulo bajo un mismo título — el código de cada
// capítulo hijo se calcula acá ("N.M", título N / capítulo M dentro de ese
// título), no viene de la base. El subtotal del título es la suma de sus
// capítulos únicamente (Total General del proyecto no cambia: sigue
// sumando TODOS los capítulos, tengan título o no — ver subtotalObra en
// PresupuestoPDF más abajo).
function BloqueTitulo({
  titulo,
  numero,
  capitulos,
  simbolo,
  subtotalObra,
  modo,
}: {
  titulo: TituloPDF;
  numero: number;
  capitulos: CapituloPDF[];
  simbolo: string;
  subtotalObra: number;
  modo: ModoPDF;
}) {
  const subtotalTitulo = capitulos.reduce(
    (acc, cap) => acc + cap.rubros.reduce((a, r) => a + r.cantidad * r.precioUnit, 0),
    0
  );
  return (
    <View>
      <View style={[styles.filaTitulo, { borderLeftColor: titulo.color }]} wrap={false}>
        <Text style={styles.textoTitulo}>
          {numero} · {titulo.nombre}
        </Text>
      </View>
      {capitulos.map((cap, cIdx) => (
        <BloqueCapitulo
          key={cap.id}
          capitulo={cap}
          codigo={`${numero}.${cIdx + 1}`}
          simbolo={simbolo}
          subtotalObra={subtotalObra}
          modo={modo}
        />
      ))}
      <View style={styles.filaSubtotalTitulo} wrap={false}>
        <Text style={styles.textoSubtotalTituloLabel}>SUBTOTAL TÍTULO {numero}</Text>
        <Text style={styles.textoSubtotalTituloMonto}>{fmtMon(subtotalTitulo, simbolo)}</Text>
        <Text style={[styles.textoSubtotalTituloMonto, { width: 50, marginLeft: 12, textAlign: "right" }]}>
          {fmtPctIncidencia(subtotalTitulo, subtotalObra)}
        </Text>
      </View>
    </View>
  );
}

const TIPO_OBRA_LABELS: Record<string, string> = {
  REPARACIONES: "Reparaciones",
  REFORMA: "Reforma / Ampliación",
  VIVIENDA: "Vivienda unifamiliar",
  PH: "Propiedad Horizontal",
  COMERCIAL: "Local comercial",
  INDUSTRIAL: "Industrial",
};

function labelTipoObra(tipo: string): string {
  return TIPO_OBRA_LABELS[tipo] || tipo;
}

function LabelSeccionPortada({ texto }: { texto: string }) {
  return (
    <Text style={{ fontSize: 8, color: "#94A3B8", textTransform: "uppercase", letterSpacing: 1, marginBottom: 9 }}>
      {texto}
    </Text>
  );
}

function SeparadorFinoPortada() {
  return <View style={{ borderBottomWidth: 0.5, borderBottomColor: "#CBD5E1", marginTop: 18, marginBottom: 18 }} />;
}

function FilaDatoObra({ label, valor }: { label: string; valor: string | null | undefined }) {
  if (!valor) return null;
  return (
    <View style={{ flexDirection: "row", marginBottom: 8 }}>
      <Text style={{ fontSize: 9, color: "#94A3B8", width: 120 }}>{label}</Text>
      <Text style={{ fontSize: 10, fontFamily: "DM Sans", fontWeight: 700, color: "#1E293B", flex: 1 }}>{valor}</Text>
    </View>
  );
}

function Portada({ proyecto }: { proyecto: ProyectoConCapitulos }) {
  const empresa = proyecto.empresa;
  const datosContacto = empresa
    ? [empresa.direccion, empresa.telefono, empresa.email, empresa.web].filter(Boolean).join("  ·  ")
    : "";
  const fechaInicio = fmtFecha(proyecto.fechaInicio);
  // "Fecha de emisión" es del documento en sí (a diferencia de "Fecha de
  // inicio", que es de la obra y puede quedar legítimamente sin definir):
  // si el usuario no cargó fechaPresupuesto, hoy es un fallback razonable.
  const fechaEmision = fmtFecha(proyecto.fechaPresupuesto) ?? fechaHoy();
  const hayPlazo = proyecto.plazoObra != null || proyecto.diasLaborales != null;

  return (
    <Page size="A4" style={styles.portadaPage}>
      {empresa && (
        <View style={{ alignItems: "center" }}>
          {empresa.logo ? (
            <Image
              style={{ maxWidth: 120, maxHeight: 60, objectFit: "contain", marginTop: 40, marginBottom: 10 }}
              src={empresa.logo}
            />
          ) : (
            <View style={{ marginTop: 40 }} />
          )}
          <Text style={{ fontSize: 16, fontFamily: "DM Sans", fontWeight: 700, color: "#1A3A5C", textAlign: "center" }}>
            {empresa.nombre}
          </Text>
          {rutParaMostrar(empresa.rut) ? (
            <Text style={{ fontSize: 10, color: "#64748B", textAlign: "center", marginTop: 4 }}>
              RUT: {rutParaMostrar(empresa.rut)}
            </Text>
          ) : null}
          {datosContacto ? (
            <Text style={{ fontSize: 9, color: "#94A3B8", textAlign: "center", marginTop: 4 }}>
              {datosContacto}
            </Text>
          ) : null}
        </View>
      )}

      <View style={{ borderBottomWidth: 2, borderBottomColor: "#1A3A5C", marginTop: 16, marginBottom: 16 }} />

      <Text style={{ fontSize: 20, fontFamily: "DM Sans", fontWeight: 700, color: "#1A3A5C", textAlign: "center" }}>
        PRESUPUESTO DE OBRA
      </Text>
      {proyecto.tipoContratacion === "PUBLICA" && (
        <View style={{ alignItems: "center", marginTop: 8 }}>
          <BadgeObraPublica />
        </View>
      )}

      <SeparadorFinoPortada />

      <View>
        <LabelSeccionPortada texto="Proyecto" />
        <Text style={{ fontSize: 18, fontFamily: "DM Sans", fontWeight: 700, color: "#1E293B" }}>
          {proyecto.nombre}
        </Text>
        {proyecto.subtitulo ? (
          <Text style={{ fontSize: 11, fontFamily: "DM Sans", fontStyle: "italic", color: "#64748B", marginTop: 4 }}>
            {proyecto.subtitulo}
          </Text>
        ) : null}
      </View>

      <SeparadorFinoPortada />

      <View>
        <LabelSeccionPortada texto="Datos de la obra" />
        <FilaDatoObra label="Cliente" valor={proyecto.cliente} />
        <FilaDatoObra label="RUT" valor={proyecto.clienteRut} />
        <FilaDatoObra label="Tipo de obra" valor={labelTipoObra(proyecto.tipo)} />
        <FilaDatoObra label="Ubicación" valor={proyecto.direccion} />
        <FilaDatoObra label="Fecha de inicio" valor={fechaInicio} />
      </View>

      <SeparadorFinoPortada />

      <View>
        <FilaDatoObra label="Fecha de emisión" valor={fechaEmision} />
        {hayPlazo && (
          <View style={{ flexDirection: "row", marginBottom: 8 }}>
            <Text style={{ fontSize: 9, color: "#94A3B8", width: 120 }}>Plazo de ejecución</Text>
            <View style={{ flex: 1 }}>
              {proyecto.plazoObra != null && (
                <Text style={{ fontSize: 10, fontFamily: "DM Sans", fontWeight: 700, color: "#1E293B" }}>
                  {fmtNum(proyecto.plazoObra)} días corridos
                </Text>
              )}
              {proyecto.diasLaborales != null && (
                <Text
                  style={{
                    fontSize: 10,
                    fontFamily: "DM Sans", fontWeight: 700,
                    color: "#1E293B",
                    marginTop: proyecto.plazoObra != null ? 2 : 0,
                  }}
                >
                  {fmtNum(proyecto.diasLaborales)} días laborales
                </Text>
              )}
            </View>
          </View>
        )}
      </View>
    </Page>
  );
}

function BadgeObraPublica() {
  return (
    <Text
      style={{
        fontSize: 8,
        fontFamily: "DM Sans",
        fontWeight: 700,
        color: "#FFFFFF",
        backgroundColor: "#1A3A5C",
        paddingVertical: 3,
        paddingHorizontal: 8,
        borderRadius: 3,
        letterSpacing: 0.8,
      }}
    >
      OBRA PÚBLICA
    </Text>
  );
}

function PiePagina({ nombreProyecto }: { nombreProyecto: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text style={styles.textoFooter}>CÓMPUTO+ — Presupuestación de Obra</Text>
      <Text style={styles.textoFooter}>{nombreProyecto}</Text>
      <Text
        style={styles.textoFooter}
        render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
      />
    </View>
  );
}

/* ─── Documento principal ─────────────────────────────────── */
export function PresupuestoPDF({
  proyecto,
  modo = "abierto",
}: {
  proyecto: ProyectoConCapitulos;
  modo?: ModoPDF;
}) {
  const simbolo = simboloMoneda(proyecto.moneda);
  // Suma de cantidad×precioUnit de cada rubro — Costo Directo + Utilidad
  // (precioUnit ya no lleva Costos Indirectos adentro, ver
  // costoAgregado.ts). Matemáticamente igual a
  // costoDirectoAgregado+utilidadAgregada por construcción de esas 2
  // funciones; se sigue calculando así (no desde las props) porque
  // también sirve de denominador de "% incidencia" fila por fila, igual
  // que en la tabla de proyectos/[id]/page.tsx.
  const subtotalObra = proyecto.capitulos.reduce(
    (acc, cap) => acc + cap.rubros.reduce((a, r) => a + r.cantidad * r.precioUnit, 0),
    0
  );
  // Bloque de totales — mismo espejo que la cascada de tarjetas
  // (SeccionCostoPrecioFinal) y "Resumen del Presupuesto": Costo Directo,
  // Gastos Generales y Beneficio (Costos Indirectos + Utilidad
  // combinados, sin desglosar), Costo Total, IVA, Precio Final. Sin
  // efecto por ahora en este bloque (pendiente de rediseño, ver
  // ProyectoConCapitulos más arriba) — mismo criterio que la cascada y
  // Resumen, que tampoco los incluyen en su monto combinado.
  const costoDirecto = proyecto.costoDirectoAgregado;
  const montoGastosGeneralesYBeneficio = proyecto.costosIndirectosAgregados + proyecto.utilidadAgregada;
  const costoTotal = costoDirecto + montoGastosGeneralesYBeneficio;
  const montoIVA = calcularMontoIva(costoTotal, proyecto.costosIndirectosExento, proyecto.facturaConIva);
  const precioFinal = costoTotal + montoIVA;
  const esObraPublica = proyecto.tipoContratacion === "PUBLICA";
  const leyesSocialesPropietario =
    !esObraPublica && proyecto.montoImponibleMO != null ? proyecto.montoImponibleMO * (proyecto.aucPct ?? AUC_PCT_DEFAULT) : null;
  // Caja de Profesionales: misma base que el AUC; solo informativa.
  const tipoCaja = normalizarTipoCaja(proyecto.cajaProfesionalesTipo);
  const cajaProfesionales =
    !esObraPublica && proyecto.montoImponibleMO != null && tipoCaja !== "NO_APLICA"
      ? montoCajaProfesionales(proyecto.montoImponibleMO, tipoCaja)
      : null;
  // Obra pública: monto imponible (jornales declarados) × coeficiente BPS,
  // mismo cálculo que SeccionLeyesSocialesPublica. Lo paga el Estado al BPS.
  const coeficienteBps = proyecto.coeficienteBpsPublica ?? COEFICIENTE_BPS_OBRA_PUBLICA_DEFAULT;
  const leyesSocialesPublica =
    esObraPublica && proyecto.montoImponibleMO ? proyecto.montoImponibleMO * coeficienteBps : null;
  // Contrato en UR: Precio Final en pesos ÷ valor de la UR (null si falta).
  const precioFinalEnUR =
    esObraPublica && proyecto.monedaContrato === "UR"
      ? montoEnUR(proyecto.moneda === "USD" ? precioFinal * proyecto.tipoCambio : precioFinal, proyecto.valorUR)
      : null;
  const fechaUR = fmtFecha(proyecto.fechaValorUR);
  // AUC (leyesSocialesPropietario) — aporte aparte del propietario a BPS,
  // mensual, ligado al avance real de obra, no parte de lo que la empresa
  // factura (Ley 18.172, Título 10 exonera de IVA los servicios bajo
  // régimen AUC). Se muestra después de Precio Final, claramente
  // separado (ver JSX más abajo), nunca sumado al Precio Final.

  // Un título vacío (sin capítulos asignados) no imprime bloque ni consume
  // numeración — los números de título siempre reflejan lo que realmente
  // se ve en el PDF, recalculados en cada regeneración. Todo proyecto
  // tiene siempre ≥1 título (implícito o explícito, ver POST
  // /api/proyectos) — con ≤1 con contenido se exporta plano, sin ningún
  // rastro de título, igual que un proyecto simple de toda la vida; con
  // 2+ se agrupa (mismo criterio que proyectos/[id]/page.tsx).
  const titulosConCapitulos = proyecto.titulos
    .map((titulo) => ({ titulo, capitulos: proyecto.capitulos.filter((c) => c.tituloId === titulo.id) }))
    .filter((t) => t.capitulos.length > 0);
  const modoMultiTitulo = titulosConCapitulos.length >= 2;

  const datosSubtitulo = [proyecto.cliente, proyecto.tipo, proyecto.direccion]
    .filter(Boolean)
    .join("  ·  ");

  const memoriaBloques = proyecto.memoriaDescriptiva?.trim()
    ? parsearMemoriaDescriptiva(proyecto.memoriaDescriptiva)
    : [];

  const notasParrafos = proyecto.notasPresupuesto?.trim()
    ? parsearNotasPresupuesto(proyecto.notasPresupuesto)
    : [];

  return (
    <Document>
      <Portada proyecto={proyecto} />

      <Page size="A4" style={styles.page}>
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={styles.empresaNombre}>{proyecto.empresa?.nombre || "CÓMPUTO+"}</Text>
            {esObraPublica && <BadgeObraPublica />}
          </View>
          <Text style={styles.fecha}>Generado el {fechaHoy()}</Text>
        </View>
        <View style={{ flexDirection: "column", flex: 1 }}>
          <Text style={styles.tituloProyecto}>{proyecto.nombre}</Text>
          {proyecto.subtitulo ? (
            <Text style={{ fontSize: 10, color: "#64748B", marginTop: 6 }}>{proyecto.subtitulo}</Text>
          ) : null}
        </View>
        {datosSubtitulo ? <Text style={styles.subtitulo}>{datosSubtitulo}</Text> : null}
        <View style={styles.separador} />

        {/* Memoria Descriptiva — antes de la tabla de precios, ausente por
            completo si el proyecto todavía no la tiene generada/cargada, y
            también en modo "interno" (copia de trabajo propia, no es un
            documento de entrega). */}
        {modo !== "interno" && memoriaBloques.length > 0 && (
          <View style={styles.bloqueMemoria}>
            <Text style={styles.tituloMemoria}>Memoria del Presupuesto</Text>
            {memoriaBloques.map((b, i) => {
              if (b.tipo === "heading") {
                return (
                  <Text key={i} style={styles.memoriaHeading}>
                    {segmentosConNegrita(b.texto)}
                  </Text>
                );
              }
              if (b.tipo === "item") {
                return (
                  <Text key={i} style={styles.memoriaItem}>
                    {"•  "}
                    {segmentosConNegrita(b.texto)}
                  </Text>
                );
              }
              return (
                <Text key={i} style={styles.memoriaParrafo}>
                  {segmentosConNegrita(b.texto)}
                </Text>
              );
            })}
            <View style={styles.separadorMemoria} />
          </View>
        )}

        {/* Cuerpo — con 2+ títulos con contenido, agrupado (capítulos
            anidados, numerados N.M); con ≤1, plano: todos los capítulos
            del proyecto seguidos, numerados 01, 02... sin ningún header
            de título. */}
        {modoMultiTitulo
          ? titulosConCapitulos.map(({ titulo, capitulos }, tIdx) => (
              <BloqueTitulo
                key={titulo.id}
                titulo={titulo}
                numero={tIdx + 1}
                capitulos={capitulos}
                simbolo={simbolo}
                subtotalObra={subtotalObra}
                modo={modo}
              />
            ))
          : proyecto.capitulos.map((cap, i) => (
              <BloqueCapitulo
                key={cap.id}
                capitulo={cap}
                codigo={String(i + 1).padStart(2, "0")}
                simbolo={simbolo}
                subtotalObra={subtotalObra}
                modo={modo}
              />
            ))}

        {/* Bloque de totales — mismo espejo que la cascada de tarjetas y
            "Resumen del Presupuesto": Costo Directo, Gastos Generales y
            Beneficio (monto combinado), Costo Total, IVA, Precio Final
            (destacado). Sin sección numerada de "Gastos Generales" —
            pasó a ser una línea más de este bloque, no un capítulo. */}
        <View style={styles.bloqueFinal} wrap={false}>
          <View style={styles.separadorFinal} />
          <View style={styles.filaResumenLinea}>
            <Text style={styles.labelResumenLinea}>Costo Directo</Text>
            <Text style={styles.montoResumenLinea}>{fmtMonTotal(costoDirecto, simbolo)}</Text>
          </View>

          <View style={styles.filaResumenLinea}>
            <Text style={styles.labelResumenLinea}>Gastos Generales y Beneficio</Text>
            <Text style={styles.montoResumenLinea}>{fmtMonTotal(montoGastosGeneralesYBeneficio, simbolo)}</Text>
          </View>

          <View style={styles.filaResumenLinea}>
            <Text style={styles.labelResumenLinea}>Costo Total</Text>
            <Text style={styles.montoResumenLinea}>{fmtMonTotal(costoTotal, simbolo)}</Text>
          </View>

          <View style={styles.filaResumenLinea}>
            <Text style={styles.labelResumenLinea}>{proyecto.facturaConIva ? "IVA (22%)" : "IVA"}</Text>
            <Text style={styles.montoResumenLinea}>{proyecto.facturaConIva ? fmtMonTotal(montoIVA, simbolo) : "No corresponde"}</Text>
          </View>

          <View style={styles.separadorTotal} />
          <View style={styles.filaTotalGeneral}>
            <Text style={styles.labelTotalGeneral}>Precio Final</Text>
            <Text style={styles.montoTotalGeneral}>{fmtMonTotal(precioFinal, simbolo)}</Text>
          </View>

          {precioFinalEnUR != null && (
            <View style={styles.filaPlazo}>
              <Text style={styles.labelPlazo}>
                Equivalente en UR{fechaUR ? ` (valor BCU al ${fechaUR}: $ ${fmtNumDecimal(proyecto.valorUR ?? 0)})` : ` (valor de la UR: $ ${fmtNumDecimal(proyecto.valorUR ?? 0)})`}
              </Text>
              <Text style={[styles.montoPlazo, { fontFamily: "DM Sans", fontWeight: 700, color: "#1A3A5C" }]}>
                = {fmtUR(precioFinalEnUR)} UR
              </Text>
            </View>
          )}

          {proyecto.diasObra > 0 && (
            <View style={styles.filaPlazo}>
              <Text style={styles.labelPlazo}>Días Estimados de Obra</Text>
              <Text style={styles.montoPlazo}>
                {fmtNum(proyecto.diasObra)} día{Math.round(proyecto.diasObra) !== 1 ? "s" : ""}{" "}
                (basados en una plantilla de dos a tres personas trabajando en simultáneo)
              </Text>
            </View>
          )}

          {proyecto.diasLaborales != null && (
            <View style={styles.filaPlazo}>
              <Text style={styles.labelPlazo}>Plazo de obra</Text>
              <Text style={styles.montoPlazo}>
                {proyecto.plazoObra != null ? `${fmtNum(proyecto.plazoObra)} días corridos / ` : ""}
                {fmtNum(proyecto.diasLaborales)} días laborales
              </Text>
            </View>
          )}
        </View>

        {/* Leyes Sociales/BPS — claramente separado de Precio Final, no
            sandwiched entre IVA y el total (como estaba antes). Nunca se
            suma a Precio Final: aporte aparte del propietario a BPS.
            !! en vez de != null — mismo criterio que el header de
            SeccionLeyesSociales.tsx: si el monto es 0 (no configurado o
            imponible en $0), no se muestra "$0", se oculta la fila. */}
        {!!leyesSocialesPropietario && (
          <View style={styles.bloqueFinal} wrap={false}>
            <View style={styles.separadorFinal} />
            <View style={styles.filaResumenLinea}>
              <Text style={styles.labelResumenLinea}>LEYES SOCIALES/BPS</Text>
              <Text style={styles.montoResumenLinea}>{fmtMonTotal(leyesSocialesPropietario, simbolo)}</Text>
            </View>
            {!!cajaProfesionales && (
              <View style={styles.filaResumenLinea}>
                <Text style={styles.labelResumenLinea}>
                  CAJA DE PROFESIONALES ({CAJA_PROFESIONALES_ETIQUETA[tipoCaja].split(" (")[0].toUpperCase()} {CAJA_PROFESIONALES_PCT[tipoCaja]}%)
                </Text>
                <Text style={styles.montoResumenLinea}>{fmtMonTotal(cajaProfesionales, simbolo)}</Text>
              </View>
            )}
          </View>
        )}

        {/* Obra pública: en lugar del bloque AUC, monto imponible × coeficiente
            BPS. Tampoco se suma a Precio Final: lo paga el Estado al BPS. */}
        {!!leyesSocialesPublica && (
          <View style={styles.bloqueFinal} wrap={false}>
            <View style={styles.separadorFinal} />
            <View style={styles.filaPlazo}>
              <Text style={styles.labelPlazo}>Monto imponible (jornales declarados)</Text>
              <Text style={styles.montoPlazo}>{fmtMonTotal(proyecto.montoImponibleMO ?? 0, simbolo)}</Text>
            </View>
            <View style={styles.filaPlazo}>
              <Text style={styles.labelPlazo}>Coeficiente BPS</Text>
              <Text style={styles.montoPlazo}>{fmtNumCantidad(coeficienteBps * 100)}%</Text>
            </View>
            <View style={styles.filaResumenLinea}>
              <Text style={styles.labelResumenLinea}>LEYES SOCIALES/BPS — OBRA PÚBLICA</Text>
              <Text style={styles.montoResumenLinea}>{fmtMonTotal(leyesSocialesPublica, simbolo)}</Text>
            </View>
            <Text style={{ fontSize: 8, color: "#64748B", paddingHorizontal: 6, marginTop: 2 }}>
              Las paga el Estado directamente al BPS sobre los jornales reales declarados (Decreto-Ley 14.411). No
              aplica AUC y no se suman al Precio Final.
            </Text>
          </View>
        )}

        <View style={styles.bloqueGarantias} wrap={false}>
          <View style={styles.separadorGarantias} />
          <Text style={styles.tituloGarantias}>Garantías</Text>

          {proyecto.garantiaFielCumplimiento ? (
            <View style={styles.itemGarantia}>
              <Text style={styles.labelGarantia}>Garantía de fiel cumplimiento</Text>
              <Text style={styles.textoGarantia}>{proyecto.garantiaFielCumplimiento}</Text>
            </View>
          ) : null}

          {proyecto.garantiaViciosOcultos ? (
            <View style={styles.itemGarantia}>
              <Text style={styles.labelGarantia}>Garantía por vicios ocultos</Text>
              <Text style={styles.textoGarantia}>{proyecto.garantiaViciosOcultos}</Text>
            </View>
          ) : null}

          <View style={styles.itemGarantia}>
            <Text style={styles.labelGarantia}>
              Responsabilidad por defectos de construcción (Art. 1844)
            </Text>
            <Text style={styles.textoGarantia}>
              {proyecto.garantiaResponsabilidad || TEXTO_LEGAL_RESPONSABILIDAD_DEFAULT}
            </Text>
          </View>
        </View>

        {/* Notas — mismo criterio de visibilidad que Memoria Descriptiva
            (oculta en modo "interno", copia de trabajo propia). Texto
            plano simple, sin headings/negrita/listas. */}
        {modo !== "interno" && notasParrafos.length > 0 && (
          <View style={styles.bloqueNotas} wrap={false}>
            <View style={styles.separadorNotas} />
            <Text style={styles.tituloNotas}>Notas</Text>
            {notasParrafos.map((linea, i) => (
              <Text key={i} style={styles.textoNota}>
                {linea}
              </Text>
            ))}
          </View>
        )}

        <PiePagina nombreProyecto={proyecto.nombre} />
      </Page>
    </Document>
  );
}
