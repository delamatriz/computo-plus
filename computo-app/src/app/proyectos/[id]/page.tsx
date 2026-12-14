"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { motion, AnimatePresence, useDragControls } from "framer-motion";
import * as XLSX from "xlsx-js-style";
import {
  ChevronRight,
  ChevronDown,
  Plus,
  Download,
  FileSpreadsheet,
  Pencil,
  X,
  LayoutList,
  Trash2,
  Loader2,
  AlertTriangle,
  Info,
  RefreshCw,
  HardHat,
  Lock,
  LockOpen,
  Clock,
  Bookmark,
  BookmarkPlus,
  BookmarkCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { textoFuente, type DatosFuente } from "@/lib/fuentePrecio";
import { useRolUsuario, useSuperadmin } from "@/hooks/useSuperadmin";
import { costoUnitEfectivo, manoObraIncluida, sumEquipos, sumManoObra, tieneMaterialPiedra, recalcularMaterialesPorPiedra, calcularPrecioUnitario, montoAportesPatronales, sumarAportesPatronalesPct, sumMateriales, precioMaterialSinIva, APORTES_PATRONALES_PCT_LEGAL_DEFAULT } from "@/lib/apu-calc";
import { computarMaterialesGlobales, computarMaterialesPorCapitulo } from "@/lib/materialesGlobales";
import { COL_ICONO, GRID_CAPITULO, GRID_RUBRO } from "@/lib/layoutTablaPresupuesto";
import { calcularDiasObra } from "@/lib/diasObra";
import { calcularJornalesPorCategoria } from "@/lib/jornalesPorCategoria";
import { fmtDecimalUY, fmtRendimiento } from "@/lib/formatoNumeros";
import { LEYES_SOCIALES_DEFAULTS_FRACCION } from "@/lib/aportesPatronales";
import { normalizarTipoCaja } from "@/lib/cajaProfesionales";
import { calcularCostoDirectoAgregado, calcularCostosIndirectosAgregados, calcularCostosIndirectosExento, calcularUtilidadAgregada, costoDirectoUnitario, calcularMontoIva } from "@/lib/costoAgregado";
import { calcularImprevistos } from "@/lib/gastosGenerales";
import { AUC_PCT_DEFAULT, COEFICIENTE_BPS_OBRA_PUBLICA_DEFAULT } from "@/lib/auc";
import { fmtUR, montoEnUR } from "@/lib/monedaUR";
import { convenioPosiblementeDesactualizado, mensajeAvisoConvenio } from "@/lib/convenioSunca";
import SeccionLeyesSociales, { LeyesSocialesData } from "@/components/SeccionLeyesSociales";
import SeccionLeyesSocialesPublica from "@/components/SeccionLeyesSocialesPublica";
import SeccionResumenPresupuesto from "@/components/SeccionResumenPresupuesto";
import SeccionGastosGeneralesUtilidades, {
  CategoriaGastoGeneral,
  ModoGastosGenerales,
  ItemGastoGeneral,
} from "@/components/SeccionGastosGeneralesUtilidades";
import { TarjetaCostoDirecto, TarjetaCostoTotalPrecioFinal } from "@/components/SeccionCostoPrecioFinal";
import ControlDescuentoIva from "@/components/ControlDescuentoIva";
import SeccionGarantias from "@/components/SeccionGarantias";
import SeccionNotas from "@/components/SeccionNotas";
import SeccionEstimacionCalculoRapido from "@/components/SeccionEstimacionCalculoRapido";
import SeccionDiasDeObra from "@/components/SeccionDiasDeObra";
import SeccionMaterialesManoObra from "@/components/SeccionMaterialesManoObra";
import SeccionCertificaciones from "@/components/SeccionCertificaciones";
import SeccionDocumentosObra from "@/components/SeccionDocumentosObra";
import ResumenObra from "@/components/ResumenObra";
import SeccionPlanillaJornales from "@/components/SeccionPlanillaJornales";
import SeccionBitacora from "@/components/SeccionBitacora";
import SeccionPersonalObra from "@/components/SeccionPersonalObra";
import SeccionSubcontratistas from "@/components/SeccionSubcontratistas";
import SeccionOrdenesCompra from "@/components/SeccionOrdenesCompra";
import SeccionContratoObra from "@/components/SeccionContratoObra";
import SeccionTramitesLegales from "@/components/SeccionTramitesLegales";
import SeccionComparativoOfertas from "@/components/SeccionComparativoOfertas";
import SeccionCronograma from "@/components/SeccionCronograma";
import SeccionControlCostos from "@/components/SeccionControlCostos";
import SeccionFlujoCaja from "@/components/SeccionFlujoCaja";
import SeccionCierreObra from "@/components/SeccionCierreObra";
import SeccionLiquidacionFinal from "@/components/SeccionLiquidacionFinal";
import SeccionDocumentosPostObra from "@/components/SeccionDocumentosPostObra";
import SeccionPartidasFaltantes from "@/components/SeccionPartidasFaltantes";
import SeccionComputoGlobalMateriales from "@/components/SeccionComputoGlobalMateriales";
import SeccionMemoriaDescriptiva from "@/components/SeccionMemoriaDescriptiva";
import SeccionActualizacionPrecios from "@/components/SeccionActualizacionPrecios";
import SeccionDocumentacionLlamado from "@/components/SeccionDocumentacionLlamado";
import { SelectorCapitulosEstandar, type CapituloSeleccionable } from "@/components/SelectorCapitulosEstandar";
import { BadgeVerificacion } from "@/components/BadgeVerificacion";
import { NotaInfoIcono } from "@/components/NotaInfoIcono";
import { nombreDesdeTexto, PREFIJO_NOMBRE_FORMULA } from "@/lib/nombreDesdeTexto";
import { capitalizarDescripcion } from "@/lib/capitalizarDescripcion";
import { nombreProyectoParaMostrar } from "@/lib/resumenProyecto";
import { TIPO_CAMBIO_REFERENCIA } from "@/lib/tipoCambioReferencia";
import { PALETA } from "@/lib/paletaPresupuesto";
import { esBloqueoDeCuenta, esErrorAcceso, type ErrorAcceso } from "@/lib/accesoCliente";
import { AvisoAcceso } from "@/components/acceso/AvisoAcceso";
import { PanelMisRubros } from "@/components/mi-biblioteca/PanelMisRubros";
import { SkeletonPresupuesto } from "@/components/layout/Skeletons";
import type { SubrubroEmpresa } from "@/components/mi-biblioteca/DescompuestoEmpresa";

// JSON de una función asistida: null si falló; si el motivo es el cupo de la
// prueba o una función no disponible, se lo pasa a onAcceso para avisarlo en
// pantalla en vez de fallar en silencio.
async function jsonAsistido<T>(r: Response, onAcceso: (e: ErrorAcceso) => void): Promise<T | null> {
  const data = await r.json().catch(() => null);
  if (r.ok) return data as T;
  // Prueba vencida / cuenta bloqueada: lo avisa AvisoCuentaBloqueada (global).
  if (esErrorAcceso(data) && !esBloqueoDeCuenta(data)) onAcceso(data);
  return null;
}

// SeccionMetrajesPresupuesto (vía SeccionPlanos/VisorPlano) importa react-pdf
// (pdf.js), que revienta con "DOMMatrix is not defined" si su módulo se
// evalúa en el servidor. Esta página es "use client" pero de todos modos se
// renderiza una vez en el servidor para el HTML inicial — con ssr:false
// nunca se evalúa ahí, solo en el browser (mismo criterio que ya usaba la
// vieja página /proyectos/[id]/metrajes).
const SeccionMetrajesPresupuesto = dynamic(
  () => import("@/components/metrajes/SeccionMetrajesPresupuesto"),
  {
    ssr: false,
    loading: () => (
      <div className="bg-white rounded-[16px] border border-slate-300 shadow-sm p-4 mb-6">
        <p className="text-sm text-slate-400">Cargando…</p>
      </div>
    ),
  }
);

/* ─── Tipo Proyecto ───────────────────────────────────────── */
interface ProyectoData {
  id: string;
  nombre: string;
  cliente: string;
  tipo: string;
  // Descripción de los trabajos del proyecto (la misma que se carga en el
  // asistente de "Nuevo proyecto").
  descripcion?: string;
  tipoContratacion?: string;
  // Obra pública — moneda del contrato ("PESOS" | "UR") y valor de la UR en
  // pesos (se cargan en /editar). Ver Proyecto.monedaContrato en schema.prisma.
  monedaContrato?: string;
  valorUR?: number | null;
  fechaValorUR?: string | null;
  // IVA de compras de materiales — valor inicial de los rubros nuevos (ver
  // Proyecto.descuentaIvaCompras en schema.prisma).
  descuentaIvaCompras?: boolean;
  // false = no suma IVA al final (ver Proyecto.facturaConIva).
  facturaConIva?: boolean;
  estado: keyof typeof ESTADOS;
  moneda: string;
  area: number;
  direccion: string;
  memoriaDescriptiva?: string | null;
  notasPresupuesto?: string | null;
  resumenCalculoRapido?: string | null;
  textoOriginalCalculoRapido?: string | null;
  // Desglose por capítulo de Cálculo Rápido guardado en el anteproyecto (ver Proyecto.calculoRapidoResultado)
  calculoRapidoResultado?: unknown[] | null;
  createdAt?: string | null;
  fechaBaseIndice?: string | null;
  ultimaActualizacionIndice?: string | null;
  generandoRubros?: boolean;
  incluyeIVA?: boolean;
  gastosGeneralesItems?: ItemGastoGeneral[];
  // Default de GG%/Utilidad% para rubros nuevos, y desglose del modo
  // Detallado — ver SeccionGastosGeneralesUtilidades.tsx. null/undefined en
  // los %s = comportamiento histórico (15/10).
  gastosGeneralesPctDefault?: number | null;
  utilidadPctDefault?: number | null;
  // Reserva para imprevistos (% sobre Costo Directo) — null = 0%. Ver
  // Proyecto.imprevistosPct en schema.prisma.
  imprevistosPct?: number | null;
  modoGastosGenerales?: ModoGastosGenerales;
  gastosGeneralesDetallado?: CategoriaGastoGeneral[] | null;
  // Se carga desde /editar — acá es de solo lectura, mostrada al pie del
  // presupuesto junto a donde eventualmente va a vivir el Plazo de obra
  // calculado (ver placeholder más abajo, todavía sin implementar).
  fechaInicio?: string | null;
  plazoObra?: number | null;
  diasLaborales?: number | null;
  // "Forma de realización de la obra" — igual que fechaInicio, se carga
  // desde /editar, acá es de solo lectura. La Cuantía (Menor/Mayor) que se
  // muestra junto a esto NO vive en este campo — se recalcula siempre a
  // partir del presupuesto vigente (ver computarCuantiaObra más abajo).
  modalidadEjecucion?: string | null;
  garantiaFielCumplimiento?: string | null;
  garantiaViciosOcultos?: string | null;
  garantiaResponsabilidad?: string | null;
  garantiaFielCumplimientoVence?: string | null;
  garantiaViciosOcultosVence?: string | null;
  garantiaResponsabilidadVence?: string | null;
  fechaUltimaEntrega?: string | null;
}

/* ─── Tipos base ──────────────────────────────────────────── */
// Estado de "campo numérico en edición" — guarda además el texto crudo que
// se está tipeando, no solo qué fila está en foco. Necesario para no
// reconstruir el valor mostrado desde el número ya parseado en cada tecla:
// eso es lo que borraba el separador decimal recién tipeado ("." o ",")
// antes de que el usuario terminara de escribirlo — parseFloat("2.") es
// válido y da 2, así que re-mostrar String(2) hacía desaparecer el punto
// a mitad de tipeo (bug real: "2.5" tipeado de a un carácter terminaba
// guardando 25). Mismo shape reusado en los 5 campos afectados (Cantidad,
// Precio Unitario del rubro, jornalRef, costoUnit, costoUnitPropio).
type EdicionNumerica = { id: string; texto: string } | null;

interface Rubro {
  id: string;
  codigo?: string;
  descripcion: string;
  unidad: string;
  cantidad: number | null;
  precioUnit: number | null;
  // Snapshot de precioUnit al último "Entregar" — null = rubro nuevo,
  // agregado después de esa entrega (ver lib/recalcularPrecioRubro.ts).
  precioCongelado?: number | null;
  trabajoEnAltura?: boolean;
  // Cronograma a nivel rubro — ver Capitulo.fechaInicio/fechaFin arriba,
  // mismo patrón (nullable, hereda del capítulo cuando no está cargada).
  fechaInicio?: string | null;
  fechaFin?: string | null;
}

interface Capitulo {
  id: string;
  nombre: string;
  codigo?: string;
  color?: string;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  rubros: Rubro[];
  // Fase 2, Etapa 4/5 — FK al catálogo canónico. Ya viene en la respuesta
  // de /api/proyectos/[id] hoy (Prisma incluye todos los escalares), solo
  // faltaba declararlo acá para poder leerlo.
  capituloCatalogoId?: string | null;
  // Título al que pertenece — todo capítulo tiene siempre uno (ver model
  // Titulo en schema.prisma). Opcional/nullable acá solo por el tipado
  // laxo del fetch inicial, nunca es null en la práctica.
  tituloId?: string | null;
}

// Agrupador opcional de capítulos dentro de un proyecto — un Proyecto
// puede tener varios Títulos, cada uno con varios Capítulos adentro. Sin
// estado propio: todo el proyecto se entrega/congela junto (ver
// "Entregar"), un Título es puro agrupamiento visual/de export.
interface Titulo {
  id: string;
  nombre: string;
  orden: number;
  color?: string;
}

interface SubrubroEstandar {
  id: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  precioUY: number;
  fechaBase: string;
  aportesSociales: number;
  tieneApuEstandar?: boolean;
  // Advertencia interna para quien arma el presupuesto (SubrubroEstandar.
  // notasInternas). Solo se muestra como tooltip en este panel — nunca se
  // copia al Rubro del proyecto ni sale en ningún documento.
  notasInternas?: string | null;
  // Fase 2 — FK al catálogo canónico (ver FASE2-DISENO-UNIFICACION-TAXONOMIAS.md)
  capituloId?: string | null;
  subcapituloId?: string | null;
  // Fase 2, Etapa 6a — nombre del subcapítulo resuelto vía subcapituloId
  // (relación), en vez de leer el string subcapitulo directo.
  subcapituloNombre?: string | null;
  // Precio con que entraría a ESTE proyecto si se agrega ahora (precios de
  // hoy, IVA de materiales, aportes y Utilidad del proyecto), en pesos — ver
  // GET /api/proyectos/[id]/precios-catalogo. null/ausente: se usa precioUY.
  precioProyecto?: number | null;
}

// Fase 2 — catálogo canónico (CapituloCatalogo/SubcapituloCatalogo),
// tal como lo devuelve /api/catalogo-capitulos.
interface SubcapituloCatalogoInfo {
  id: string;
  nombre: string;
}
interface CapituloCatalogoInfo {
  id: string;
  nombre: string;
  subcapitulos: SubcapituloCatalogoInfo[];
}

// Unidades estándar para el selector de unidad del rubro — evita texto
// libre que termine con la misma unidad escrita distinto (ej. "m²" vs "M2").
const UNIDADES_ESTANDAR = ["M2", "M3", "ML", "KG", "TN", "GL", "U", "JORNADA"];

// toUpperCase() no convierte "²"/"³" (no son letras) — se reemplazan
// explícitamente para reconocer "m²" como "M2".
// Mismos criterios que guardar-en-mi-biblioteca y guardar-en-biblioteca para detectar duplicados.
function normalizarTextoBiblioteca(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}
function claveBibliotecaGlobal(capituloId: string | null | undefined, unidad: string, descripcion: string): string {
  return `${capituloId ?? ""}|${unidad.trim().toLowerCase()}|${normalizarTextoBiblioteca(descripcion)}`;
}

function normalizarUnidad(unidad: string): string {
  return unidad.toUpperCase().replace(/²/g, "2").replace(/³/g, "3");
}

// CAPITULOS_SAU/obtenerMapeoSAU viven en src/lib/capitulosSau.ts. Desde la
// Etapa 6b ya no se consumen acá (el fallback por alias se eliminó junto
// con las columnas string de SubrubroEstandar) — el único consumidor que
// queda es resolverCapituloCatalogoId() en el servidor, al crear un
// capítulo real (Etapa 5, Paso 1).

/* ─── Tipos APU ───────────────────────────────────────────── */
interface ComponenteInsumo {
  id: string;
  descripcion: string;
  unidad: string;
  rendimientoPorUnidad: number;
  precioUnit?: number;
}

interface InsumoAPU {
  id: string;
  descripcion: string;
  unidad: string;
  rendimiento: number;
  precioUnit: number;
  componentes?: ComponenteInsumo[];
  precioEstimadoIA?: boolean; // precio recién estimado por IA, aún no confirmado por el usuario
  // Vínculo REAL y durable con PrecioMTOP.id (ver MaterialAPU.precioMTOPId en
  // schema.prisma y la investigación de matching por texto). null/undefined = material
  // agregado a mano ("+ Agregar manualmente sin buscar") o cuya
  // descripción se editó después de haberse agregado del catálogo (ver
  // updateMat). Todavía NO se usa para resolver precios — sincronizarPrecioMTOP/
  // resolverPreciosVigentes siguen matcheando por texto (Paso C, pendiente).
  precioMTOPId?: string | null;
  // Propagado desde PrecioMTOP.motivoVerificacion al clonar desde la
  // biblioteca — ver BadgeVerificacion. null/undefined = sin motivo
  // conocido (cae al mensaje genérico "Precio incompleto").
  motivoVerificacion?: string | null;
  // Mismo origen que motivoVerificacion, agregados después — sin estos,
  // BadgeVerificacion no puede distinguir "Pendiente de verificar" (sin
  // motivo, sin fecha) de "genuinamente verificado" (sin motivo, con
  // fecha) acá en DrawerAPU.
  proveedor?: string | null;
  // Nota de procedencia/metodología cuando el precio no viene de un
  // proveedor comercial real (ver investigación proveedor/notaProcedencia)
  // — mismo criterio que proveedor para BadgeVerificacion.
  notaProcedencia?: string | null;
  fechaUltimaVerificacion?: string | null;
  // Fila del catálogo vinculada (precioMTOPId), solo para mostrar la fuente del
  // precio con el mismo criterio que /materiales (lib/fuentePrecio.ts). La trae
  // el GET del proyecto/APU o el buscador del catálogo; el PUT no la guarda.
  precioMTOP?: FilaCatalogoVinculada | null;
}

// Fila del catálogo vinculada a un material del APU. Los campos de
// verificación los traen el GET del proyecto/APU y, desde 235f060, también el
// buscador del catálogo (agregarDesdeMTOP: motivoVerificacion,
// fechaUltimaVerificacion y requiereVerificacion). Siguen siendo opcionales
// por las dudas: si alguno no llega, estadoVerificacion cae a las copias.
type FilaCatalogoVinculada = DatosFuente & {
  requiereVerificacion?: boolean;
  motivoVerificacion?: string | null;
  fechaUltimaVerificacion?: string | null;
};

// Estado de verificación de un material del APU para el badge y el reloj de
// la lista. Vinculado al catálogo (y con el estado ya traído) → el VALOR VIVO
// del catálogo, aunque sea null: un motivo resuelto en el catálogo no tiene
// que reaparecer desde la copia vieja del material. Sin vínculo (escrito a
// mano, sugerido por IA sin match) → las copias guardadas en el material.
function estadoVerificacion(m: InsumoAPU): {
  requiereVerificacion: boolean;
  motivoVerificacion: string | null;
  fechaUltimaVerificacion: string | null;
} {
  const p = m.precioMTOP;
  if (p && p.requiereVerificacion !== undefined) {
    return {
      requiereVerificacion: p.requiereVerificacion,
      motivoVerificacion: p.motivoVerificacion ?? null,
      fechaUltimaVerificacion: p.fechaUltimaVerificacion ?? null,
    };
  }
  return {
    requiereVerificacion: false,
    motivoVerificacion: m.motivoVerificacion ?? null,
    fechaUltimaVerificacion: m.fechaUltimaVerificacion ?? null,
  };
}

// Motivos que ya tienen su propio badge en BadgeVerificacion (no cuentan como
// "Sin verificar" en el reloj de la lista). Duplicado a propósito: mantener en
// sync con ETIQUETAS_MOTIVO_ESPECIFICO de BadgeVerificacion.tsx.
const MOTIVOS_CON_BADGE_PROPIO = ["variacion_alta", "producto_no_encontrado", "fuente_no_disponible", "sin_costo_referencia"];

// Mismo criterio que el badge "Sin verificar": proveedor o nota, sin fecha de
// verificación, sin alerta propia ni marca de revisión.
function materialSinVerificar(m: InsumoAPU): boolean {
  const e = estadoVerificacion(m);
  return (
    !!(m.proveedor || m.notaProcedencia) &&
    !e.fechaUltimaVerificacion &&
    !e.requiereVerificacion &&
    e.motivoVerificacion !== "sin_precio_referencia" &&
    !MOTIVOS_CON_BADGE_PROPIO.includes(e.motivoVerificacion ?? "")
  );
}

// Fuente del precio de un material del APU ("Fuente MTOP", "Estimado por
// CÓMPUTO+", proveedor…). Con la fila del catálogo, el mismo texto que la
// columna FUENTE de /materiales; sin ella (material sugerido por IA o clonado
// sin vínculo) se decide con el proveedor/nota copiados al material. Un
// material escrito a mano, sin nada de eso, no muestra fuente.
function fuenteDelMaterial(m: InsumoAPU): string | null {
  if (m.precioMTOP) return textoFuente(m.precioMTOP);
  if (m.proveedor || m.notaProcedencia) {
    return textoFuente({ codigo: "", numeroLista: 0, proveedor: m.proveedor ?? null, notaProcedencia: m.notaProcedencia ?? null });
  }
  return null;
}

// Material tal como lo devuelve /api/rubros/[id]/sugerir-apu (MaterialGenerado
// en lib/apu.ts): los campos de catálogo vienen solo si la IA eligió un
// material que coincide exacto con un PrecioMTOP.
interface MaterialSugerido {
  descripcion: string;
  unidad: string;
  rendimiento: number;
  precioUnit: number;
  precioMTOPId?: string | null;
  proveedor?: string | null;
  notaProcedencia?: string | null;
  motivoVerificacion?: string | null;
  fechaUltimaVerificacion?: string | null;
}

// Material sugerido por IA → estado local del APU. Conserva el vínculo con el
// catálogo: si se perdiera acá, el primer autosave (PUT del APU, que guarda
// precioMTOPId ?? null) lo borraría de la base.
function insumoDesdeSugerencia(m: MaterialSugerido, i: number): InsumoAPU {
  return {
    id: `ai-mat-${i}`,
    descripcion: m.descripcion,
    unidad: m.unidad,
    rendimiento: m.rendimiento,
    precioUnit: m.precioUnit,
    precioMTOPId: m.precioMTOPId ?? null,
    proveedor: m.proveedor ?? null,
    notaProcedencia: m.notaProcedencia ?? null,
    motivoVerificacion: m.motivoVerificacion ?? null,
    fechaUltimaVerificacion: m.fechaUltimaVerificacion ?? null,
  };
}

interface PrecioMTOPResult {
  id: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  precioUnitario: number;
  numeroLista: number;
  proveedor: string | null;
  notaProcedencia: string | null;
  motivoVerificacion?: string | null;
  fechaUltimaVerificacion?: string | null;
  requiereVerificacion?: boolean;
}

interface PrecioEquipoResult {
  id: string;
  codigo: string;
  descripcion: string;
  unidad: string;
  precioHora: number;
}

interface ManoObraAPU {
  id: string;
  categoria: string;
  jornadaHs: number;
  rendimiento: number;
  jornalRef: number;
  equipoRelacionadoId?: string | null; // vincula esta línea al armado/desarme de un equipo
}

/* ─── Categoría laboral SUNCA ─────────────────────────────── */
interface CategoriaLaboral {
  id: string;
  nombre: string;
  categoria: string;
  jornal: number;
}

type ModoCosteoEquipo = "ALQUILADO" | "PROPIO_CON_COSTO" | "PROPIO_SIN_COSTO";

interface EquipoAPU {
  id: string;
  descripcion: string;
  unidad: string;
  rendimiento: number;
  costoUnit: number;
  modoCosteo?: ModoCosteoEquipo;
  costoUnitPropio?: number | null;
  // "sin_costo_referencia" si no matcheó ningún PrecioEquipo al clonar
  // desde la biblioteca — ver BadgeVerificacion.
  motivoVerificacion?: string | null;
}

interface APU {
  materiales: InsumoAPU[];
  manoObra: ManoObraAPU[];
  equipos: EquipoAPU[];
  gastosGeneralesPct: number;
  utilidadPct: number;
  // Candado de Utilidad — si es true, este rubro NO se toca cuando se
  // propaga un cambio general de Utilidad desde "Gastos Generales y
  // Beneficio" (ver botón "Aplicar a rubros existentes" en
  // SeccionGastosGeneralesUtilidades.tsx y
  // POST /api/proyectos/[id]/propagar-utilidad). Opcional/undefined se
  // trata como false en todos los call sites — ver ?? false.
  utilidadFija?: boolean;
  // % de Aportes Patronales BPS (Empresa paga), aplicado solo sobre Mano de
  // Obra dentro de Costo Directo — congelado al crearse el APU, igual que
  // gastosGeneralesPct/utilidadPct (ver montoAportesPatronales en apu-calc.ts).
  aportesPatronalesPct: number;
  // true = los materiales cuentan sin IVA (precio de barraca ÷ 1,22) —
  // congelado por APU, igual que aportesPatronalesPct (ver
  // APU.descuentaIvaMateriales en schema.prisma y sumMateriales).
  descuentaIvaMateriales: boolean;
  // % de piedra bruta sobre 1 m3 en hormigón ciclópeo — solo relevante si
  // hay un material "Piedra bruta" en la lista (ver tieneMaterialPiedra).
  porcentajePiedra?: number;
  // Dosificación de la mezcla del rubro (ej. "1:2:3" cemento:arena:piedra)
  // — propiedad de la mezcla completa, no de cada material por separado.
  // Antes vivía como columna por-material (InsumoAPU.dosificacion), quitada
  // porque 0 de 100 materiales reales la tenían cargada nunca.
  dosificacion?: string | null;
}

/* ─── Datos de prueba ─────────────────────────────────────── */
const PROYECTO = {
  id: "1",
  nombre: "Vivienda unifamiliar — Pocitos",
  cliente: "Familia González",
  tipo: "Vivienda unifamiliar",
  descripcion: "",
  tipoContratacion: "PRIVADA",
  monedaContrato: "PESOS",
  valorUR: null as number | null,
  fechaValorUR: null as string | null,
  estado: "EN_CURSO" as const,
  moneda: "USD",
  area: 120,
  direccion: "Bulevar España 2345, Montevideo",
  memoriaDescriptiva: null as string | null,
  notasPresupuesto: null as string | null,
  resumenCalculoRapido: null as string | null,
  textoOriginalCalculoRapido: null as string | null,
  createdAt: null as string | null,
  fechaInicio: null as string | null,
  fechaBaseIndice: null as string | null,
  ultimaActualizacionIndice: null as string | null,
  garantiaFielCumplimiento: null as string | null,
  garantiaViciosOcultos: null as string | null,
  garantiaResponsabilidad: null as string | null,
  garantiaFielCumplimientoVence: null as string | null,
  garantiaViciosOcultosVence: null as string | null,
  garantiaResponsabilidadVence: null as string | null,
  modalidadEjecucion: null as string | null,
};

const ESTADOS = {
  EN_CURSO:     { label: "En curso",     color: "#2563EB", bg: "#EFF6FF" },
  ANTEPROYECTO: { label: "Anteproyecto", color: "#7C3AED", bg: "#F5F3FF" },
  FINALIZADO:   { label: "Finalizado",   color: "#16A34A", bg: "#F0FDF4" },
  PAUSADO:      { label: "Pausado",      color: "#D97706", bg: "#FFFBEB" },
};

/* ─── Helpers ─────────────────────────────────────────────── */
function totalRubro(r: Rubro): number {
  if (r.cantidad == null || r.precioUnit == null) return 0;
  return r.cantidad * r.precioUnit;
}

function totalCapitulo(cap: Capitulo): number {
  return cap.rubros.reduce((s, r) => s + totalRubro(r), 0);
}

/** Un capítulo se considera "vacío" si no tiene ningún rubro cargado */
function capituloVacio(cap: Capitulo): boolean {
  return cap.rubros.length === 0;
}

/** Costo total de mano de obra del proyecto — recorre capitulos → rubros →
 * apuData[rubro.id] y acumula sumManoObra(apu.manoObra, apu.equipos) por la
 * cantidad del rubro. Usa valores VIVOS del APU, no precioCongelado (que es
 * un precio unitario ya mezclado materiales+MO+equipos, sin componente de
 * mano de obra aislable) — mismo patrón que computarMaterialesGlobales,
 * para mano de obra en vez de materiales. */
function computarCostoManoObraTotal(capitulos: Capitulo[], apuData: Record<string, APU>): number {
  let total = 0;
  for (const cap of capitulos) {
    for (const rubro of cap.rubros) {
      const apu = apuData[rubro.id];
      if (!apu || rubro.cantidad == null) continue;
      total += sumManoObra(apu.manoObra, apu.equipos) * rubro.cantidad;
    }
  }
  return total;
}

interface DesgloseMOCapitulo {
  capituloId: string;
  nombre: string;
  codigo?: string;
  monto: number;
}

/** Mismo cálculo que computarCostoManoObraTotal, agrupado por capítulo en
 *  vez de sumado en un solo número — para el desglose expandible de
 *  "Monto imponible mano de obra" en Leyes Sociales. Sobre datos ya
 *  cargados en memoria (capitulos + apuData), sin consulta nueva. */
function computarMOTotalPorCapitulo(capitulos: Capitulo[], apuData: Record<string, APU>): DesgloseMOCapitulo[] {
  return capitulos
    .map((cap) => {
      let monto = 0;
      for (const rubro of cap.rubros) {
        const apu = apuData[rubro.id];
        if (!apu || rubro.cantidad == null) continue;
        monto += sumManoObra(apu.manoObra, apu.equipos) * rubro.cantidad;
      }
      return { capituloId: cap.id, nombre: cap.nombre, codigo: cap.codigo, monto };
    })
    .filter((d) => d.monto > 0);
}

// Tope de jornales de Medio Oficial que separa Menor de Mayor cuantía
// (clasificación BPS) — hardcodeado a propósito, mismo criterio que otros
// valores legales de la app: se actualiza a mano el día que cambie la ley.
const TOPE_JORNALES_MENOR_CUANTIA = 85;

interface CuantiaObra {
  jornales: number;
  clasificacion: "Menor cuantía" | "Mayor cuantía";
}

/** Cuantía de la obra (clasificación BPS, informativa, sin validación de
 * topes) — costo total de mano de obra del presupuesto ÷ jornal SUNCA
 * vigente de "Medio Oficial" (Cat. V, el mismo jornal de referencia de toda
 * la app — NO un jornal BPS aparte). Devuelve null si todavía no hay jornal
 * de Medio Oficial cargado (nada para dividir). Nunca se persiste — se
 * recalcula siempre a partir del presupuesto vigente, así que cambia si se
 * edita un rubro. */
function computarCuantiaObra(
  capitulos: Capitulo[],
  apuData: Record<string, APU>,
  categoriasLaborales: CategoriaLaboral[]
): CuantiaObra | null {
  const jornalMedioOficial = categoriasLaborales.find((c) => c.categoria === "medio_oficial")?.jornal;
  if (!jornalMedioOficial) return null;
  const costoManoObra = computarCostoManoObraTotal(capitulos, apuData);
  const jornales = costoManoObra / jornalMedioOficial;
  return {
    jornales,
    clasificacion: jornales < TOPE_JORNALES_MENOR_CUANTIA ? "Menor cuantía" : "Mayor cuantía",
  };
}

// Etiquetas de "Forma de realización de la obra" — mismos valores que
// MODALIDADES_EJECUCION en /editar (única fuente donde se elige).
const MODALIDAD_EJECUCION_LABEL: Record<string, string> = {
  POR_CONTRATO: "Por Contrato",
  POR_ADMINISTRACION: "Por Administración",
  PARTE_Y_PARTE: "Parte por Administración y parte por Contrato",
};

// Encabezado de cada uno de los 5 bloques de "Gestión de Obra" — agrupa los
// módulos (funcionales y "Próximamente") siguiendo el ciclo de vida real de
// la obra. Numeración + título en el mismo tono de marca que el resto de
// encabezados de sección; el contenido del bloque conserva su propio mt-6
// (mismo criterio que cualquier <Seccion... suelta), así
// que este wrapper no le agrega padding propio, solo el título arriba.
function BloqueGestionObra({
  numero,
  titulo,
  subtitulo,
  children,
}: {
  numero: number;
  titulo: string;
  subtitulo: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-10 first:mt-6">
      {/* Banda azul hielo — mismo nivel que un Título del presupuesto (ver
          PALETA); las tarjetas de adentro llevan el verde salvia de un
          capítulo. */}
      <div
        className="rounded-[12px] border px-4 py-3"
        style={{ background: PALETA.tituloFondo, borderColor: PALETA.tituloBorde }}
      >
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#1A3A5C] text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
            {numero}
          </span>
          <h2 className="text-base font-bold" style={{ color: PALETA.tituloTexto }}>{titulo}</h2>
        </div>
        <p className={cn("text-xs pl-[34px]", PALETA.tituloTextoSecundario)}>{subtitulo}</p>
      </div>
      {children}
    </div>
  );
}

/** Genera y descarga el Excel del presupuesto completo (capítulos, rubros y totales) */
function descargarExcelPresupuesto(
  proyecto: ProyectoData,
  capitulos: Capitulo[],
  titulos: Titulo[],
  // Obra pública: monto imponible y coeficiente BPS de LeyesSociales (null
  // si no está cargado). En privada no se usa.
  leyesSocialesPublica: { montoImponibleMO: number; coeficienteBpsPublica: number } | null
) {
  const esObraPublica = proyecto.tipoContratacion === "PUBLICA";
  const fecha = new Date().toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric" });
  const wb = XLSX.utils.book_new();

  const AZUL_OSCURO = "1A3A5C";
  const GRIS_CLARO = "F1F5F9";

  const styTituloCap = {
    font: { bold: true, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: AZUL_OSCURO } },
    alignment: { vertical: "center" },
  };
  const styEncabezadoCols = {
    font: { bold: true },
    fill: { patternType: "solid", fgColor: { rgb: GRIS_CLARO } },
    alignment: { vertical: "center" },
  };
  const stySubtotal = {
    font: { bold: true },
    fill: { patternType: "solid", fgColor: { rgb: GRIS_CLARO } },
    alignment: { vertical: "center" },
  };
  const styTotalGeneral = {
    font: { bold: true, sz: 13, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: AZUL_OSCURO } },
    alignment: { vertical: "center" },
  };
  const styBold = { font: { bold: true } };
  // Título — un escalón más fuerte que styTituloCap (fuente más grande,
  // fondo más oscuro), mismo criterio que BloqueTitulo en el PDF.
  const styTituloGrupo = {
    font: { bold: true, sz: 12, color: { rgb: "FFFFFF" } },
    fill: { patternType: "solid", fgColor: { rgb: "0F2942" } },
    alignment: { vertical: "center" },
  };
  const stySubtotalTitulo = {
    font: { bold: true },
    fill: { patternType: "solid", fgColor: { rgb: "E2E8F0" } },
    alignment: { vertical: "center" },
  };

  const datos: (string | number | null)[][] = [];
  const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [];
  const styledCells: { addr: string; s: Record<string, unknown> }[] = [];

  const NUM_COLS = 6; // N° | DESCRIPCIÓN | UNIDAD | CANTIDAD | PRECIO UNIT. | TOTAL
  const COLS = ["A", "B", "C", "D", "E", "F"];

  function pushRow(row: (string | number | null)[]) {
    datos.push(row);
    return datos.length - 1; // índice (0-based) de la fila recién agregada
  }

  function styleRow(rowIdx: number, style: Record<string, unknown>, fromCol = 0, toCol = NUM_COLS - 1) {
    for (let c = fromCol; c <= toCol; c++) {
      styledCells.push({ addr: `${COLS[c]}${rowIdx + 1}`, s: style });
    }
  }

  // Header del proyecto
  let r = pushRow([`PRESUPUESTO — ${nombreProyectoParaMostrar(proyecto.nombre)}`]);
  styleRow(r, styBold);
  merges.push({ s: { r, c: 0 }, e: { r, c: NUM_COLS - 1 } });

  pushRow([`Cliente: ${proyecto.cliente || "—"}`]);
  pushRow([`Dirección: ${proyecto.direccion || "—"}`]);
  pushRow([`Tipo de obra: ${proyecto.tipo || "—"}`]);
  pushRow([`Fecha: ${fecha}`]);
  pushRow([`Moneda: ${proyecto.moneda}`]);
  // Obra pública: etiqueta visible y, con contrato en UR, el valor de la UR.
  if (esObraPublica) {
    r = pushRow(["OBRA PÚBLICA"]);
    styledCells.push({ addr: `A${r + 1}`, s: styTituloCap });
    if (proyecto.monedaContrato === "UR") {
      const fechaUR = proyecto.fechaValorUR
        ? new Date(proyecto.fechaValorUR).toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
        : null;
      pushRow([
        proyecto.valorUR
          ? `Moneda del contrato: UR — valor de la UR $ ${fmtUR(proyecto.valorUR)}${fechaUR ? ` (BCU, ${fechaUR})` : ""}`
          : "Moneda del contrato: UR — falta cargar el valor de la UR",
      ]);
    }
  }
  pushRow([]);

  r = pushRow(["N°", "DESCRIPCIÓN", "UNIDAD", "CANTIDAD", "PRECIO UNIT.", "TOTAL"]);
  styleRow(r, styEncabezadoCols);

  let nroGlobal = 1;
  let totalGeneral = 0;

  const capitulosConRubros = capitulos.filter((cap) =>
    cap.rubros.some((rubro) => rubro.descripcion.trim().length > 0)
  );

  // Emite encabezado + rubros + subtotal de un capítulo — extraído a función
  // para invocarla tanto anidada bajo un título como suelta, sin duplicar la
  // lógica. nroGlobal es compartido por closure y sigue corrido sin importar
  // el agrupamiento (solo se renumeran capítulos/títulos, nunca los rubros).
  function emitirCapitulo(cap: Capitulo): number {
    let rCap = pushRow([cap.nombre]);
    styleRow(rCap, styTituloCap);
    merges.push({ s: { r: rCap, c: 0 }, e: { r: rCap, c: NUM_COLS - 1 } });

    let subtotalCap = 0;
    for (const rubro of cap.rubros.filter((rr) => rr.descripcion.trim() !== "")) {
      const cantidad = rubro.cantidad ?? 0;
      const precioUnit = rubro.precioUnit ?? 0;
      const totalRubro = cantidad * precioUnit;
      subtotalCap += totalRubro;

      pushRow([
        nroGlobal++,
        rubro.descripcion,
        rubro.unidad,
        rubro.cantidad != null ? parseFloat(cantidad.toFixed(2)) : null,
        rubro.precioUnit != null ? parseFloat(precioUnit.toFixed(2)) : null,
        rubro.cantidad != null && rubro.precioUnit != null ? parseFloat(totalRubro.toFixed(2)) : null,
      ]);
    }

    rCap = pushRow(["", "", "", "", `SUBTOTAL ${cap.nombre}`, parseFloat(subtotalCap.toFixed(2))]);
    styleRow(rCap, stySubtotal);

    return subtotalCap;
  }

  // Un título vacío (sin capítulos con rubros reales) no consume numeración
  // ni imprime fila — mismo criterio que BloqueTitulo en el PDF. Todo
  // proyecto tiene siempre ≥1 título (implícito o explícito) — con ≤1 con
  // contenido se exporta plano, sin ningún rastro de título, igual que un
  // proyecto simple de toda la vida; con 2+ se agrupa (mismo criterio que
  // la tabla en pantalla, ver modoMultiTitulo más arriba en el componente).
  const titulosConCapitulos = titulos
    .map((titulo) => ({ titulo, caps: capitulosConRubros.filter((c) => c.tituloId === titulo.id) }))
    .filter((t) => t.caps.length > 0);

  if (titulosConCapitulos.length >= 2) {
    titulosConCapitulos.forEach(({ titulo, caps }, tIdx) => {
      const numero = tIdx + 1;
      r = pushRow([`${numero} · ${titulo.nombre}`]);
      styleRow(r, styTituloGrupo);
      merges.push({ s: { r, c: 0 }, e: { r, c: NUM_COLS - 1 } });

      let subtotalTitulo = 0;
      for (const cap of caps) {
        subtotalTitulo += emitirCapitulo(cap);
      }

      r = pushRow(["", "", "", "", `SUBTOTAL TÍTULO ${numero} — ${titulo.nombre}`, parseFloat(subtotalTitulo.toFixed(2))]);
      styleRow(r, stySubtotalTitulo);

      totalGeneral += subtotalTitulo;
    });
  } else {
    for (const cap of capitulosConRubros) {
      totalGeneral += emitirCapitulo(cap);
    }
  }

  pushRow([]);
  r = pushRow(["", "", "", "", "TOTAL GENERAL", parseFloat(totalGeneral.toFixed(2))]);
  styleRow(r, styTotalGeneral);

  // Contrato en UR: el mismo total también en UR (en pesos ÷ valor de la UR).
  const totalEnUR =
    esObraPublica && proyecto.monedaContrato === "UR"
      ? montoEnUR(proyecto.moneda === "USD" ? totalGeneral * TCU : totalGeneral, proyecto.valorUR)
      : null;
  if (totalEnUR != null) {
    r = pushRow(["", "", "", "", "EQUIVALENTE EN UR", parseFloat(totalEnUR.toFixed(2))]);
    styleRow(r, stySubtotal);
  }

  pushRow([]);
  r = pushRow([
    proyecto.descuentaIvaCompras
      ? "Valores sin IVA: el IVA de compra de los materiales se descuenta con la factura. Sin aportes sociales (BPS)"
      : "Valores con materiales a precio de lista (IVA incluido), sin aportes sociales (BPS)",
  ]);
  styledCells.push({ addr: `A${r + 1}`, s: { font: { italic: true, color: { rgb: "64748B" } } } });

  // Obra pública: leyes sociales = monto imponible × coeficiente BPS, aparte
  // del total (las paga el Estado al BPS, no aplica AUC).
  if (esObraPublica && leyesSocialesPublica && leyesSocialesPublica.montoImponibleMO > 0) {
    const { montoImponibleMO, coeficienteBpsPublica } = leyesSocialesPublica;
    pushRow([]);
    r = pushRow(["LEYES SOCIALES / BPS — OBRA PÚBLICA"]);
    styleRow(r, styTituloCap);
    merges.push({ s: { r, c: 0 }, e: { r, c: NUM_COLS - 1 } });
    pushRow(["", "Monto imponible (jornales declarados)", "", "", "", parseFloat(montoImponibleMO.toFixed(2))]);
    pushRow(["", "Coeficiente BPS", "", "", "", `${(coeficienteBpsPublica * 100).toLocaleString("es-UY", { maximumFractionDigits: 2 })}%`]);
    r = pushRow(["", "", "", "", "TOTAL LEYES SOCIALES", parseFloat((montoImponibleMO * coeficienteBpsPublica).toFixed(2))]);
    styleRow(r, stySubtotal);
    r = pushRow(["Las paga el Estado directamente al BPS sobre los jornales reales declarados (Decreto-Ley 14.411). No aplica AUC y no se suman al total."]);
    styledCells.push({ addr: `A${r + 1}`, s: { font: { italic: true, color: { rgb: "64748B" } } } });
  }

  const ws = XLSX.utils.aoa_to_sheet(datos);

  ws["!cols"] = [
    { wch: 6 }, { wch: 45 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 16 },
  ];
  ws["!merges"] = merges;

  // Formato numérico en columnas D, E, F de todas las filas con datos
  for (let i = 0; i < datos.length; i++) {
    [3, 4, 5].forEach((c) => {
      const addr = `${COLS[c]}${i + 1}`;
      const cell = ws[addr];
      if (cell != null && cell.v != null && typeof cell.v === "number") {
        cell.t = "n";
        cell.z = "#,##0.00";
      }
    });
  }

  // Aplicar estilos de celda (bold, colores de fondo) — xlsx-js-style sí persiste fills y fuentes al exportar
  styledCells.forEach(({ addr, s }) => {
    if (!ws[addr]) ws[addr] = { t: "s", v: "" };
    ws[addr].s = { ...(ws[addr].s ?? {}), ...s };
  });

  XLSX.utils.book_append_sheet(wb, ws, "Presupuesto");
  XLSX.writeFile(wb, `Presupuesto-${nombreProyectoParaMostrar(proyecto.nombre).replace(/\s+/g, "-")}.xlsx`);
}

/** Tipo de cambio U$S → $UY: el dólar BCU guardado, el mismo que usa /calcular
 *  (GET /api/tipo-cambio, ver lib/tipoCambio.ts). Arranca con el de referencia
 *  y la página lo reemplaza al cargar; lo leen precioDesdeSubrubro y
 *  guardarEnBibliotecaGlobal, que se llaman desde varios componentes. */
let TCU = TIPO_CAMBIO_REFERENCIA;

/**
 * Precio del rubro a partir de un subrubro típico (precio base en $UY, fechaBase).
 * En UYU se usa el precio base directo; en USD se convierte con el TC de referencia.
 * La actualización a precios vigentes la hace el usuario con "Consultar ICCV".
 */
// Respuesta de los clonar-apu (catálogo global y Mis rubros) → APU del estado local.
function apuDesdeClonado(apuClonado: {
  gastosGeneralesPct: number;
  utilidadPct: number;
  aportesPatronalesPct: number | null;
  descuentaIvaMateriales: boolean;
  porcentajePiedra: number | null;
  dosificacion?: APU["dosificacion"];
  materiales: InsumoAPU[];
  manoObra: ManoObraAPU[];
  equipos: EquipoAPU[];
}): APU {
  return {
    gastosGeneralesPct: apuClonado.gastosGeneralesPct,
    utilidadPct: apuClonado.utilidadPct,
    aportesPatronalesPct: apuClonado.aportesPatronalesPct ?? APORTES_PATRONALES_PCT_LEGAL_DEFAULT,
    descuentaIvaMateriales: apuClonado.descuentaIvaMateriales,
    porcentajePiedra: apuClonado.porcentajePiedra ?? 0.30,
    // Dosificación es del APU, no del subrubro estándar (que
    // nunca la tuvo) — se preserva la que ya tuviera este rubro
    // si clonar-apu no la toca (ver comentario en esa ruta).
    dosificacion: apuClonado.dosificacion ?? null,
    materiales: apuClonado.materiales.map((m: InsumoAPU) => ({
      id: m.id,
      descripcion: m.descripcion,
      unidad: m.unidad,
      rendimiento: m.rendimiento,
      precioUnit: m.precioUnit,
      motivoVerificacion: m.motivoVerificacion,
      proveedor: m.proveedor,
      fechaUltimaVerificacion: m.fechaUltimaVerificacion,
    })),
    manoObra: apuClonado.manoObra.map((mo: ManoObraAPU) => ({
      id: mo.id,
      categoria: mo.categoria,
      jornadaHs: mo.jornadaHs,
      rendimiento: mo.rendimiento,
      jornalRef: mo.jornalRef,
    })),
    equipos: apuClonado.equipos.map((eq: EquipoAPU) => ({
      id: eq.id,
      descripcion: eq.descripcion,
      unidad: eq.unidad,
      rendimiento: eq.rendimiento,
      costoUnit: eq.costoUnit,
      motivoVerificacion: eq.motivoVerificacion,
    })),
  };
}

function precioDesdeSubrubro(sub: SubrubroEstandar, moneda: string): number {
  // El precio para este proyecto si se pudo calcular; si no, el guardado.
  const base = sub.precioProyecto ?? sub.precioUY;
  const precio = moneda === "USD" ? base / TCU : base;
  return parseFloat(precio.toFixed(2));
}

/**
 * "DEMOLICIÓN DE LOSA" → "Demolición de losa", respetando siglas (PVC, DVH,
 * EPP…), unidades, medidas y marcas — misma regla que la Biblioteca (ver
 * lib/capitalizarDescripcion.ts). Antes pasaba todo a minúscula salvo la
 * primera letra y mostraba "pvc", "dvh".
 */
function toTitleCase(texto: string): string {
  return capitalizarDescripcion(texto);
}

/**
 * Guarda en background un rubro recién creado por el usuario en la biblioteca
 * global de subrubros típicos, para sugerirlo en futuros proyectos. No bloquea
 * el flujo ni reporta errores al usuario — es una mejora silenciosa.
 */
function guardarEnBibliotecaGlobal(descripcion: string, unidad: string, capitulo: string, precioUnit: number, moneda: string) {
  if (!descripcion.trim() || !unidad.trim() || !capitulo.trim() || !precioUnit) return;
  const precioUY = moneda === "USD" ? precioUnit * TCU : precioUnit;
  // SEGURIDAD: POST /api/subrubros-estandar requiere SUPERADMIN (Fase 1, Patch D).
  // Para usuarios normales el servidor devuelve 403; como acá no se mira la
  // respuesta, pasa sin efecto (el .catch() solo atrapa errores de red).
  // El rubro sigue existiendo en el proyecto — solo no se copia a la biblioteca global.
  // Comportamiento intencional: la biblioteca global es SUPERADMIN-only.
  fetch("/api/subrubros-estandar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ descripcion, unidad, capitulo, precioUY }),
  }).catch((err) => console.error("[guardarEnBibliotecaGlobal]", err));
}

/** fetch con un timeout propio — Render (Postgres) a veces tarda una
 * conexión bastante más de lo normal (ver P1017 "Server has closed the
 * connection", intermitente, no relacionado al tamaño del payload). Un
 * timeout corto solo servía para mostrarle al usuario un falso "no se
 * pudo cargar" cuando el servidor iba a terminar respondiendo bien igual. */
async function fetchConTimeout(url: string, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** Un timeout acá no significa que el servidor no vaya a terminar — se
 * reintenta una vez (silencioso) antes de rendirse, en vez de castigar
 * al usuario con un error cuando el dato ya está bien creado del otro
 * lado (caso real: redirect post-creación desde el wizard, cargar()
 * pisándose con generar-rubros/generar-seguridad-altura recién
 * disparados contra la misma conexión lenta). Errores que NO son de
 * timeout (404, 500 real, etc.) no se reintentan. */
async function fetchConReintentoSiTimeout(url: string, timeoutMs: number): Promise<Response> {
  try {
    return await fetchConTimeout(url, timeoutMs);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return await fetchConTimeout(url, timeoutMs);
    }
    throw err;
  }
}

function fmtMoneda(v: number, moneda: string): string {
  if (v === 0) return "—";
  const fmt = Math.round(v).toLocaleString("es-UY");
  return moneda === "USD" ? `U$S ${fmt}` : `$ ${fmt}`;
}

// timeZone: "UTC" — fechaInicio es una fecha "solo día" (YYYY-MM-DD desde
// un <input type="date">), que new Date() parsea como medianoche UTC.
// Formateada en huso local (Uruguay UTC-3) esa fecha calendario se corre
// un día para atrás (mismo bug documentado y resuelto para
// convenioFechaVigente en lib/convenioSunca.ts).
function fmtFecha(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const d = new Date(valor);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-UY", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
}

/** Texto de un rendimiento mientras se edita: coma decimal, sin separador de miles, hasta 6 decimales */
function textoRendimientoEdicion(v: number): string {
  return v ? fmtDecimalUY(v, 6).replace(/\./g, "") : "";
}

/**
 * Lo tipeado en un campo de rendimiento (no es dinero): con "," ésta es el decimal y los "."
 * son miles ("1.234,5"); sin "," el "." se acepta como decimal ("0.5"), como siempre.
 */
function parsearRendimientoTipeado(texto: string): number {
  const t = texto.trim();
  return parseFloat(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
}

/** Monetario: 2 decimales fijos con separador de miles */
function fmtMon(v: number): string {
  return v.toLocaleString("es-UY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Parsea el texto tipeado a mano en un campo de DINERO (Precio Unitario
// del rubro, jornalRef, costoUnit/costoUnitPropio) — a propósito DISTINTO
// del criterio de Cantidad, donde "." sigue siendo decimal (m³/m²,
// valores chicos que casi nunca llegan a los miles). Estos campos sí
// llegan habitualmente a los miles ($35.781,42, $2.910,91) y la propia UI
// los muestra así (fmtMon) al perder el foco — si "." se leyera como
// decimal mientras se edita, "35.781" tipeado pensando "treinta y cinco
// mil setecientos ochenta y uno" se guardaría como 35,781. Mismo criterio
// ya usado en materiales/page.tsx (parsearPrecioTipeado, commit 44265d9):
// "." se descarta siempre (separador de miles), solo "," es decimal.
function parsearDineroTipeado(texto: string): number {
  return parseFloat(texto.replace(/\./g, "").replace(",", "."));
}

/** Igual que fmtMoneda pero conservando hasta 2 decimales (para precios de catálogo) */
function fmtMonedaDecimal(v: number, moneda: string): string {
  if (v === 0) return "—";
  return moneda === "USD" ? `U$S ${fmtMon(v)}` : `$ ${fmtMon(v)}`;
}

/** % de incidencia de un monto sobre el total general del proyecto — null si el total es 0 (evita división por cero) */
function pctIncidencia(monto: number, totalGeneral: number): number | null {
  if (totalGeneral <= 0) return null;
  return (monto / totalGeneral) * 100;
}

function fmtPct(v: number | null): string {
  if (v == null) return "—";
  return `${v.toLocaleString("es-UY", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

// Anchos de columna de la tabla del proyecto — ver layoutTablaPresupuesto.ts
// (importados desde ahí, no declarados acá, para que las tarjetas de la
// cascada de abajo, Costo Directo/Gastos Generales/etc., puedan usar los
// mismos valores sin depender circularmente de este archivo).

// Columna Descripción fija a la izquierda al hacer scroll horizontal en
// mobile (diseño acordado — la tabla de rubros no pasa a tarjetas
// apiladas, se mantiene igual que en desktop pero con scroll). Va junto
// con la columna de ícono/número (COL_ICONO) como un solo bloque
// "congelado" — Descripción sola en left:0 dejaría un hueco donde
// estaba el ícono. Necesita background sólido propio (no alcanza con el
// de la fila) porque lo que scrollea por detrás es contenido real
// (Unidad/Cantidad/Precio), no el mismo fondo — sin esto se ve el texto
// de las columnas de atrás asomando debajo del sticky.
const stickyIcono = (bg: string): React.CSSProperties => ({ position: "sticky", left: 0, zIndex: 1, background: bg });
const stickyDescripcion = (bg: string): React.CSSProperties => ({ position: "sticky", left: COL_ICONO, zIndex: 1, background: bg });

function calcAPU(apu: APU): { costoDirecto: number; precioFinal: number } {
  // Materiales sin IVA si el APU lo descuenta (ver sumMateriales).
  const sumMat = sumMateriales(apu.materiales, apu.descuentaIvaMateriales);
  // Costo de MO por unidad de rubro = jornalRef (costo de la jornada completa) / rendimiento
  // (unidades de rubro producidas por jornada). jornadaHs no participa: el jornal ya
  // representa el costo de la jornada completa, sin importar su duración en horas.
  // La mano de obra de armado vinculada a un equipo Alquilado se excluye — ver apu-calc.ts.
  const sumMO  = sumManoObra(apu.manoObra, apu.equipos);
  const sumEq  = sumEquipos(apu.equipos);
  // Aportes Patronales es un componente más de Costo Directo — se aplica
  // solo sobre sumMO, nunca sobre materiales ni equipos (ver apu-calc.ts).
  const costoDirecto = sumMat + sumMO + sumEq + montoAportesPatronales(sumMO, apu.aportesPatronalesPct);
  const precioFinal  = calcularPrecioUnitario(costoDirecto, apu.utilidadPct);
  return { costoDirecto, precioFinal };
}

// Un rubro queda desincronizado cuando su precioUnit guardado no refleja
// más lo que el APU actual calcularía — pasa al editar materiales, mano de
// obra, modo de costeo de equipos, %Piedra, etc. sin volver a apretar
// "Aplicar al rubro". Tolerancia de $1 y 0,5% para no marcar ruido de
// redondeo — mismo criterio usado para relevar el patrón en toda la base.
function precioAPUDesincronizado(precioGuardado: number | null | undefined, precioCalculado: number): boolean {
  if (precioCalculado <= 0) return false;
  const guardado = precioGuardado ?? 0;
  const diff = Math.abs(guardado - precioCalculado);
  const diffPct = guardado > 0 ? (diff / guardado) * 100 : 100;
  return diff > 1 && diffPct > 0.5;
}

// Fila de catálogo completa — antes solo se tipaban id/descripcion/
// precioUnitario, aunque el servidor (GET /api/precios-mtop sin params,
// SELECT_CATALOGO_COMPLETO) ya manda estos 5 campos de verificación en
// cada fila. Se descartaban en el cliente sin usarlos — ver Parte 2 del
// fix (propagar la bandera de verificación al sincronizar un material).
type ItemCatalogoMTOP = {
  id: string;
  descripcion: string;
  precioUnitario: number;
  motivoVerificacion: string | null;
  proveedor: string | null;
  notaProcedencia: string | null;
  fechaUltimaVerificacion: string | null;
  requiereVerificacion?: boolean;
};

// Busca la fila vigente de un material en el catálogo completo de
// PrecioMTOP. Con precioMTOPId (vínculo real, ver MaterialAPU.precioMTOPId
// — Paso A/B/C): resuelve por id, sin ambigüedad posible — si el id no
// aparece en el catálogo actual (fila borrada), se trata como "sin match",
// NO se cae al matching por texto como alternativa silenciosa (mismo
// criterio que resolverPreciosVigentes() en el servidor, para no
// reintroducir la ambigüedad que el vínculo vino a resolver). Sin
// precioMTOPId, sigue el matching por texto de siempre: la descripción
// del catálogo CONTIENE la del material, sin distinguir mayúsculas/
// tildes, desempate por id más chico (mismo criterio que el servidor).
function buscarPrecioVigenteCatalogo(
  descripcionMaterial: string,
  catalogo: ItemCatalogoMTOP[],
  precioMTOPId?: string | null
): ItemCatalogoMTOP | null {
  if (precioMTOPId) {
    return catalogo.find((p) => p.id === precioMTOPId) ?? null;
  }
  if (!descripcionMaterial) return null;
  const descLower = descripcionMaterial.toLowerCase();
  let match: ItemCatalogoMTOP | null = null;
  for (const p of catalogo) {
    if (!p.descripcion.toLowerCase().includes(descLower)) continue;
    if (!match || p.id < match.id) match = p;
  }
  return match;
}

interface PreciosDesactualizados {
  // rubroId -> descripciones de los materiales desactualizados (tooltip
  // agregado del ícono en la tabla de rubros).
  porRubro: Record<string, string[]>;
  // materialId -> fila de catálogo vigente completa — SOLO para materiales
  // cuyo precioUnit guardado quedó atrás (alimenta el indicador puntual
  // dentro del DrawerAPU y el propio click de sincronizar, ver
  // aplicarPreciosVigentesAMateriales). Antes solo el precio — ahora la
  // fila completa, para poder propagar también motivoVerificacion/
  // proveedor/notaProcedencia/fechaUltimaVerificacion al sincronizar.
  porMaterial: Record<string, ItemCatalogoMTOP>;
}

// Cruza los materiales de TODOS los rubros ya cargados (apuData, ya vino
// completo en la carga inicial del proyecto) contra el catálogo vigente —
// UN SOLO pase que arma las dos granularidades que necesita la UI (rubro y
// material), para no repetir el cruce. Se corre una sola vez al terminar
// cargar() (ver ahí), no en cada render — evita repetir el cruce contra el
// catálogo completo en cada tecla que se tipea en cualquier input.
function detectarPreciosDesactualizados(apus: Record<string, APU>, catalogo: ItemCatalogoMTOP[]): PreciosDesactualizados {
  const porRubro: Record<string, string[]> = {};
  const porMaterial: Record<string, ItemCatalogoMTOP> = {};

  for (const [rubroId, apu] of Object.entries(apus)) {
    const desactualizados: string[] = [];
    for (const m of apu.materiales) {
      const vigente = buscarPrecioVigenteCatalogo(m.descripcion, catalogo, m.precioMTOPId);
      if (vigente != null && vigente.precioUnitario !== m.precioUnit) {
        desactualizados.push(m.descripcion);
        porMaterial[m.id] = vigente;
      }
    }
    if (desactualizados.length > 0) porRubro[rubroId] = desactualizados;
  }

  return { porRubro, porMaterial };
}

// Devuelve una copia del APU con las líneas de material ya actualizadas al
// precio vigente (y a la bandera de verificación vigente — motivoVerificacion/
// proveedor/notaProcedencia/fechaUltimaVerificacion, tomados de la MISMA
// fila de catálogo resuelta, nunca se habían refrescado antes de este fix)
// — si se pasa soloMaterialId, actualiza ÚNICAMENTE esa línea (click
// puntual dentro del DrawerAPU); si no, todas las que aparezcan en
// preciosVigentes (click a nivel rubro, en la tabla). precioMTOPId no se
// toca acá — ya viene resuelto en el material, sincronizar no cambia de
// qué fila del catálogo depende. Nada más se toca (ni mano de obra, ni
// equipos, ni precioCongelado) — mismo criterio que "corregir un material
// a mano", nunca "Entregar" de nuevo.
function aplicarPreciosVigentesAMateriales(apu: APU, preciosVigentes: Record<string, ItemCatalogoMTOP>, soloMaterialId?: string): APU {
  return {
    ...apu,
    materiales: apu.materiales.map((m) => {
      if (soloMaterialId && m.id !== soloMaterialId) return m;
      const vigente = preciosVigentes[m.id];
      if (vigente == null) return m;
      return {
        ...m,
        precioUnit: vigente.precioUnitario,
        motivoVerificacion: vigente.motivoVerificacion,
        proveedor: vigente.proveedor,
        notaProcedencia: vigente.notaProcedencia,
        fechaUltimaVerificacion: vigente.fechaUltimaVerificacion,
        // El badge lee el estado vivo de precioMTOP (ver estadoVerificacion):
        // sin esto, seguía mostrando el estado del momento de la carga.
        precioMTOP: m.precioMTOP
          ? {
              ...m.precioMTOP,
              proveedor: vigente.proveedor,
              notaProcedencia: vigente.notaProcedencia,
              motivoVerificacion: vigente.motivoVerificacion,
              fechaUltimaVerificacion: vigente.fechaUltimaVerificacion,
              ...(vigente.requiereVerificacion !== undefined && { requiereVerificacion: vigente.requiereVerificacion }),
            }
          : m.precioMTOP,
      };
    }),
  };
}

/* ─── Buscador de catálogo inline (MTOP materiales / equipos) ──────
   Genérico sobre T para poder apuntar a distintos endpoints
   (/api/precios-mtop, /api/precios-equipos) sin duplicar el patrón. ── */
interface BuscadorCatalogoResultBase {
  id: string;
  descripcion: string;
  unidad: string;
  numeroLista?: number;
  proveedor?: string | null;
  notaProcedencia?: string | null;
}

function BuscadorCatalogo<T extends BuscadorCatalogoResultBase>({
  endpoint,
  campoPrecio,
  mostrarBadgeLista = false,
  placeholder,
  onSeleccionar,
  onManual,
  onCancelar,
}: {
  endpoint: string;
  campoPrecio: keyof T;
  mostrarBadgeLista?: boolean;
  placeholder: string;
  onSeleccionar: (r: T) => void;
  onManual: (textoActual: string) => void;
  onCancelar: () => void;
}) {
  const [q, setQ]             = useState("");
  const [resultados, setResultados] = useState<T[]>([]);
  const [buscando, setBuscando]     = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const buscar = (texto: string) => {
    setQ(texto);
    clearTimeout(timerRef.current);
    if (texto.length < 2) { setResultados([]); return; }
    setBuscando(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res  = await fetch(`${endpoint}?q=${encodeURIComponent(texto)}`);
        const data: T[] = await res.json();
        setResultados(Array.isArray(data) ? data : []);
      } catch { setResultados([]); }
      finally { setBuscando(false); }
    }, 250);
  };

  return (
    <div className="mx-4 my-2 rounded-lg border border-blue-200 bg-[#F0F7FF] p-3 space-y-2">
      {/* Input de búsqueda */}
      <input
        autoFocus
        type="text"
        value={q}
        onChange={(e) => buscar(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] text-slate-700 placeholder:text-slate-400"
      />

      {/* Resultados */}
      {q.length >= 2 && (
        <div className="max-h-48 overflow-y-auto rounded-[6px] border border-slate-200 bg-white">
          {buscando && (
            <div className="px-3 py-2 text-xs text-slate-400 italic">Buscando…</div>
          )}
          {!buscando && resultados.length === 0 && (
            <div className="px-3 py-2 text-xs text-slate-400 italic">Sin resultados para "{q}"</div>
          )}
          {!buscando && resultados.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSeleccionar(r)}
              className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors border-b border-slate-100 last:border-0"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 leading-tight flex-1">{r.descripcion}</span>
                <span className="text-[10px] font-bold text-[#2563EB] whitespace-nowrap flex-shrink-0 tabular-nums">
                  $ {fmtMon(r[campoPrecio] as number)}/{r.unidad}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-[10px] text-slate-400">{r.unidad}</span>
                {mostrarBadgeLista && (
                  r.proveedor || r.notaProcedencia ? (
                    // Origen distinto a la Lista MTOP oficial — proveedor
                    // real (propio importado o de mercado libre) o, si no
                    // hay proveedor real, la nota de procedencia (ver
                    // investigación proveedor/notaProcedencia). Se
                    // prioriza sobre "Lista {numeroLista}" para que nunca
                    // se confunda con un material MTOP.
                    <span
                      title={r.proveedor ?? r.notaProcedencia ?? undefined}
                      className="text-[9px] font-bold px-1 py-0.5 rounded-[3px] bg-blue-50 text-blue-600 border border-blue-200 uppercase tracking-wide truncate max-w-[140px]"
                    >
                      {r.proveedor ?? r.notaProcedencia}
                    </span>
                  ) : r.numeroLista != null && (
                    <span className="text-[9px] font-bold px-1 py-0.5 rounded-[3px] bg-emerald-50 text-emerald-600 border border-emerald-200 uppercase tracking-wide">
                      Lista {r.numeroLista}
                    </span>
                  )
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Pie */}
      <div className="flex items-center justify-between pt-0.5">
        <button
          type="button"
          onClick={() => onManual(q)}
          className="text-xs font-medium text-slate-500 hover:text-[#2563EB] transition-colors"
        >
          + Agregar manualmente sin buscar
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/* ─── Subrubros típicos SAU ─────────────────────────────────── */
// Ícono de información + tooltip oscuro con la nota interna de un subrubro
// (SubrubroEstandar.notasInternas). Mismo aspecto que el tooltip de "Agregar
// título"/"Agregar capítulo" y el candado de Utilidad, pero posicionado en
// `fixed` con las coordenadas del ícono: la lista vive en un contenedor con
// scroll (max-h-64 overflow-y-auto) y un tooltip `absolute` se recortaba
// contra su borde (las notas largas, como la de 28.3, quedaban cortadas).
// Abre a la derecha del ícono, centrado en vertical y acotado al viewport.
function NotaInternaIcono({ texto }: { texto: string }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const ANCHO = 288; // w-72
  const mostrar = (e: React.MouseEvent<HTMLSpanElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Alto estimado (≈40 caracteres por renglón de 16px + padding) solo para
    // no salirse del viewport; el centrado real lo hace translateY(-50%).
    const alto = Math.ceil(texto.length / 40) * 16 + 20;
    const y = Math.min(Math.max(r.top + r.height / 2, alto / 2 + 8), window.innerHeight - alto / 2 - 8);
    const x = Math.min(r.right + 8, window.innerWidth - ANCHO - 8);
    setPos({ x, y });
  };
  return (
    <span className="inline-flex align-middle ml-1.5" onMouseEnter={mostrar} onMouseLeave={() => setPos(null)}>
      <Info
        className={`w-3 h-3 transition-colors ${pos ? "text-[#2563EB]" : "text-slate-400"}`}
        aria-label="Nota interna"
      />
      {pos && (
        <span
          className="pointer-events-none fixed z-50"
          style={{ left: pos.x, top: pos.y, width: ANCHO, transform: "translateY(-50%)" }}
        >
          <span className="block rounded-[8px] bg-[#1A3A5C] text-white text-xs font-normal leading-relaxed px-3 py-2 shadow-lg">
            {texto}
          </span>
        </span>
      )}
    </span>
  );
}

function PanelSubrubrosEstandar({
  subrubros,
  cargando,
  moneda,
  capituloIdImplantacion,
  onSeleccionar,
  onCerrar,
  pestana = "catalogo",
  onCambiarPestana,
  conCatalogo = true,
  panelMisRubros,
}: {
  subrubros: SubrubroEstandar[];
  cargando: boolean;
  moneda: string;
  // Fase 2, Etapa 6b — id de "Implantación y Replanteo" en CapituloCatalogo,
  // resuelto una vez por el padre. Sin columnas string ya no hay fallback
  // posible — si no se pudo resolver (no debería pasar), simplemente no
  // se separan los equipos.
  capituloIdImplantacion?: string;
  onSeleccionar: (s: SubrubroEstandar) => void;
  onCerrar: () => void;
  // Pestañas "Catálogo" (subrubros del capítulo, el comportamiento de
  // siempre) y "Mis rubros" (biblioteca de la empresa, PanelMisRubros). Sin
  // capítulo del catálogo (conCatalogo false) solo está "Mis rubros".
  pestana?: "catalogo" | "mis-rubros";
  onCambiarPestana?: (p: "catalogo" | "mis-rubros") => void;
  conCatalogo?: boolean;
  panelMisRubros?: React.ReactNode;
}) {
  // Antes se distinguía por prefijo de código ("impl-eq-") — dejó de ser
  // seguro con la renumeración a "{capítulo}.{item}" (el código ya no
  // codifica semántica). Ahora los equipos tienen su propio subcapítulo
  // real ("Equipos y Maquinaria de Obra"), mismo patrón que el resto del
  // sistema usa para agrupar.
  const NOMBRE_SUBCAP_EQUIPOS = "Equipos y Maquinaria de Obra";
  const esImplantacion = !!capituloIdImplantacion && subrubros.some((s) => s.capituloId === capituloIdImplantacion);
  const normales = esImplantacion ? subrubros.filter((s) => s.subcapituloNombre !== NOMBRE_SUBCAP_EQUIPOS) : subrubros;
  const equipos = esImplantacion ? subrubros.filter((s) => s.subcapituloNombre === NOMBRE_SUBCAP_EQUIPOS) : [];

  // Categoría del desplegable = subcapítulo, pero cuando el subcapítulo
  // sigue el patrón "Categoría — Subgrupo" (hoy solo Albañilería:
  // "Elevación de Muros — Ladrillo de Campo", "Revoques — Cielorraso",
  // etc.) se agrupa por la mitad de ANTES del guion — el subgrupo pasa a
  // ser un caption chico por fila en vez de su propio encabezado, mismo
  // criterio que ya usa el rubrado real de SAU (categoría amplia primero,
  // subgrupo como detalle). Los subrubros sin subcapítulo (la mayoría de
  // los 27 capítulos son planos) caen todos en categoría "" — un único
  // grupo sin encabezado, orden tal cual viene de la API.
  const categoriaDe = (s: SubrubroEstandar): string => {
    const nombre = s.subcapituloNombre;
    if (!nombre) return "";
    const i = nombre.indexOf(" — ");
    return i === -1 ? nombre : nombre.slice(0, i);
  };
  const subgrupoDe = (s: SubrubroEstandar): string | null => {
    const nombre = s.subcapituloNombre;
    if (!nombre) return null;
    const i = nombre.indexOf(" — ");
    return i === -1 ? null : nombre.slice(i + 3);
  };

  // Grupos (encabezados) Y los ítems dentro de cada grupo van alfabéticos
  // por descripción — mismo criterio en los 27 capítulos, tengan o no
  // subcapítulos. Antes solo se reordenaban los GRUPOS; los ítems quedaban
  // en el orden `orden` curado (de más simple a más combinado), lo cual en
  // los capítulos planos (sin subcapítulo, ej. "Implantación y Replanteo")
  // se notaba directo porque ahí no hay agrupamiento que lo disimule.
  const porDescripcion = (a: SubrubroEstandar, b: SubrubroEstandar) =>
    toTitleCase(a.descripcion).localeCompare(toTitleCase(b.descripcion), "es");
  equipos.sort(porDescripcion);

  const gruposMap = new Map<string, SubrubroEstandar[]>();
  for (const s of normales) {
    const cat = categoriaDe(s);
    if (!gruposMap.has(cat)) gruposMap.set(cat, []);
    gruposMap.get(cat)!.push(s);
  }
  for (const items of gruposMap.values()) items.sort(porDescripcion);

  const gruposConNombre = [...gruposMap.entries()]
    .filter(([cat]) => cat !== "")
    .sort(([a], [b]) => a.localeCompare(b, "es"));
  const grupoSinNombre = gruposMap.get("") ?? [];

  const renderFila = (s: SubrubroEstandar) => {
    const precio = precioDesdeSubrubro(s, moneda);
    const subgrupo = subgrupoDe(s);
    return (
      <button
        key={s.id}
        type="button"
        onClick={() => onSeleccionar(s)}
        title={`Precio base ${s.fechaBase} — actualizar con ICCV`}
        className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors border-b border-slate-100 last:border-0"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 leading-tight flex-1">
            {toTitleCase(s.descripcion)}
            {s.notasInternas && <NotaInternaIcono texto={s.notasInternas} />}
          </span>
          <span className="flex items-center gap-1 whitespace-nowrap flex-shrink-0">
            {s.tieneApuEstandar && (
              <span
                title="Tiene descompuesto (APU) pre-cargado"
                className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-emerald-400"
              />
            )}
            <span className="text-sm font-bold text-[#2563EB] tabular-nums">
              {fmtMonedaDecimal(precio, moneda)}/{s.unidad}
            </span>
          </span>
        </div>
        {subgrupo && (
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-slate-400">{subgrupo}</span>
          </div>
        )}
      </button>
    );
  };

  const renderEncabezado = (categoria: string) => (
    <div key={`h-${categoria}`} className="flex items-center gap-2 px-3" style={{ margin: "8px 0 2px" }}>
      <span className="text-xs font-semibold uppercase text-slate-500 whitespace-nowrap">{categoria}</span>
      <div className="flex-1 h-px" style={{ backgroundColor: "#E2E8F0" }} />
    </div>
  );

  return (
    <div className="mx-4 my-2 rounded-lg border border-blue-100 bg-[#F0F7FF] p-2 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        {panelMisRubros ? (
          <div className="flex items-center gap-1" role="tablist">
            {(conCatalogo ? (["catalogo", "mis-rubros"] as const) : (["mis-rubros"] as const)).map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={pestana === p}
                onClick={() => onCambiarPestana?.(p)}
                className={cn(
                  "px-2.5 py-1 rounded-[6px] text-[11px] font-semibold transition-colors",
                  pestana === p ? "bg-white text-[#1A3A5C] shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                {p === "catalogo" ? "Catálogo" : "Mis rubros"}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <button type="button" onClick={onCerrar} className="text-slate-400 hover:text-slate-600 transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      {pestana === "mis-rubros" && panelMisRubros ? (
        panelMisRubros
      ) : (
      <>
      <div className="max-h-64 overflow-y-auto rounded-[6px] border border-slate-100 bg-white">
        {cargando && (
          <div className="px-3 py-2 text-xs text-slate-400 italic">Cargando…</div>
        )}
        {!cargando && subrubros.length === 0 && (
          <div className="px-3 py-2 text-xs text-slate-400 italic">No hay rubros del catálogo para este capítulo</div>
        )}
        {!cargando && gruposConNombre.map(([categoria, items]) => (
          <div key={categoria}>
            {renderEncabezado(categoria)}
            {items.map(renderFila)}
          </div>
        ))}
        {!cargando && grupoSinNombre.map(renderFila)}
        {!cargando && equipos.length > 0 && (
          <div className="flex items-center gap-2 px-3" style={{ margin: "8px 0" }}>
            <div className="flex-1 h-px" style={{ backgroundColor: "#CBD5E1" }} />
            <span className="text-xs uppercase text-slate-400 whitespace-nowrap">
              Equipos y Maquinaria de Obra
            </span>
            <div className="flex-1 h-px" style={{ backgroundColor: "#CBD5E1" }} />
          </div>
        )}
        {!cargando && equipos.map(renderFila)}
      </div>
      {!cargando && subrubros.length > 0 && (
        <p className="px-1 text-[10px] text-slate-400">
          Precio por unidad con que entra a este proyecto, a precios de hoy.
        </p>
      )}
      </>
      )}
    </div>
  );
}

/* ─── Selector de categoría laboral SUNCA ─────────────────── */
function SelectorCategoriaMO({
  categorias,
  onSeleccionar,
  onPersonalizada,
  onCancelar,
  destacarAltura = false,
}: {
  categorias: CategoriaLaboral[];
  onSeleccionar: (cat: CategoriaLaboral) => void;
  onPersonalizada: () => void;
  onCancelar: () => void;
  destacarAltura?: boolean;
}) {
  // CategoriaLaboral tiene alias a propósito (la categoría del laudo y su nombre
  // de uso común: "Oficial albañil", "Capataz", "Oficial especializado" están
  // dos veces con el mismo jornal). En el selector se muestra cada par
  // nombre+jornal una sola vez — la primera que aparece; el APU guarda nombre y
  // jornal, no la fila, así que da igual cuál. Con jornal distinto quedan las dos.
  const vistas = new Set<string>();
  const unicas = categorias.filter((c) => {
    const clave = `${c.nombre.trim().toLowerCase()}|${c.jornal}`;
    if (vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
  // Categorías con recargo por trabajo en altura (10% sobre Oficial y
  // Medio Oficial) — Peón no tiene variante de altura, nunca se recomienda.
  const categoriasAltura = destacarAltura
    ? unicas.filter((c) => c.categoria === "oficial_altura" || c.categoria === "medio_oficial_altura")
    : [];
  const idsAltura = new Set(categoriasAltura.map((c) => c.id));
  const resto = [...unicas]
    .filter((c) => !idsAltura.has(c.id))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  return (
    <div className="mx-4 my-2 rounded-lg border border-blue-200 bg-[#F0F7FF] p-3 space-y-2">
      <select
        autoFocus
        defaultValue=""
        onChange={(e) => {
          const val = e.target.value;
          if (val === "__personalizada__") {
            onPersonalizada();
            return;
          }
          const cat = categorias.find((c) => c.id === val);
          if (cat) onSeleccionar(cat);
        }}
        className="w-full px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-[6px] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] text-slate-700"
      >
        <option value="" disabled>Seleccionar categoría…</option>
        {categoriasAltura.length > 0 && (
          <>
            {categoriasAltura.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.nombre} — jornal ref: $ {fmtMon(cat.jornal)} (recomendado)
              </option>
            ))}
            <option value="" disabled>──────────</option>
          </>
        )}
        {resto.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre} — jornal ref: $ {fmtMon(c.jornal)}
          </option>
        ))}
        <option value="__personalizada__">+ Categoría personalizada</option>
      </select>
      <div className="flex items-center justify-end pt-0.5">
        <button
          type="button"
          onClick={onCancelar}
          className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

/* ─── Componente Drawer APU ───────────────────────────────── */
interface DrawerAPUProps {
  rubro: Rubro;
  apu: APU;
  moneda: string;
  onClose: () => void;
  onApuChange: (apu: APU) => void;
  onAplicar: (precioUnit: number, apu: APU) => void;
  onToggleTrabajoEnAltura: (actual: boolean) => void;
  // Candado de Utilidad — ver toggleUtilidadFija en el componente padre.
  onToggleUtilidadFija: (actual: boolean) => void;
  // Fila de catálogo vigente por materialId — solo trae entradas para
  // materiales de ESTE rubro cuyo precio guardado quedó atrás del de
  // PrecioMTOP (ver detectarPreciosDesactualizados en el componente padre).
  preciosVigentesPorMaterial: Record<string, ItemCatalogoMTOP>;
  // Sincroniza SOLO este material contra el catálogo (sin tocar los demás
  // ni precioCongelado) — ver sincronizarPrecioAPU en el componente padre.
  onSincronizarMaterial: (materialId: string) => void;
  // Presupuesto entregado (FINALIZADO): el panel queda de solo lectura — el
  // servidor ya rechaza cualquier escritura con 403, esto evita que se pueda
  // editar en pantalla y "perder" los cambios en silencio.
  soloLectura?: boolean;
  onHabilitarEdicion?: () => void;
  habilitandoEdicion?: boolean;
  // Para el deep-link desde "Pendiente de verificar" hacia /materiales
  // (ver urlMaterialEnCatalogo) — así el botón "Volver al proyecto" de esa
  // página sabe a dónde volver.
  proyectoId: string;
}

function SeccionAPU({
  titulo,
  headerExtra,
  defaultAbierta = true,
  children,
}: {
  titulo: string;
  headerExtra?: React.ReactNode;
  defaultAbierta?: boolean;
  children: React.ReactNode;
}) {
  const [abierta, setAbierta] = useState(defaultAbierta);
  return (
    <div className="border border-slate-200 rounded-[10px] overflow-hidden">
      <button
        onClick={() => setAbierta((p) => !p)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-slate-50 hover:bg-slate-100 transition-colors text-left"
      >
        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{titulo}</span>
        <div className="flex items-center gap-2">
          {headerExtra}
          {abierta
            ? <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            : <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
        </div>
      </button>
      <AnimatePresence initial={false}>
        {abierta && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden"
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ─── Selector de modo de costeo de un equipo (Alquilado/Propio) ──── */
const OPCIONES_MODO_COSTEO: { valor: ModoCosteoEquipo; label: string }[] = [
  { valor: "ALQUILADO", label: "Alquilado" },
  { valor: "PROPIO_CON_COSTO", label: "Propio" },
  { valor: "PROPIO_SIN_COSTO", label: "Propio $0" },
];

function SelectorModoCosteo({ modo, onChange }: { modo: ModoCosteoEquipo; onChange: (modo: ModoCosteoEquipo) => void }) {
  return (
    <div className="inline-flex border border-slate-200 rounded-[5px] overflow-hidden mt-1">
      {OPCIONES_MODO_COSTEO.map((o, i) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onChange(o.valor)}
          title={
            o.valor === "ALQUILADO" ? "Precio de alquiler de mercado"
            : o.valor === "PROPIO_CON_COSTO" ? "Equipo propio — cargá tu costo real"
            : "Equipo propio ya amortizado — no suma al Costo Directo"
          }
          className={cn(
            "px-1.5 py-[3px] text-[10px] font-semibold whitespace-nowrap transition-colors",
            i > 0 && "border-l border-slate-200",
            modo === o.valor
              ? o.valor === "ALQUILADO" ? "bg-[#2563EB] text-white"
                : o.valor === "PROPIO_CON_COSTO" ? "bg-amber-500 text-white"
                : "bg-slate-400 text-white"
              : "bg-slate-50 text-slate-500 hover:bg-slate-100"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function DrawerAPU({
  rubro,
  apu,
  moneda,
  onClose,
  onApuChange,
  onAplicar,
  onToggleTrabajoEnAltura,
  onToggleUtilidadFija,
  preciosVigentesPorMaterial,
  onSincronizarMaterial,
  proyectoId,
  soloLectura = false,
  onHabilitarEdicion,
  habilitandoEdicion = false,
}: DrawerAPUProps) {
  const dragControls = useDragControls();
  // Mismo nombre que en /materiales y /rubros: el SUPERADMIN ve "Pendiente de verificar".
  const esSuperadmin = useSuperadmin() === true;
  // Deep-link desde los badges con acción de un material ("Sin verificar",
  // "Precio desactualizado", "No encontrado en catálogo") — misma descripción
  // que usa el matching de sincronizarPrecioMTOP/recalcularPrecioRubro, para
  // que el buscador de /materiales encuentre la fila correcta. `from` deja
  // armado el botón "Volver al proyecto" allá. El badge lo usa como href de un
  // <Link>, que sigue activo aunque el panel esté en solo lectura.
  const urlMaterialEnCatalogo = (descripcion: string) =>
    `/materiales?q=${encodeURIComponent(descripcion)}&from=${proyectoId}`;
  const [mostrarBuscador, setMostrarBuscador] = useState(false);
  const [mostrarBuscadorEquipo, setMostrarBuscadorEquipo] = useState(false);
  const [mostrarSelectorMO, setMostrarSelectorMO] = useState(false);
  const [nuevoMatId, setNuevoMatId] = useState<string | null>(null);
  const [categoriasLaborales, setCategoriasLaborales] = useState<CategoriaLaboral[]>([]);
  const [convenioFechaVigente, setConvenioFechaVigente] = useState<string | null>(null);
  const [convenioNumero, setConvenioNumero] = useState<string | null>(null);
  // Material cuyo precio unitario está en edición inline (click-to-edit)
  const [precioEditId, setPrecioEditId] = useState<string | null>(null);
  // Material cuyo precio se está estimando con IA (loading del botón "Estimar")
  const [estimandoPrecioId, setEstimandoPrecioId] = useState<string | null>(null);
  const [avisoAcceso, setAvisoAcceso] = useState<ErrorAcceso | null>(null);
  // Fila de mano de obra cuyo jornal de referencia está siendo editado — mientras tanto se muestra el texto crudo tipeado, no formateado (ver EdicionNumerica)
  const [jornalRefEnFoco, setJornalRefEnFoco] = useState<EdicionNumerica>(null);
  // Fila de equipo cuyo precio unitario está siendo editado — mismo criterio
  const [costoUnitEnFoco, setCostoUnitEnFoco] = useState<EdicionNumerica>(null);
  // Fila de equipo cuyo costo propio (modo Propio con costo) está siendo editado
  const [costoUnitPropioEnFoco, setCostoUnitPropioEnFoco] = useState<EdicionNumerica>(null);
  // Rendimiento en edición (id = "mat:<id>" | "mo:<id>" | "eq:<id>") — mismo criterio: texto crudo mientras se tipea, formateado al salir
  const [rendimientoEnFoco, setRendimientoEnFoco] = useState<EdicionNumerica>(null);
  const propsRendimiento = (clave: string, valor: number, actualizar: (texto: string) => void) => ({
    type: "text" as const,
    inputMode: "decimal" as const,
    value: rendimientoEnFoco?.id === clave ? rendimientoEnFoco.texto : (valor ? fmtRendimiento(valor) : ""),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setRendimientoEnFoco({ id: clave, texto: e.target.value });
      actualizar(e.target.value);
    },
    onFocus: () => setRendimientoEnFoco({ id: clave, texto: textoRendimientoEdicion(valor) }),
    onBlur: () => { setRendimientoEnFoco(null); guardarApuActual(); },
    placeholder: "0",
  });
  const { costoDirecto, precioFinal } = calcAPU(apu);

  const totalMateriales = apu.materiales.reduce((acc, m) => {
    if (m.componentes && m.componentes.length > 0) {
      const totalComponentes = m.componentes.reduce((accComp, comp) => {
        const costoTotalComp = comp.precioUnit != null && rubro.cantidad != null
          ? comp.rendimientoPorUnidad * comp.precioUnit * m.rendimiento * rubro.cantidad
          : 0;
        return accComp + costoTotalComp;
      }, 0);
      return acc + totalComponentes;
    }
    const costoTotalPadre = rubro.cantidad != null ? m.rendimiento * m.precioUnit * rubro.cantidad : 0;
    return acc + costoTotalPadre;
  }, 0);

  // Suma de la columna "Subtotal p.unit" — costo de materiales por unidad de rubro
  const totalMaterialesPUnit = apu.materiales.reduce((s, m) => s + m.rendimiento * m.precioUnit, 0);

  // Materiales sin precio de referencia — su costo se computa como $0 y se
  // arrastra silenciosamente al Costo Directo si no se avisa explícitamente.
  const materialesSinPrecio = apu.materiales.filter((m) => m.precioUnit === 0).length;

  const totalManoObra = apu.manoObra.reduce((acc, mo) => {
    if (!manoObraIncluida(mo, apu.equipos)) return acc;
    const hsPorUnidad = mo.rendimiento > 0 ? mo.jornadaHs / mo.rendimiento : 0;
    const sub = hsPorUnidad / mo.jornadaHs * mo.jornalRef * (rubro.cantidad ?? 1);
    return acc + (Number.isFinite(sub) ? sub : 0);
  }, 0);

  // Costo de mano de obra por unidad de rubro (jornalRef / rendimiento, sin cantidad)
  const totalManoObraPUnit = sumManoObra(apu.manoObra, apu.equipos);

  const totalEquipos = sumEquipos(apu.equipos);

  // Auto-save del APU completo a la DB, debounced — se dispara al salir de
  // cualquier campo editable de Materiales, Mano de obra o Equipos.
  //
  // Guarda además la función "ejecutar" (no solo el timerId) — necesario
  // para poder DISPARAR el guardado pendiente de inmediato (sin esperar
  // los 600ms) al cerrar el drawer o cambiar de rubro (ver el useEffect de
  // cleanup más abajo), en vez de simplemente perderlo.
  const guardarApuTimer = useRef<{ timerId: ReturnType<typeof setTimeout>; ejecutar: () => void } | null>(null);
  // Aviso visible cuando el autoguardado no llega a la base — antes solo
  // quedaba en la consola y los cambios se perdían al recargar.
  const [errorGuardado, setErrorGuardado] = useState<string | null>(null);
  const guardarApuActual = useCallback((apuAGuardar?: APU) => {
    if (soloLectura) return;
    const payload = apuAGuardar ?? apu;
    if (guardarApuTimer.current) clearTimeout(guardarApuTimer.current.timerId);
    const ejecutar = () => {
      guardarApuTimer.current = null;
      fetch(`/api/rubros/${rubro.id}/apu`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
        .then((res) => {
          if (res.ok) return setErrorGuardado(null);
          setErrorGuardado(
            res.status === 403
              ? "No se pudo guardar — el presupuesto está entregado. Habilitá la edición para modificarlo."
              : "No se pudo guardar el APU. Volvé a intentar en unos segundos."
          );
        })
        .catch((err) => {
          console.error("[auto-save APU]", err);
          setErrorGuardado("No se pudo guardar el APU — revisá tu conexión.");
        });
    };
    const timerId = setTimeout(ejecutar, 600);
    guardarApuTimer.current = { timerId, ejecutar };
  }, [apu, rubro.id, soloLectura]);

  // Cancela un guardado debounced pendiente SIN ejecutarlo — usado justo
  // antes de aplicarPrecioAPU/sincronizar (botón "Aplicar al rubro",
  // etiqueta "APU modificado", sincronizar material), que van a mandar su
  // propio PUT ya mismo con el mismo `apu` vigente. Sin esto, el guardado
  // debounced que quedó armado por el último onBlur también dispara a los
  // 600ms, y dos requests PUT viajan en paralelo para el mismo apuId — la
  // condición de carrera que duplicó materiales/mano de obra/equipos en
  // HOGAR DE ANCIANOS → Vigas y carreras (ver diagnóstico previo).
  const cancelarGuardadoPendiente = useCallback(() => {
    if (guardarApuTimer.current) {
      clearTimeout(guardarApuTimer.current.timerId);
      guardarApuTimer.current = null;
    }
  }, []);

  // Si el drawer se cierra o cambia de rubro con un guardado debounced
  // todavía pendiente, ese setTimeout no se cancela solo — no está atado
  // al ciclo de vida de React, así que sin este cleanup seguiría
  // disparando en background contra un rubro que ya no se está editando
  // (mismo tipo de escritura descoordinada que causó la duplicación, solo
  // que acá el riesgo es escribir sobre el rubro equivocado en vez de
  // duplicar). Se EJECUTA de inmediato el guardado pendiente en vez de
  // descartarlo, para no perder la última edición del usuario.
  useEffect(() => {
    return () => {
      if (guardarApuTimer.current) {
        clearTimeout(guardarApuTimer.current.timerId);
        guardarApuTimer.current.ejecutar();
      }
    };
  }, [rubro.id]);

  // Cargar categorías laborales SUNCA y fecha de vigencia del convenio al montar
  useEffect(() => {
    let cancelado = false;
    fetch("/api/categorias-laborales")
      .then((res) => res.json())
      .then((data: CategoriaLaboral[]) => { if (!cancelado) setCategoriasLaborales(Array.isArray(data) ? data : []); })
      .catch((err) => console.error("[categorías laborales]", err));
    fetch("/api/configuracion")
      .then((res) => res.json())
      .then((data: { convenioFechaVigente?: string | null; convenioNumero?: string | null }) => {
        if (cancelado) return;
        setConvenioFechaVigente(data.convenioFechaVigente ?? null);
        setConvenioNumero(data.convenioNumero ?? null);
      })
      .catch((err) => console.error("[configuración — fecha convenio]", err));
    return () => { cancelado = true; };
  }, []);

  const jornalesPosiblementeDesactualizados = convenioPosiblementeDesactualizado(convenioFechaVigente);

  const setMat = (materiales: InsumoAPU[]) => onApuChange({ ...apu, materiales });
  const setMO  = (manoObra: ManoObraAPU[]) => onApuChange({ ...apu, manoObra });
  const setEq  = (equipos: EquipoAPU[])    => onApuChange({ ...apu, equipos });

  const updateMat = (id: string, field: keyof InsumoAPU, val: string) =>
    setMat(apu.materiales.map((m) => m.id !== id ? m : {
      ...m,
      [field]: field === "descripcion" || field === "unidad"
        ? val
        : (val === "" ? 0 : field === "rendimiento" ? parsearRendimientoTipeado(val) : parseFloat(val)),
      // Editar la descripción invalida cualquier vínculo con el catálogo
      // — ya no hay garantía de que precioMTOPId siga describiendo lo
      // mismo que el usuario acaba de escribir. Editar precio/rendimiento
      // sin tocar la descripción NO lo limpia — el vínculo sigue siendo
      // válido, el usuario solo está corrigiendo el valor localmente.
      // Con el vínculo se van también las copias: eran del material anterior
      // (proveedor, nota y estado de verificación de otra fila del catálogo).
      ...(field === "descripcion"
        ? {
            precioMTOPId: null,
            precioMTOP: null,
            proveedor: null,
            notaProcedencia: null,
            motivoVerificacion: null,
            fechaUltimaVerificacion: null,
          }
        : {}),
      ...(field === "precioUnit" ? { precioEstimadoIA: undefined } : {}),
    }));

  // Quita un insumo del APU y persiste de inmediato — mismo patrón que
  // agregarDesdeMTOP/agregarManual, sin esperar al onBlur de ningún campo.
  const quitarMat = (id: string) => {
    const nuevosMateriales = apu.materiales.filter((m) => m.id !== id);
    setMat(nuevosMateriales);
    guardarApuActual({ ...apu, materiales: nuevosMateriales });
  };

  // Actualiza PrecioMTOP si existe un registro cuya descripción coincide
  // con la del material editado — mantiene el catálogo alineado con lo
  // que el usuario corrige a mano en el APU. Corregir el precio a mano
  // limpia el estado "Pendiente de verificar"/alerta (ver PATCH), así
  // que acá reflejamos ese mismo cambio en el material local (sin
  // recargar la página) y lo persistimos en MaterialAPU — si no, el
  // badge volvería a mostrar "Pendiente" apenas se recarga.
  const sincronizarPrecioMTOP = async (m: InsumoAPU) => {
    if (!m.descripcion.trim() || m.precioUnit <= 0) return;
    // SEGURIDAD: PATCH /api/precios-mtop requiere SUPERADMIN (Fase 2) — el
    // catálogo es global, un precio corregido acá lo verían todas las
    // empresas. Para usuarios normales da 403 y el `!res.ok` de abajo lo
    // ignora: el APU conserva su precio, el catálogo no se toca.
    try {
      const res = await fetch("/api/precios-mtop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descripcion: m.descripcion,
          precioUnitario: m.precioUnit,
          // Vínculo real (ver precioMTOPId en InsumoAPU) — si existe, el
          // PATCH resuelve por id sin ambigüedad; si no, sigue matcheando
          // por texto como respaldo (ver comentario en la ruta).
          precioMTOPId: m.precioMTOPId ?? undefined,
        }),
      });
      if (!res.ok) return; // 409 ambiguo u otro error — no se sabe a qué material corregir, no se toca nada local
      const data = await res.json();
      if (!data.actualizado) return;
      const materialesActualizados = apu.materiales.map((mat) =>
        mat.id !== m.id
          ? mat
          : {
              ...mat,
              fechaUltimaVerificacion: data.fechaUltimaVerificacion ?? null,
              motivoVerificacion: data.motivoVerificacion ?? null,
              // Mismo cambio en el estado vivo del vínculo, que es lo que lee el badge.
              precioMTOP: mat.precioMTOP
                ? {
                    ...mat.precioMTOP,
                    fechaUltimaVerificacion: data.fechaUltimaVerificacion ?? null,
                    motivoVerificacion: data.motivoVerificacion ?? null,
                    requiereVerificacion: !!data.requiereVerificacion,
                  }
                : mat.precioMTOP,
            }
      );
      setMat(materialesActualizados);
      guardarApuActual({ ...apu, materiales: materialesActualizados });
    } catch (err) {
      console.error("[sync precio MTOP]", err);
    }
  };

  // Estima el precio unitario de un material con IA cuando no tiene precio cargado
  const estimarPrecioMaterial = async (m: InsumoAPU) => {
    setEstimandoPrecioId(m.id);
    try {
      const res = await fetch("/api/materiales/estimar-precio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descripcion: m.descripcion, unidad: m.unidad }),
      });
      const data = await jsonAsistido<{ precio: number }>(res, setAvisoAcceso);
      if (!data) throw new Error("Error al estimar precio");
      const { precio } = data;
      setMat(apu.materiales.map((mat) => mat.id !== m.id ? mat : {
        ...mat,
        precioUnit: precio,
        precioEstimadoIA: true,
      }));
      setPrecioEditId(m.id);
    } catch (err) {
      console.error("[estimar precio IA]", err);
    } finally {
      setEstimandoPrecioId(null);
    }
  };

  // Seleccionar desde el buscador MTOP — agrega nueva fila precargada
  const agregarDesdeMTOP = (m: PrecioMTOPResult) => {
    const id = `m${Date.now()}`;
    const nuevosMateriales = [...apu.materiales, {
      id,
      descripcion:    m.descripcion,
      unidad:         m.unidad,
      rendimiento:    0,
      precioUnit:     m.precioUnitario,
      precioMTOPId:   m.id,
      // Mismas copias que deja el clonado desde la biblioteca (clonarApuAlRubro):
      // sin proveedor/nota el badge nunca mostraba "Sin verificar"/"Verificado".
      proveedor:               m.proveedor,
      notaProcedencia:         m.notaProcedencia,
      motivoVerificacion:      m.motivoVerificacion ?? null,
      fechaUltimaVerificacion: m.fechaUltimaVerificacion ?? null,
      precioMTOP: {
        codigo: m.codigo,
        numeroLista: m.numeroLista,
        proveedor: m.proveedor,
        notaProcedencia: m.notaProcedencia,
        motivoVerificacion: m.motivoVerificacion ?? null,
        fechaUltimaVerificacion: m.fechaUltimaVerificacion ?? null,
        requiereVerificacion: m.requiereVerificacion,
      },
    }];
    setMat(nuevosMateriales);
    setMostrarBuscador(false);
    setNuevoMatId(id);
    guardarApuActual({ ...apu, materiales: nuevosMateriales });
  };

  // Agregar fila vacía sin MTOP — pre-completa con el texto escrito en el buscador
  const agregarManual = (texto: string) => {
    const id = `m${Date.now()}`;
    const nuevosMateriales = [...apu.materiales, {
      id,
      descripcion: texto.trim(),
      unidad: "",
      rendimiento: 0,
      precioUnit: 0,
    }];
    setMat(nuevosMateriales);
    setMostrarBuscador(false);
    setNuevoMatId(id);
    guardarApuActual({ ...apu, materiales: nuevosMateriales });
  };

  const updateMO = (id: string, field: keyof ManoObraAPU, val: string) =>
    setMO(apu.manoObra.map((mo) => mo.id !== id ? mo : {
      ...mo,
      [field]: field === "categoria"
        ? val
        : val === ""
        ? 0
        // jornalRef es dinero (puede llegar a los miles, ej. $2.910,91) —
        // acá "." se descarta como separador de miles (ver
        // parsearDineroTipeado). jornadaHs/rendimiento NO son dinero,
        // siguen con el criterio anterior: "," se trata como decimal,
        // "." también (parseFloat nativo ya lo hace).
        : field === "jornalRef"
        ? parsearDineroTipeado(val)
        : parsearRendimientoTipeado(val),
    }));

  // Quita una línea de mano de obra y persiste de inmediato. Si estaba
  // vinculada a un equipo (armado/desarme), manoObraIncluida ya tolera
  // referencias a equipos ausentes — no hace falta limpiar nada más.
  const quitarMO = (id: string) => {
    const nuevaManoObra = apu.manoObra.filter((mo) => mo.id !== id);
    setMO(nuevaManoObra);
    guardarApuActual({ ...apu, manoObra: nuevaManoObra });
  };

  const updateEq = (id: string, field: keyof EquipoAPU, val: string) =>
    setEq(apu.equipos.map((e) => e.id !== id ? e : {
      ...e,
      [field]: field === "descripcion" || field === "unidad"
        ? val
        : val === ""
        ? 0
        // costoUnit/costoUnitPropio son dinero (pueden llegar a los miles)
        // — acá "." se descarta como separador de miles (ver
        // parsearDineroTipeado). rendimiento NO es dinero, sigue con el
        // criterio anterior.
        : field === "costoUnit" || field === "costoUnitPropio"
        ? parsearDineroTipeado(val)
        : parsearRendimientoTipeado(val),
    }));

  // Quita un equipo y persiste de inmediato. Cualquier mano de obra
  // vinculada (armado/desarme) queda huérfana pero sigue funcionando —
  // manoObraIncluida trata un equipoRelacionadoId inexistente como "incluida".
  const quitarEq = (id: string) => {
    const nuevosEquipos = apu.equipos.filter((e) => e.id !== id);
    setEq(nuevosEquipos);
    guardarApuActual({ ...apu, equipos: nuevosEquipos });
  };

  const setModoCosteoEq = (id: string, modo: ModoCosteoEquipo) => {
    const nuevosEquipos = apu.equipos.map((e) => e.id !== id ? e : { ...e, modoCosteo: modo });
    setEq(nuevosEquipos);
    guardarApuActual({ ...apu, equipos: nuevosEquipos });
  };

  // Recalcula en vivo Piedra bruta, Cemento, Arena gruesa y Balasto al
  // cambiar el % de piedra de un hormigón ciclópeo — ver apu-calc.ts.
  const setPctPiedra = (nuevoPct: number) => {
    const pctViejo = apu.porcentajePiedra ?? 0.30;
    const nuevosMateriales = recalcularMaterialesPorPiedra(apu.materiales, pctViejo, nuevoPct);
    const nuevoApu = { ...apu, materiales: nuevosMateriales, porcentajePiedra: nuevoPct };
    onApuChange(nuevoApu);
    guardarApuActual(nuevoApu);
  };

  // Agregar fila de MO precargada desde una categoría laboral SUNCA seleccionada
  const agregarMODesdeCategoria = (cat: CategoriaLaboral) => {
    setMO([...apu.manoObra, {
      id:          `mo${Date.now()}`,
      categoria:   cat.nombre,
      jornadaHs:   8,
      rendimiento: 1,
      jornalRef:   cat.jornal,
    }]);
    setMostrarSelectorMO(false);
  };

  // Agregar fila de MO en blanco — categoría personalizada, ingreso libre
  const agregarMOPersonalizada = () => {
    setMO([...apu.manoObra, { id: `mo${Date.now()}`, categoria: "", jornadaHs: 8, rendimiento: 1, jornalRef: 0 }]);
    setMostrarSelectorMO(false);
  };
  // Seleccionar desde el buscador de equipos — agrega nueva fila precargada
  const agregarDesdeEquipo = (r: PrecioEquipoResult) => {
    const nuevosEquipos = [...apu.equipos, {
      id: `e${Date.now()}`,
      descripcion: r.descripcion,
      unidad: r.unidad,
      rendimiento: 0,
      costoUnit: r.precioHora,
      modoCosteo: "ALQUILADO" as ModoCosteoEquipo,
    }];
    setEq(nuevosEquipos);
    setMostrarBuscadorEquipo(false);
    guardarApuActual({ ...apu, equipos: nuevosEquipos });
  };

  // Agregar fila vacía sin catálogo — pre-completa con el texto escrito en el buscador
  const agregarEquipoManual = (texto: string) => {
    const nuevosEquipos = [...apu.equipos, {
      id: `e${Date.now()}`,
      descripcion: texto.trim(),
      unidad: "",
      rendimiento: 0,
      costoUnit: 0,
      modoCosteo: "ALQUILADO" as ModoCosteoEquipo,
    }];
    setEq(nuevosEquipos);
    setMostrarBuscadorEquipo(false);
    guardarApuActual({ ...apu, equipos: nuevosEquipos });
  };

  const inputCls = "w-full bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 text-sm text-slate-700 placeholder:text-slate-300";

  return (
    <motion.div
      key="drawer-apu-root"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: "easeOut" }}
    >
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/20 z-40"
        onClick={onClose}
      />

      {/* Modal centrado */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.18, ease: "easeOut" }}
        className="pointer-events-auto w-full flex flex-col bg-white rounded-2xl shadow-2xl"
        style={{ maxWidth: 860, minWidth: "min(740px, calc(100vw - 2rem))", maxHeight: "85vh" }}
        drag
        dragControls={dragControls}
        dragListener={false}
        dragMomentum={false}
        dragConstraints={{ left: -400, right: 400, top: -300, bottom: 300 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — drag handle */}
        <div
          className="flex items-start justify-between px-5 py-4 border-b border-slate-200 flex-shrink-0 select-none"
          onPointerDown={(e) => {
            dragControls.start(e);
            document.body.style.cursor = "grabbing";
            const onUp = () => { document.body.style.cursor = ""; window.removeEventListener("pointerup", onUp); };
            window.addEventListener("pointerup", onUp);
          }}
          style={{ cursor: "grab" }}
        >
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[#1A3A5C] leading-tight">
                {rubro.descripcion || "Rubro sin nombre"}
              </h2>
              {materialesSinPrecio > 0 && (
                <span
                  title={`Precio incompleto — ${materialesSinPrecio} material${materialesSinPrecio !== 1 ? "es" : ""} sin precio cargado`}
                  className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] bg-amber-50 text-amber-600 border border-amber-200 uppercase tracking-wide whitespace-nowrap"
                >
                  <AlertTriangle className="w-3 h-3" />
                  Precio incompleto
                </span>
              )}
              {!soloLectura && precioAPUDesincronizado(rubro.precioUnit, precioFinal) && (
                <button
                  type="button"
                  onClick={() => { cancelarGuardadoPendiente(); onAplicar(precioFinal, apu); }}
                  title="Cambios en el APU sin aplicar — click para aplicar al rubro."
                  className="flex-shrink-0 flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-[4px] bg-amber-50 text-amber-600 border border-amber-200 uppercase tracking-wide whitespace-nowrap hover:bg-amber-100 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  Cambios sin aplicar
                </button>
              )}
            </div>
            <div className="mt-0.5">
              <p className="text-xs text-slate-400">
                Análisis de Precio Unitario
                {rubro.unidad && <span className="ml-1 font-medium text-slate-500">({rubro.unidad})</span>}
              </p>
              {/* La cantidad total del rubro está en el pie del panel, junto al costo total. */}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-[6px] text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors flex-shrink-0 ml-4"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {avisoAcceso && (
            <AvisoAcceso mensaje={avisoAcceso.mensaje} contacto={avisoAcceso.contacto} onCerrar={() => setAvisoAcceso(null)} />
          )}

          {soloLectura && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-[10px] border border-blue-200 bg-blue-50 px-3.5 py-2.5">
              <p className="flex items-center gap-2 text-sm text-[#1A3A5C]">
                <Lock className="w-3.5 h-3.5 flex-shrink-0 text-[#2563EB]" />
                Presupuesto entregado — habilitá la edición para modificarlo.
              </p>
              {onHabilitarEdicion && (
                <button
                  type="button"
                  onClick={onHabilitarEdicion}
                  disabled={habilitandoEdicion}
                  className="flex-shrink-0 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors disabled:opacity-60"
                >
                  <LockOpen className="w-3.5 h-3.5" />
                  {habilitandoEdicion ? "Habilitando…" : "Habilitar edición"}
                </button>
              )}
            </div>
          )}

          {errorGuardado && (
            <div className="flex items-start justify-between gap-3 rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5">
              <p className="flex items-start gap-2 text-sm text-red-700">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                {errorGuardado}
              </p>
              <button
                type="button"
                onClick={() => setErrorGuardado(null)}
                aria-label="Cerrar aviso"
                className="flex-shrink-0 text-red-400 hover:text-red-600 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* En solo lectura, el fieldset deshabilita de una vez todos los
              inputs, selects y botones de adentro (incluidos los que se
              agreguen más adelante). Los de agregar/quitar/estimar además se
              ocultan, abajo. */}
          <fieldset disabled={soloLectura} className="min-w-0 space-y-3">

          {/* Trabajo en altura */}
          <div>
            <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={!!rubro.trabajoEnAltura}
                onChange={() => onToggleTrabajoEnAltura(!!rubro.trabajoEnAltura)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/20"
              />
              Este rubro requiere trabajo en altura
            </label>
            {rubro.trabajoEnAltura && (
              <div className="mt-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                Trabajo en altura activo — al agregar mano de obra se sugieren Oficial y Medio oficial en altura
                (10% de recargo). No modifica la mano de obra ya cargada.
              </div>
            )}
          </div>

          {/* Dosificación de la mezcla — propiedad del APU/rubro completo,
              no de cada material (ver InsumoAPU/APU.dosificacion). Antes
              vivía como columna por-material, quitada porque 0 de 100
              materiales reales la tenían cargada nunca. */}
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">
              Dosificación de la mezcla (opcional)
            </label>
            <input
              type="text"
              value={apu.dosificacion ?? ""}
              onChange={(e) => onApuChange({ ...apu, dosificacion: e.target.value })}
              onBlur={() => guardarApuActual()}
              placeholder="ej: 1:2:3 — cemento:arena:piedra"
              className="w-full max-w-xs px-2.5 py-1.5 text-sm border border-slate-200 rounded-[8px] bg-white focus:outline-none focus:ring-1 focus:ring-[#2563EB]/30 text-slate-700 placeholder:text-slate-400"
            />
          </div>

          {/* 1 — MATERIALES */}
          <SeccionAPU titulo="Materiales">
            <div className="pb-2">
              {tieneMaterialPiedra(apu.materiales) && (
                <div className="flex items-center gap-2 flex-wrap px-1 pb-2.5 mb-2 border-b border-slate-100">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">% Piedra</span>
                  <div className="inline-flex border border-slate-200 rounded-[5px] overflow-hidden">
                    {[0.30, 0.50].map((preset, i) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPctPiedra(preset)}
                        title={
                          preset === 0.50
                            ? "50% piedra bruta / 50% hormigón simple — dosificación MTOP, más piedra: más económico"
                            : "30% piedra bruta / 70% hormigón simple — más hormigón: más resistente y más caro"
                        }
                        className={cn(
                          "px-2 py-[3px] text-[10px] font-semibold whitespace-nowrap transition-colors",
                          i > 0 && "border-l border-slate-200",
                          Math.abs((apu.porcentajePiedra ?? 0.30) - preset) < 0.001
                            ? "bg-[#2563EB] text-white"
                            : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                        )}
                      >
                        {Math.round(preset * 100)}%
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={Math.round((apu.porcentajePiedra ?? 0.30) * 100)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (!Number.isFinite(v)) return;
                        setPctPiedra(Math.min(90, Math.max(0, v)) / 100);
                      }}
                      className="w-12 text-right text-xs bg-white border border-slate-200 rounded-[5px] px-1.5 py-[3px] focus:outline-none focus:ring-1 focus:ring-[#2563EB]/20 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-[10px] text-slate-400">%</span>
                  </div>
                  <span
                    title="El MTOP recomienda 50% de piedra bruta (dosificación tradicional, más económica). El 30% es válido pero tiene más hormigón y mayor costo. Elegí según el proyecto."
                    className="flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] uppercase tracking-wide whitespace-nowrap bg-blue-50 text-[#2563EB] border border-blue-200"
                  >
                    <Info className="w-2.5 h-2.5" />
                    Nota MTOP
                  </span>
                  {/* Qué implica cada preset — la piedra bruta es más barata que el hormigón simple que desplaza. */}
                  <p className="basis-full text-[10px] text-slate-400 leading-snug">
                    <span className="font-medium text-slate-500">50%:</span> más piedra, más económico (MTOP) ·{" "}
                    <span className="font-medium text-slate-500">30%:</span> más hormigón, más resistente y más caro.
                  </p>
                </div>
              )}
              <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-xs border-collapse min-w-[480px]">
                <colgroup>
                  <col style={{ width: "auto" }} />
                  <col style={{ width: "56px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "72px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "90px" }} />
                  <col style={{ width: "28px" }} />
                </colgroup>
                <thead>
                  <tr style={{ background: "#F8FAFC", height: 28 }} className="border-b border-slate-100">
                    <th className="text-left pl-4 font-semibold text-slate-400 uppercase tracking-wider">Insumo</th>
                    <th className="text-center font-semibold text-slate-400 uppercase tracking-wider">Unidad</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap" title="Cantidad por unidad de rubro">Cant/U</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider">P. unit.</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap">Subtotal p.unit</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider">Costo tot.</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {apu.materiales.length === 0 && (
                    <tr>
                      <td colSpan={7} className="pl-4 py-2 text-slate-400 italic">Sin materiales</td>
                    </tr>
                  )}
                  {apu.materiales.map((m) => {
                    const sub = m.rendimiento * m.precioUnit;
                    const tieneComponentes = m.componentes && m.componentes.length > 0;
                    const costoTotalPadre = !tieneComponentes && rubro.cantidad != null
                      ? m.rendimiento * m.precioUnit * rubro.cantidad
                      : null;
                    const fuenteTexto = fuenteDelMaterial(m);
                    return (
                      <React.Fragment key={m.id}>
                        {/* Fila principal del insumo */}
                        <tr className="group/fila border-b border-slate-50" style={{ height: 28 }}>
                          <td className="pl-4 pr-2">
                            {/* El badge con acción es largo: si no entra al lado de la
                                descripción, baja a la línea de abajo en vez de aplastarla. */}
                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <input
                                type="text"
                                value={m.descripcion}
                                onChange={(e) => updateMat(m.id, "descripcion", e.target.value)}
                                onBlur={() => guardarApuActual()}
                                placeholder="Descripción"
                                className={cn(inputCls, "flex-1 min-w-[140px]")}
                                autoFocus={m.id === nuevoMatId}
                                ref={m.id === nuevoMatId ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
                                onFocus={() => { if (m.id === nuevoMatId) setNuevoMatId(null); }}
                              />
                              <BadgeVerificacion
                                fuente={{
                                  proveedor: m.proveedor ?? null,
                                  notaProcedencia: m.notaProcedencia ?? null,
                                  nombreProducto: null,
                                  urlReferencia: null,
                                  // Estado vivo del catálogo si está vinculado (ver estadoVerificacion).
                                  ...estadoVerificacion(m),
                                }}
                                hrefRevisarEnMateriales={urlMaterialEnCatalogo(m.descripcion)}
                                etiquetaPendiente={esSuperadmin ? "Pendiente de verificar" : undefined}
                                tienePrecio={m.precioUnit > 0}
                              />
                              {preciosVigentesPorMaterial[m.id] != null && (
                                <button
                                  type="button"
                                  onClick={() => { cancelarGuardadoPendiente(); onSincronizarMaterial(m.id); }}
                                  title={`El precio de este material se actualizó en el catálogo. Hacé clic para aplicar el nuevo precio. (guardado ${fmtMon(m.precioUnit)}, nuevo ${fmtMon(preciosVigentesPorMaterial[m.id].precioUnitario)})`}
                                  className="flex-shrink-0 hover:opacity-70 transition-opacity"
                                >
                                  <RefreshCw className="w-3 h-3 text-amber-500" />
                                </button>
                              )}
                            </div>
                            {fuenteTexto && (
                              <p className="text-[10px] text-slate-400 truncate pl-1" title={fuenteTexto}>
                                {fuenteTexto}
                              </p>
                            )}
                          </td>
                          <td className="text-center">
                            <input type="text" value={m.unidad} onChange={(e) => updateMat(m.id, "unidad", e.target.value)} onBlur={() => guardarApuActual()} placeholder="u" className={cn(inputCls, "text-center")} />
                          </td>
                          <td className="text-right pr-2">
                            <input
                              {...propsRendimiento(`mat:${m.id}`, m.rendimiento, (t) => updateMat(m.id, "rendimiento", t))}
                              className={cn(inputCls, "text-right tabular-nums")}
                            />
                          </td>
                          <td className="text-right pr-3 py-0.5">
                            {(m.precioUnit === 0 || precioEditId === m.id) ? (
                              <div className="flex items-center justify-end gap-1">
                                <input
                                  type="number"
                                  autoFocus={precioEditId === m.id}
                                  value={m.precioUnit === 0 ? "" : m.precioUnit}
                                  onChange={(e) => updateMat(m.id, "precioUnit", e.target.value)}
                                  onBlur={() => {
                                    setPrecioEditId(null);
                                    guardarApuActual();
                                    sincronizarPrecioMTOP(m);
                                  }}
                                  placeholder="0.00"
                                  className={cn(
                                    inputCls,
                                    "text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                    m.precioEstimadoIA && "text-amber-600 bg-amber-50 rounded px-1"
                                  )}
                                />
                                {m.precioUnit === 0 && !soloLectura && (
                                  <button
                                    type="button"
                                    onClick={() => estimarPrecioMaterial(m)}
                                    disabled={estimandoPrecioId === m.id}
                                    title="Estimar precio de referencia — requiere verificación"
                                    className="flex-shrink-0 flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded-[3px] uppercase tracking-wide whitespace-nowrap bg-amber-50 text-amber-600 border border-amber-200 hover:bg-amber-100 transition-colors disabled:opacity-50"
                                  >
                                    {estimandoPrecioId === m.id
                                      ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                      : "Estimar"}
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center justify-end gap-1 group">
                                <span className="tabular-nums text-slate-700">{fmtMon(m.precioUnit)}</span>
                                {!soloLectura && (<button
                                  type="button"
                                  onClick={() => setPrecioEditId(m.id)}
                                  title="Editar precio"
                                  className="flex-shrink-0 opacity-40 group-hover:opacity-100 hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-[#2563EB] transition-opacity"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>)}
                              </div>
                            )}
                          </td>
                          <td className="text-right pr-3 font-semibold tabular-nums text-[#2563EB]">
                            {sub > 0 ? fmtMon(sub) : "—"}
                          </td>
                          <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">
                            {costoTotalPadre != null && costoTotalPadre > 0 ? fmtMon(costoTotalPadre) : tieneComponentes ? "" : "—"}
                          </td>
                          <td className="text-center">
                            {!soloLectura && (<button
                              type="button"
                              onClick={() => quitarMat(m.id)}
                              title="Quitar material"
                              className="opacity-0 group-hover/fila:opacity-100 flex items-center justify-center rounded-[4px] text-slate-300 hover:text-red-500 transition-colors mx-auto"
                              style={{ width: 20, height: 20 }}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>)}
                          </td>
                        </tr>
                        {/* Filas secundarias — componentes */}
                        {m.componentes?.map((comp) => {
                          const subComp = comp.precioUnit != null
                            ? comp.rendimientoPorUnidad * comp.precioUnit
                            : null;
                          const costoTotalComp = comp.precioUnit != null && rubro.cantidad != null
                            ? comp.rendimientoPorUnidad * comp.precioUnit * m.rendimiento * rubro.cantidad
                            : null;
                          return (
                            <tr key={comp.id} className="border-b border-slate-50" style={{ height: 24, background: "#F0F7FF" }}>
                              <td className="text-[11px] text-slate-500 pl-6 pr-2 truncate max-w-0" style={{ borderLeft: "2px solid #BFDBFE" }}>
                                ↳ {comp.descripcion}
                              </td>
                              <td />
                              <td className="text-[11px] text-slate-400 text-center">{comp.unidad}</td>
                              <td className="text-right pr-2 tabular-nums text-xs text-slate-400">{fmtRendimiento(comp.rendimientoPorUnidad)}</td>
                              <td className="text-[11px] text-slate-400 text-right pr-3 tabular-nums">{comp.precioUnit != null ? fmtMon(comp.precioUnit) : "—"}</td>
                              <td className="text-[11px] font-semibold tabular-nums text-[#2563EB] text-right pr-3">{subComp != null && subComp > 0 ? fmtMon(subComp) : "—"}</td>
                              <td className="text-[11px] font-bold tabular-nums text-[#2563EB] text-right pr-3">{costoTotalComp != null && costoTotalComp > 0 ? fmtMon(costoTotalComp) : "—"}</td>
                              <td />
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                {apu.materiales.length > 0 && (
                  <tfoot>
                    <tr style={{ background: "#F1F5F9", height: 28 }} className="border-t border-slate-200">
                      <td colSpan={4} className="text-right pr-3 font-bold text-slate-600 uppercase tracking-wide">
                        {apu.descuentaIvaMateriales ? "TOTAL MATERIALES (CON IVA)" : "TOTAL MATERIALES"}
                      </td>
                      <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">{fmtMon(totalMaterialesPUnit)}</td>
                      <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">{fmtMon(totalMateriales)}</td>
                      <td />
                    </tr>
                    {/* IVA de compra: los precios son de barraca (con IVA) y el
                        proyecto lo descuenta con la factura — al Costo
                        Directo entra el neto (ver sumMateriales). */}
                    {apu.descuentaIvaMateriales && (
                      <tr style={{ background: "#F1F5F9", height: 28 }}>
                        <td colSpan={4} className="text-right pr-3 font-semibold text-slate-500" title="El IVA de las compras se descuenta con la factura: al costo entra el precio ÷ 1,22">
                          Sin IVA (÷ 1,22), va al costo
                        </td>
                        <td className="text-right pr-3 font-semibold tabular-nums text-slate-700">{fmtMon(precioMaterialSinIva(totalMaterialesPUnit))}</td>
                        <td className="text-right pr-3 font-semibold tabular-nums text-slate-700">{fmtMon(precioMaterialSinIva(totalMateriales))}</td>
                        <td />
                      </tr>
                    )}
                  </tfoot>
                )}
              </table>
              </div>
              {/* Buscador MTOP inline */}
              {mostrarBuscador && (
                <BuscadorCatalogo<PrecioMTOPResult>
                  endpoint="/api/precios-mtop"
                  campoPrecio="precioUnitario"
                  mostrarBadgeLista
                  placeholder="Buscar material... (ej: cemento, arena, hierro)"
                  onSeleccionar={agregarDesdeMTOP}
                  onManual={agregarManual}
                  onCancelar={() => setMostrarBuscador(false)}
                />
              )}
              {!mostrarBuscador && (
                <div className="pl-4 pt-1.5 pb-1">
                  {!soloLectura && (<button
                    onClick={() => setMostrarBuscador(true)}
                    className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                  >
                    <Plus className="w-3 h-3" /> Agregar material
                  </button>)}
                </div>
              )}
            </div>
          </SeccionAPU>

          {/* 2 — MANO DE OBRA */}
          <SeccionAPU
            titulo="Mano de obra"
            headerExtra={
              jornalesPosiblementeDesactualizados && convenioFechaVigente ? (
                // Solo ícono con title (va dentro del botón que abre/cierra la sección): el texto
                // completo se ve además al principio de la sección, legible en celular.
                <span title={mensajeAvisoConvenio(convenioFechaVigente, convenioNumero)}>
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                </span>
              ) : undefined
            }
          >

            <div className="pb-2">
              {/* Mismo aviso que el ícono del encabezado, visible sin hover (celular). */}
              {jornalesPosiblementeDesactualizados && convenioFechaVigente && (
                <div className="mx-4 mt-2.5 mb-1 flex items-start gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] leading-snug text-amber-800">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 flex-shrink-0 mt-px" />
                  <span>{mensajeAvisoConvenio(convenioFechaVigente, convenioNumero)}</span>
                </div>
              )}
              <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-xs border-collapse min-w-[480px]">
                <colgroup>
                  <col style={{ width: "auto" }} />
                  <col style={{ width: "64px" }} />
                  <col style={{ width: "76px" }} />
                  <col style={{ width: "72px" }} />
                  <col style={{ width: "84px" }} />
                  <col style={{ width: "84px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "28px" }} />
                </colgroup>
                <thead>
                  <tr style={{ background: "#F8FAFC", height: 28 }} className="border-b border-slate-100">
                    <th className="text-left pl-4 font-semibold text-slate-400 uppercase tracking-wider">Categoría</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider" title="Horas de la jornada laboral">Jornada</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider" title={`Unidades de rubro (${rubro.unidad || "u"}) producidas por jornada`}>Rendim.</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider" title={`Horas necesarias por ${rubro.unidad || "unidad"} de rubro`}>Hs/{rubro.unidad || "u"}</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap" title="Jornal de referencia por jornada de 8hs (UYU)">Jornal ref.</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap" title={`Costo por ${rubro.unidad || "unidad"} de rubro (jornal ref. / rendimiento)`}>Subtotal p.unit</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider whitespace-nowrap" title="Horas totales para el rubro completo">Hs totales</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider">Subtotal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {apu.manoObra.length === 0 && (
                    <tr><td colSpan={9} className="pl-4 py-2 text-slate-400 italic">Sin mano de obra</td></tr>
                  )}
                  {apu.manoObra.map((mo) => {
                    const hsPorUnidad = mo.rendimiento > 0 ? mo.jornadaHs / mo.rendimiento : 0;
                    const hsTotales  = rubro.cantidad != null ? hsPorUnidad * rubro.cantidad : null;
                    const subPUnit   = mo.rendimiento > 0 ? mo.jornalRef / mo.rendimiento : 0;
                    const sub        = subPUnit * (rubro.cantidad ?? 1);
                    const incluida   = manoObraIncluida(mo, apu.equipos);
                    return (
                      <tr key={mo.id} className={cn("group/fila border-b border-slate-50", !incluida && "opacity-40")} style={{ height: 28 }} title={!incluida ? "Incluida en el alquiler del equipo — no suma al Costo Directo" : undefined}>
                        <td className="pl-4 pr-2">
                          <input type="text" value={mo.categoria} onChange={(e) => updateMO(mo.id, "categoria", e.target.value)} onBlur={() => guardarApuActual()} placeholder="Peón / Oficial" className={inputCls} />
                        </td>
                        <td className="text-right pr-2">
                          <input type="number" value={mo.jornadaHs || ""} onChange={(e) => updateMO(mo.id, "jornadaHs", e.target.value)} onBlur={() => guardarApuActual()} placeholder="8" className={cn(inputCls, "text-right")} />
                        </td>
                        <td className="text-right pr-2">
                          <input
                            {...propsRendimiento(`mo:${mo.id}`, mo.rendimiento, (t) => updateMO(mo.id, "rendimiento", t))}
                            className={cn(inputCls, "text-right tabular-nums")}
                          />
                        </td>
                        <td className="text-right pr-2 tabular-nums text-slate-700">
                          {hsPorUnidad > 0 ? fmtMon(hsPorUnidad) : "—"}
                        </td>
                        <td className="text-right pr-3">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              jornalRefEnFoco?.id === mo.id
                                ? jornalRefEnFoco.texto
                                : (mo.jornalRef ? fmtMon(mo.jornalRef) : "")
                            }
                            onChange={(e) => {
                              setJornalRefEnFoco({ id: mo.id, texto: e.target.value });
                              updateMO(mo.id, "jornalRef", e.target.value);
                            }}
                            onFocus={() => setJornalRefEnFoco({ id: mo.id, texto: mo.jornalRef ? String(mo.jornalRef) : "" })}
                            onBlur={() => { setJornalRefEnFoco(null); guardarApuActual(); }}
                            placeholder="0"
                            className={cn(inputCls, "text-right")}
                          />
                        </td>
                        <td className={cn("text-right pr-3 font-semibold tabular-nums text-[#2563EB]", !incluida && "line-through")}>
                          {subPUnit > 0 ? fmtMon(subPUnit) : "—"}
                        </td>
                        <td className="text-right pr-2 tabular-nums text-slate-700">
                          {hsTotales != null && hsTotales > 0 ? fmtMon(hsTotales) : "—"}
                        </td>
                        <td className={cn("text-right pr-3 font-bold tabular-nums text-[#2563EB]", !incluida && "line-through")}>
                          {sub > 0 ? fmtMon(sub) : "—"}
                        </td>
                        <td className="text-center">
                          {!soloLectura && (<button
                            type="button"
                            onClick={() => quitarMO(mo.id)}
                            title="Quitar mano de obra"
                            className="opacity-0 group-hover/fila:opacity-100 flex items-center justify-center rounded-[4px] text-slate-300 hover:text-red-500 transition-colors mx-auto"
                            style={{ width: 20, height: 20 }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {apu.manoObra.length > 0 && (
                  <tfoot>
                    <tr style={{ background: "#F1F5F9", height: 28 }} className="border-t border-slate-200">
                      <td colSpan={5} className="text-right pr-3 font-bold text-slate-600 uppercase tracking-wide whitespace-nowrap">
                        TOTAL POR {(rubro.unidad || "UNIDAD").toUpperCase()}
                      </td>
                      <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">{fmtMon(totalManoObraPUnit)}</td>
                      <td colSpan={3} />
                    </tr>
                    <tr style={{ background: "#F1F5F9", height: 28 }} className="border-t border-slate-200">
                      <td colSpan={7} className="text-right pr-3 font-bold text-slate-600 uppercase tracking-wide">TOTAL MANO DE OBRA</td>
                      <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">{fmtMon(totalManoObra)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
              </div>
              {mostrarSelectorMO ? (
                <SelectorCategoriaMO
                  categorias={categoriasLaborales}
                  onSeleccionar={agregarMODesdeCategoria}
                  onPersonalizada={agregarMOPersonalizada}
                  onCancelar={() => setMostrarSelectorMO(false)}
                  destacarAltura={!!rubro.trabajoEnAltura}
                />
              ) : (
                <div className="pl-4 pt-1.5">
                  {!soloLectura && (<button onClick={() => setMostrarSelectorMO(true)} className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors">
                    <Plus className="w-3 h-3" /> Agregar MO
                  </button>)}
                </div>
              )}
              <p className="pl-4 pt-2 text-[11px] text-slate-400">
                ⚠ Los jornales no incluyen leyes sociales.{" "}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    setTimeout(() => {
                      document.getElementById("seccion-leyes-sociales")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }, 250);
                  }}
                  className="font-medium text-[#2563EB] hover:text-[#1D4ED8] underline transition-colors"
                >
                  Ver sección BPS del proyecto
                </button>
              </p>
            </div>
          </SeccionAPU>

          {/* 3 — EQUIPOS */}
          <SeccionAPU titulo="Equipos">
            <div className="pb-2">
              <div className="overflow-x-auto -mx-4 px-4">
              <table className="w-full text-xs border-collapse min-w-[480px]">
                <colgroup>
                  <col style={{ width: "auto" }} />
                  <col style={{ width: "64px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "84px" }} />
                  <col style={{ width: "80px" }} />
                  <col style={{ width: "28px" }} />
                </colgroup>
                <thead>
                  <tr style={{ background: "#F8FAFC", height: 28 }} className="border-b border-slate-100">
                    <th className="text-left pl-4 font-semibold text-slate-400 uppercase tracking-wider">Equipo</th>
                    <th className="text-center font-semibold text-slate-400 uppercase tracking-wider">Unidad</th>
                    <th className="text-right pr-2 font-semibold text-slate-400 uppercase tracking-wider" title="Cantidad por unidad de rubro">Cant/U</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider">P. unit.</th>
                    <th className="text-right pr-3 font-semibold text-slate-400 uppercase tracking-wider">Subtotal</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {apu.equipos.length === 0 && (
                    <tr><td colSpan={6} className="pl-4 py-2 text-slate-400 italic">Sin equipos</td></tr>
                  )}
                  {apu.equipos.map((eq) => {
                    const modo = eq.modoCosteo ?? "ALQUILADO";
                    const sub = eq.rendimiento * costoUnitEfectivo(eq);
                    const manoObraVinculada = apu.manoObra.filter((mo) => mo.equipoRelacionadoId === eq.id);
                    return (
                      <React.Fragment key={eq.id}>
                      <tr className={cn("group/fila border-b border-slate-50", modo === "PROPIO_SIN_COSTO" && "opacity-50")}>
                        <td className="pl-4 pr-2 py-1.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={eq.descripcion}
                              onChange={(e) => updateEq(eq.id, "descripcion", e.target.value)}
                              onBlur={() => guardarApuActual()}
                              placeholder="Descripción"
                              className={cn(inputCls, "flex-1 min-w-0", modo === "PROPIO_SIN_COSTO" && "italic")}
                            />
                            {/* Equipos no tienen proveedor/fechaUltimaVerificacion —
                                salen de PrecioEquipo, sin el aparato de gobernanza de
                                FEAT-AI-006 (ver investigación). Nunca van a mostrar
                                "Pendiente de verificar", queda igual que antes. */}
                            <BadgeVerificacion
                              fuente={{
                                proveedor: null,
                                nombreProducto: null,
                                urlReferencia: null,
                                fechaUltimaVerificacion: null,
                                requiereVerificacion: false,
                                motivoVerificacion: eq.motivoVerificacion ?? null,
                              }}
                            />
                          </div>
                          <SelectorModoCosteo modo={modo} onChange={(m) => setModoCosteoEq(eq.id, m)} />
                        </td>
                        <td className="text-center">
                          <input
                            type="text"
                            value={eq.unidad}
                            onChange={(e) => updateEq(eq.id, "unidad", e.target.value)}
                            onBlur={() => guardarApuActual()}
                            placeholder="día"
                            className={cn(inputCls, "text-center")}
                          />
                        </td>
                        <td className="text-right pr-2">
                          <input
                            {...propsRendimiento(`eq:${eq.id}`, eq.rendimiento, (t) => updateEq(eq.id, "rendimiento", t))}
                            className={cn(inputCls, "text-right tabular-nums")}
                          />
                        </td>
                        <td className="text-right pr-3">
                          {modo === "ALQUILADO" && (
                            <input
                              type="text"
                              inputMode="decimal"
                              value={
                                costoUnitEnFoco?.id === eq.id
                                  ? costoUnitEnFoco.texto
                                  : (eq.costoUnit ? fmtMon(eq.costoUnit) : "")
                              }
                              onChange={(e) => {
                                setCostoUnitEnFoco({ id: eq.id, texto: e.target.value });
                                updateEq(eq.id, "costoUnit", e.target.value);
                              }}
                              onFocus={() => setCostoUnitEnFoco({ id: eq.id, texto: eq.costoUnit ? String(eq.costoUnit) : "" })}
                              onBlur={() => { setCostoUnitEnFoco(null); guardarApuActual(); }}
                              placeholder="0.00"
                              className={cn(inputCls, "text-right")}
                            />
                          )}
                          {modo === "PROPIO_CON_COSTO" && (
                            <div className="flex flex-col items-end gap-0.5">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={
                                  costoUnitPropioEnFoco?.id === eq.id
                                    ? costoUnitPropioEnFoco.texto
                                    : (eq.costoUnitPropio ? fmtMon(eq.costoUnitPropio) : "")
                                }
                                onChange={(e) => {
                                  setCostoUnitPropioEnFoco({ id: eq.id, texto: e.target.value });
                                  updateEq(eq.id, "costoUnitPropio", e.target.value);
                                }}
                                onFocus={() => setCostoUnitPropioEnFoco({ id: eq.id, texto: eq.costoUnitPropio ? String(eq.costoUnitPropio) : "" })}
                                onBlur={() => { setCostoUnitPropioEnFoco(null); guardarApuActual(); }}
                                placeholder="0.00"
                                className={cn(inputCls, "text-right bg-amber-50 rounded px-1")}
                              />
                              <span className="text-[9px] font-bold px-1 py-0.5 rounded-[3px] uppercase tracking-wide whitespace-nowrap bg-amber-50 text-amber-600 border border-amber-200">
                                Editado a mano
                              </span>
                            </div>
                          )}
                          {modo === "PROPIO_SIN_COSTO" && (
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="text-slate-400 tabular-nums">0.00</span>
                              <span className="text-[9px] font-bold px-1 py-0.5 rounded-[3px] uppercase tracking-wide whitespace-nowrap bg-slate-100 text-slate-500 border border-slate-200">
                                Sin costo
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="text-right pr-3 font-semibold tabular-nums text-[#2563EB]">
                          {sub > 0 ? fmtMon(sub) : "—"}
                        </td>
                        <td className="text-center">
                          {!soloLectura && (<button
                            type="button"
                            onClick={() => quitarEq(eq.id)}
                            title="Quitar equipo"
                            className="opacity-0 group-hover/fila:opacity-100 flex items-center justify-center rounded-[4px] text-slate-300 hover:text-red-500 transition-colors mx-auto"
                            style={{ width: 20, height: 20 }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>)}
                        </td>
                      </tr>
                      {manoObraVinculada.map((mo) => {
                        const incluida = modo !== "ALQUILADO";
                        return (
                          <tr key={`link-${mo.id}`} className="border-b border-slate-50">
                            <td colSpan={6} className="pl-6 pr-3 pb-1.5">
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                                <span className="text-slate-300">↳</span>
                                <span>Armado — <span className="text-slate-500">{mo.categoria || "mano de obra"}</span></span>
                                <span className={cn(
                                  "text-[9px] font-bold px-1 py-0.5 rounded-[3px] uppercase tracking-wide whitespace-nowrap",
                                  incluida
                                    ? "bg-emerald-50 text-emerald-600 border border-emerald-200"
                                    : "bg-slate-100 text-slate-500 border border-slate-200"
                                )}>
                                  {incluida ? "Se suma al costo directo" : "Incluida en el alquiler"}
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                {apu.equipos.length > 0 && (
                  <tfoot>
                    <tr style={{ background: "#F1F5F9", height: 28 }} className="border-t border-slate-200">
                      <td colSpan={4} className="text-right pr-3 font-bold text-slate-600 uppercase tracking-wide">TOTAL EQUIPOS</td>
                      <td className="text-right pr-3 font-bold tabular-nums text-[#2563EB]">{fmtMon(totalEquipos)}</td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
              </div>
              {/* Buscador de equipos inline */}
              {mostrarBuscadorEquipo && (
                <BuscadorCatalogo<PrecioEquipoResult>
                  endpoint="/api/precios-equipos"
                  campoPrecio="precioHora"
                  placeholder="Buscar equipo... (ej: andamio, hormigonera, grúa)"
                  onSeleccionar={agregarDesdeEquipo}
                  onManual={agregarEquipoManual}
                  onCancelar={() => setMostrarBuscadorEquipo(false)}
                />
              )}
              {!mostrarBuscadorEquipo && (
                <div className="pl-4 pt-1.5">
                  {!soloLectura && (<button onClick={() => setMostrarBuscadorEquipo(true)} className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors">
                    <Plus className="w-3 h-3" /> Agregar equipo
                  </button>)}
                </div>
              )}
            </div>
          </SeccionAPU>
          </fieldset>
        </div>

        {/* Resumen APU — pie fijo */}
        <div className="flex-shrink-0 border-t border-slate-200 bg-[#F8FAFC] px-5 py-4 space-y-2">
          <fieldset disabled={soloLectura} className="min-w-0 space-y-2">
          <SeccionAPU
            titulo="Resumen y Precio Total"
            defaultAbierta={false}
            headerExtra={
              <span className="text-sm font-bold tabular-nums text-[#2563EB] whitespace-nowrap">
                {rubro.cantidad != null ? (
                  fmtMoneda(precioFinal * rubro.cantidad, moneda)
                ) : (
                  <>
                    {fmtMoneda(precioFinal, moneda)}
                    <span className="font-normal text-slate-400">/unidad</span>
                  </>
                )}
              </span>
            }
          >
            <div className="px-4 pt-3 pb-3 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-500">Costo directo (Mat + MO + Equipos + Aportes Patr.)</span>
                <span className="font-semibold tabular-nums text-slate-700">{fmtMon(costoDirecto)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500">Utilidad</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      value={apu.utilidadPct}
                      onChange={(e) => onApuChange({ ...apu, utilidadPct: parseFloat(e.target.value) || 0 })}
                      className="w-10 text-center text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-[4px] focus:outline-none focus:ring-1 focus:ring-[#2563EB]/30"
                    />
                    <span className="text-xs text-slate-400">%</span>
                  </div>
                  {/* Candado — mismo patrón de tooltip oscuro que "Agregar
                      título"/"Agregar capítulo" (group + group-hover, sin
                      librería). Cerrado (Lock) = utilidadFija true, este
                      rubro no se toca al propagar un cambio general de
                      Utilidad; abierto (LockOpen) = sigue a la tarjeta
                      general cuando se propague. */}
                  <div className="group relative">
                    <button
                      type="button"
                      onClick={() => onToggleUtilidadFija(!!apu.utilidadFija)}
                      className={cn(
                        "p-0.5 rounded transition-colors",
                        apu.utilidadFija ? "text-[#2563EB]" : "text-slate-300 hover:text-slate-500"
                      )}
                      aria-label={apu.utilidadFija ? "Utilidad fija — click para desbloquear" : "Fijar utilidad de este rubro"}
                    >
                      {apu.utilidadFija ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
                    </button>
                    <div className="pointer-events-none absolute left-0 top-full mt-2 hidden group-hover:block z-20 w-56">
                      <div className="rounded-[8px] bg-[#1A3A5C] text-white text-xs leading-relaxed px-3 py-2 shadow-lg">
                        Fija la utilidad de este rubro — no se verá afectado si cambiás el % general en Gastos Generales y Beneficio.
                      </div>
                    </div>
                  </div>
                </div>
                <span className="font-semibold tabular-nums text-slate-700">{fmtMon(costoDirecto * apu.utilidadPct / 100)}</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                <span className="text-sm font-bold text-[#1A3A5C] uppercase tracking-wide">Precio unitario</span>
                <span className="text-xl font-bold tabular-nums text-[#2563EB]">{fmtMoneda(precioFinal, moneda)}</span>
              </div>

              {rubro.cantidad != null && (
                <>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Cantidad total del rubro</span>
                    <span className="font-semibold tabular-nums text-slate-700">
                      {fmtRendimiento(rubro.cantidad)} {rubro.unidad}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-100">
                    <span className="text-sm font-bold text-[#1A3A5C] uppercase tracking-wide">Costo total del rubro</span>
                    <span className="text-lg font-bold tabular-nums text-[#2563EB]">
                      {fmtMoneda(precioFinal * rubro.cantidad, moneda)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </SeccionAPU>

          {!soloLectura && (
            <button
              onClick={() => { cancelarGuardadoPendiente(); onAplicar(precioFinal, apu); }}
              className="w-full mt-1 py-2.5 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
            >
              Aplicar al rubro
            </button>
          )}
          </fieldset>
        </div>
      </motion.div>
      </div>
    </motion.div>
  );
}

// Modal "Agregar título" — antes un window.prompt() nativo. Mismo patrón que
// ModalCalibrarEscala en Visor.tsx (título + X, un input, error inline,
// Cancelar/Guardar) para el mismo nivel de pulido que el resto de los
// modales chicos de la app. (Los capítulos se agregan con
// ModalSelectorCapitulosTitulo, desde el "+ Agregar capítulo" del final de la
// lista — ya no hay un modal de texto libre para capítulos.)
function ModalAgregarTitulo({
  onClose,
  onGuardar,
}: {
  onClose: () => void;
  onGuardar: (nombre: string) => Promise<void>;
}) {
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    if (!nombre.trim()) return;
    setGuardando(true);
    setError(null);
    try {
      await onGuardar(nombre.trim());
      onClose();
    } catch {
      setError("No se pudo agregar el título. Probá de nuevo.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white rounded-[16px] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-bold text-[#1A3A5C]">Agregar título</h2>
          <button onClick={onClose} className="p-1.5 rounded-[6px] text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 space-y-2.5">
          <label className="block text-sm font-semibold text-[#1A3A5C]">Nombre del título</label>
          <input
            type="text"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej. Impermeabilización azotea"
            autoFocus
            className="w-full px-3 py-2 rounded-[10px] border border-slate-300 bg-[#F8FAFC] text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-100 transition-all"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <div className="px-5 py-4 border-t border-slate-200 flex justify-end gap-2">
          <button
            onClick={onClose}
            disabled={guardando}
            className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Cancelar
          </button>
          <button
            onClick={guardar}
            disabled={!nombre.trim() || guardando}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 rounded-[8px] text-sm font-semibold text-white transition-colors",
              !nombre.trim() || guardando ? "bg-slate-300 cursor-not-allowed" : "bg-[#2563EB] hover:bg-[#1D4ED8]"
            )}
          >
            {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}

// Modal "+ Agregar capítulo" (al final de la lista de capítulos) — reusa
// SelectorCapitulosEstandar (Lista estándar + escritura manual con toggles).
// La selección se acumula localmente adentro del modal y recién se persiste
// (un POST por capítulo, secuencial) cuando el usuario aprieta "Agregar".
// `titulo` null = vista plana (un solo título): el título único es implícito
// (la vista plana no lo muestra), así que no se nombra en el encabezado del
// modal.
function ModalSelectorCapitulosTitulo({
  titulo,
  nombresExcluidos,
  onClose,
  onAgregar,
}: {
  titulo: Titulo | null;
  nombresExcluidos: string[];
  onClose: () => void;
  onAgregar: (seleccionados: CapituloSeleccionable[]) => Promise<void>;
}) {
  const [seleccion, setSeleccion] = useState<CapituloSeleccionable[]>([]);
  const [guardando, setGuardando] = useState(false);

  const activos = seleccion.filter((c) => c.activo && c.nombre.trim());

  const confirmar = async () => {
    if (activos.length === 0) return;
    setGuardando(true);
    try {
      await onAgregar(activos);
      onClose();
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-[16px] shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 flex-shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#1A3A5C]">Agregar capítulo</h2>
            {titulo && <p className="text-xs text-slate-400 mt-0.5">A &quot;{titulo.nombre}&quot;</p>}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-[6px] text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">
          <SelectorCapitulosEstandar
            capitulos={seleccion}
            onConfirmar={setSeleccion}
            nombresExcluidos={nombresExcluidos}
          />
        </div>
        <div className="px-5 py-4 border-t border-slate-200 flex justify-end gap-2 flex-shrink-0">
          <button
            onClick={onClose}
            disabled={guardando}
            className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-500 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Cancelar
          </button>
          <button
            onClick={confirmar}
            disabled={activos.length === 0 || guardando}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 rounded-[8px] text-sm font-semibold text-white transition-colors",
              activos.length === 0 || guardando ? "bg-slate-300 cursor-not-allowed" : "bg-[#2563EB] hover:bg-[#1D4ED8]"
            )}
          >
            {guardando && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {guardando ? "Agregando…" : `Agregar ${activos.length} capítulo${activos.length !== 1 ? "s" : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

// "+ Agregar capítulo" del final de la lista de capítulos (de cada título con
// 2+ títulos; de toda la lista en la vista plana y en el presupuesto vacío).
// Mismo aspecto de enlace que "+ Agregar rubro". Tooltip oscuro (patrón
// group/group-hover) que abre hacia ARRIBA: el botón vive al borde inferior
// de la tabla, dentro de contenedores con overflow (la tarjeta y el scroll
// horizontal), y abrir hacia abajo se recortaría. El padding vertical agranda
// la zona táctil en el celular sin cambiar el alto de la fila.
function BotonAgregarCapitulo({ onClick }: { onClick: () => void }) {
  return (
    <div className="group relative">
      <button
        onClick={onClick}
        className="flex items-center gap-1.5 whitespace-nowrap py-2 pr-4 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
      >
        <Plus className="w-3 h-3 flex-shrink-0" /> Agregar capítulo
      </button>
      <div className="pointer-events-none absolute left-0 bottom-full mb-1 hidden group-hover:block z-20 w-64">
        <div className="rounded-[8px] bg-[#1A3A5C] text-white text-xs leading-relaxed px-3 py-2 shadow-lg">
          Agrega un capítulo nuevo con sus propios rubros, que suma al Costo Directo
        </div>
      </div>
    </div>
  );
}

/* ─── Componente principal ────────────────────────────────── */
export default function ProyectoPage() {
  const params = useParams();
  const router = useRouter();
  const proyectoId = (params?.id as string) ?? "proyecto-demo-1";

  // ─── Estado ────────────────────────────────────────────────
  const [proyecto, setProyecto] = useState<ProyectoData | null>(null);
  const [menuPDFAbierto, setMenuPDFAbierto] = useState(false);
  const [descargandoPDF, setDescargandoPDF] = useState<string | null>(null);
  const [errorPDF, setErrorPDF] = useState<string | null>(null);
  const [mostrarConfirmEliminar, setMostrarConfirmEliminar] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const [mostrarConfirmEntregar, setMostrarConfirmEntregar] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const [habilitandoEdicion, setHabilitandoEdicion] = useState(false);
  const [convirtiendoAnteproyecto, setConvirtiendoAnteproyecto] = useState(false);
  const [modalConvertirPrueba, setModalConvertirPrueba] = useState(false);
  const [modalCupoAgotado, setModalCupoAgotado] = useState(false);
  // Selector estándar (Lista estándar + escritura manual) abierto desde el
  // "+ Agregar capítulo" del final de la lista en la vista plana (≤1
  // título, también con el presupuesto vacío). Con 2+ títulos cada uno
  // tiene el suyo (ver tituloParaAgregarCapitulos).
  const [mostrarSelectorCapitulosGlobal, setMostrarSelectorCapitulosGlobal] = useState(false);
  // Rubro cuya descripción está siendo editada — mientras tanto se muestra el valor real, no toTitleCase
  const [descripcionEnFoco, setDescripcionEnFoco] = useState<string | null>(null);
  // Rubro cuyo precio unitario está siendo editado — mientras tanto se muestra el texto crudo tipeado, no formateado (ver EdicionNumerica)
  const [precioUnitEnFoco, setPrecioUnitEnFoco] = useState<EdicionNumerica>(null);
  // Rubro cuya cantidad está siendo editada — mismo criterio
  const [cantidadEnFoco, setCantidadEnFoco] = useState<EdicionNumerica>(null);
  // Rubro con precio pactado (precioCongelado) tocado por primera vez en
  // esta sesión de edición — abre el modal "actualizar vigente vs.
  // mantener pactado" antes de dejar tocar cantidad/precioUnit.
  const [modalPrecioCongelado, setModalPrecioCongelado] = useState<{ capId: string; rubroId: string; descripcion: string } | null>(null);
  const [precioVigenteInfo, setPrecioVigenteInfo] = useState<{
    precioUnitAnterior: number; precioUnitVigente: number; diffPct: number;
  } | null>(null);
  const [cargandoPrecioVigente, setCargandoPrecioVigente] = useState(false);
  const [aplicandoPrecioVigente, setAplicandoPrecioVigente] = useState(false);
  // Loading states de feedback visual — Punto 3
  // Papelera rubro: id del rubro que se está borrando ahora (null = ninguno)
  const [eliminandoRubroId, setEliminandoRubroId] = useState<string | null>(null);
  // Papelera capítulo: id del capítulo que se está borrando ahora (null = ninguno)
  const [eliminandoCapituloId, setEliminandoCapituloId] = useState<string | null>(null);
  // Botón agregar capítulo: true mientras se está procesando para evitar doble click
  const [agregandoCapitulos, setAgregandoCapitulos] = useState(false);
  // Botón agregar rubro: capId cuyo botón está procesando (null = ninguno)
  const [agregandoRubroEnCap, setAgregandoRubroEnCap] = useState<string | null>(null);
  // Decisión ya tomada por rubro en esta sesión de edición — "mantener"
  // deja cantidad libre pero precioUnit sigue bloqueado en el valor
  // pactado; "actualizar" deja todo libre desde el precio vigente. Se
  // reinicia solo con un nuevo "Entregar" (recarga la página vía cargar()).
  const [decisionesPrecioRubro, setDecisionesPrecioRubro] = useState<Record<string, "mantener" | "actualizar">>({});
  const [capitulos, setCapitulos] = useState<Capitulo[]>([]);
  // Ref para leer siempre el estado más reciente de capitulos desde callbacks async
  const capitulosRef = useRef<Capitulo[]>([]);
  const [titulos, setTitulos] = useState<Titulo[]>([]);
  const [expandidos, setExpandidos] = useState<Set<string>>(new Set());
  const [titulosExpandidos, setTitulosExpandidos] = useState<Set<string>>(new Set());
  const [mostrarModalTitulo, setMostrarModalTitulo] = useState(false);
  // Título para el que está abierto el selector estándar de "+ Agregar
  // capítulo" (ver SelectorCapitulosEstandar) — null = cerrado.
  const [tituloParaAgregarCapitulos, setTituloParaAgregarCapitulos] = useState<Titulo | null>(null);
  const [apuData, setApuData] = useState<Record<string, APU>>({});
  // Rubros con al menos un material cuyo precio guardado quedó atrás del
  // vigente en PrecioMTOP — valor: descripciones de los materiales
  // afectados (para el tooltip). Amplía la condición del RefreshCw ámbar
  // que ya existía (precioAPUDesincronizado) sin reemplazarla.
  const [rubrosConPrecioDesactualizado, setRubrosConPrecioDesactualizado] = useState<Record<string, string[]>>({});
  // Precio vigente de catálogo por materialId — solo trae entradas para
  // materiales cuyo precio guardado quedó atrás (mismo cruce de arriba, ver
  // detectarPreciosDesactualizados). Alimenta el indicador puntual dentro
  // del DrawerAPU y el click de sincronizar (a nivel rubro o material).
  const [preciosVigentesPorMaterial, setPreciosVigentesPorMaterial] = useState<Record<string, ItemCatalogoMTOP>>({});
  // Jornal SUNCA vigente de "Medio Oficial" (Cat. V) — para clasificar la
  // Cuantía de la obra (ver computarCuantiaObra). DrawerAPU carga su propia
  // copia de categoriasLaborales por su cuenta (componente separado); esta
  // es la copia de este componente, no compartida.
  const [categoriasLaborales, setCategoriasLaborales] = useState<CategoriaLaboral[]>([]);
  const [drawerRubroId, setDrawerRubroId] = useState<string | null>(null);
  // "Guardar en biblioteca" (global, solo SUPERADMIN) y "Guardar en mi
  // biblioteca" (de la empresa, todos): estado del botón por rubro, con clave
  // `${destino}:${rubroId}`. null del hook (cargando) cuenta como "no": el
  // botón global no aparece hasta confirmar.
  const esSuperadmin = useSuperadmin() === true;
  // Entregar y Eliminar son solo de ADMIN y SUPERADMIN (el servidor también
  // lo exige). null (cargando) cuenta como "no": los botones no aparecen
  // para después desaparecer.
  const rolUsuario = useRolUsuario();
  const puedeEntregarYEliminar = rolUsuario === "ADMIN" || rolUsuario === "SUPERADMIN";
  // "guardado" lleva la lista de insumos que quedaron sin vínculo al
  // catálogo — vacía = todo vinculado.
  const [estadoBiblioteca, setEstadoBiblioteca] = useState<Record<string, "guardando" | { sinVinculo: string[] }>>({});
  // Qué rubros ya están en cada biblioteca, para ocultar el botón de guardar: se cargan una sola vez
  // al abrir el presupuesto (no un pedido por fila) y se comparan acá con el mismo criterio que usan
  // los endpoints para responder "ya_existe". null = todavía cargando (el botón no aparece hasta
  // saberlo, para que no parpadee); si la carga falla queda vacío y el servidor sigue siendo la red.
  //  - Mis rubros (Mi biblioteca): mismo nombre (normalizado) en SubrubroEmpresa de la empresa.
  //  - Global: misma descripción (normalizada), misma unidad y mismo capítulo del catálogo.
  const [enMiBiblioteca, setEnMiBiblioteca] = useState<Set<string> | null>(null);
  const [enBibliotecaGlobal, setEnBibliotecaGlobal] = useState<Set<string> | null>(null);
  useEffect(() => {
    let cancelado = false;
    fetch("/api/mi-biblioteca?modo=nombres")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: { nombre: string }[]) => {
        if (!cancelado) setEnMiBiblioteca(new Set((Array.isArray(lista) ? lista : []).map((x) => normalizarTextoBiblioteca(x.nombre))));
      })
      .catch(() => { if (!cancelado) setEnMiBiblioteca(new Set()); });
    return () => { cancelado = true; };
  }, []);
  useEffect(() => {
    if (!esSuperadmin) return;
    let cancelado = false;
    fetch("/api/subrubros-estandar")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: { descripcion: string; unidad: string; capituloId: string | null }[]) => {
        if (!cancelado) setEnBibliotecaGlobal(new Set((Array.isArray(lista) ? lista : []).map((x) => claveBibliotecaGlobal(x.capituloId, x.unidad, x.descripcion))));
      })
      .catch(() => { if (!cancelado) setEnBibliotecaGlobal(new Set()); });
    return () => { cancelado = true; };
  }, [esSuperadmin]);
  // Sugerencias automáticas de descompuesto no disponibles (cupo de la prueba
  // gratis usado en otro proyecto, prueba vencida…): aviso arriba del presupuesto.
  const [avisoAsistencia, setAvisoAsistencia] = useState<ErrorAcceso | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [leyesSociales, setLeyesSociales] = useState<LeyesSocialesData | null>(null);
  const [metodoMontoImponible, setMetodoMontoImponible] = useState<"apu" | "estimado" | null>(null);
  const [recalculandoMO, setRecalculandoMO] = useState(false);
  const [guardandoLeyes, setGuardandoLeyes] = useState(false);
  const [apuGenerando, setApuGenerando] = useState<Set<string>>(new Set());
  const [panelSubrubrosCapId, setPanelSubrubrosCapId] = useState<string | null>(null);
  // Pestaña del panel de subrubros abierto (panelSubrubrosCapId).
  const [pestanaPanel, setPestanaPanel] = useState<"catalogo" | "mis-rubros">("catalogo");
  // Rubro de Mis rubros que se está agregando a un capítulo.
  const [agregandoMisRubroId, setAgregandoMisRubroId] = useState<string | null>(null);
  const [subrubrosPorCapitulo, setSubrubrosPorCapitulo] = useState<Record<string, SubrubroEstandar[]>>({});
  const [cargandoSubrubros, setCargandoSubrubros] = useState(false);
  const [tabActiva, setTabActiva] = useState<"presupuesto" | "gestion-obra">("presupuesto");
  // Dólar BCU vigente para las conversiones U$S ↔ $UY de esta página (ver TCU).
  useEffect(() => {
    fetch("/api/tipo-cambio")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { valor?: number } | null) => {
        if (data?.valor && data.valor > 0) TCU = data.valor;
      })
      .catch(() => {});
  }, []);
  // Deep-link desde "Obras en curso": ?tab=gestion-obra abre esa pestaña
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "gestion-obra") setTabActiva("gestion-obra");
  }, []);

  // Refs para debounce de auto-save por rubro
  const debounceTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  // Fase 2, Etapa 3 — cache en memoria del catálogo canónico (nombre →
  // id), para resolver capituloId/subcapituloId sin pegarle a la DB en
  // cada apertura del panel de subrubros típicos. Se carga una sola vez.
  const catalogoCapitulosRef = useRef<Map<string, { id: string; subcapitulos: Map<string, string> }> | null>(null);
  const catalogoCapitulosPromiseRef = useRef<Promise<void> | null>(null);

  // Fase 2, Etapa 5 — cache en memoria de ParticionSubcapitulo (qué
  // subcapítulos de un CapituloCatalogo le corresponden a qué capítulo
  // real de proyecto). Se carga una sola vez, igual que el catálogo.
  const particionesRef = useRef<{ subcapituloId: string; capituloRealDestino: string; capituloCatalogoId: string }[] | null>(null);
  const particionesPromiseRef = useRef<Promise<void> | null>(null);

  // ─── Carga inicial desde la DB ─────────────────────────────
  const cargar = useCallback(async () => {
    try {
      const res = await fetchConReintentoSiTimeout(`/api/proyectos/${proyectoId}`, 20_000);
      if (!res.ok) throw new Error(`Error ${res.status} al cargar el proyecto`);
      const data = await res.json();

      // Mapear proyecto
      setProyecto({
        id:        data.id,
        nombre:    data.nombre,
        cliente:   data.cliente    ?? "",
        tipo:      data.tipo       ?? "",
        descripcion: data.descripcion ?? "",
        tipoContratacion: data.tipoContratacion ?? "PRIVADA",
        monedaContrato: data.monedaContrato ?? "PESOS",
        valorUR: data.valorUR ?? null,
        fechaValorUR: data.fechaValorUR ?? null,
        estado:    (data.estado as keyof typeof ESTADOS) in ESTADOS
                     ? (data.estado as keyof typeof ESTADOS)
                     : "ANTEPROYECTO",
        moneda:    data.moneda     ?? "UYU",
        area:      data.area       ?? 0,
        direccion: data.direccion  ?? "",
        memoriaDescriptiva: data.memoriaDescriptiva ?? null,
        notasPresupuesto: data.notasPresupuesto ?? null,
        resumenCalculoRapido: data.resumenCalculoRapido ?? null,
        textoOriginalCalculoRapido: data.textoOriginalCalculoRapido ?? null,
        calculoRapidoResultado: Array.isArray(data.calculoRapidoResultado) ? data.calculoRapidoResultado : null,
        createdAt: data.createdAt ?? null,
        fechaBaseIndice: data.fechaBaseIndice ?? null,
        ultimaActualizacionIndice: data.ultimaActualizacionIndice ?? null,
        generandoRubros: data.generandoRubros ?? false,
        incluyeIVA: data.incluyeIVA ?? false,
        // IVA del proyecto (ver Proyecto.descuentaIvaCompras / facturaConIva):
        // sin estas dos líneas la leyenda "Materiales con/sin IVA" y la fila
        // de IVA quedaban siempre en su valor por defecto.
        descuentaIvaCompras: data.descuentaIvaCompras ?? false,
        facturaConIva: data.facturaConIva ?? true,
        gastosGeneralesItems: Array.isArray(data.gastosGeneralesItems) ? data.gastosGeneralesItems : [],
        gastosGeneralesPctDefault: data.gastosGeneralesPctDefault ?? null,
        utilidadPctDefault: data.utilidadPctDefault ?? null,
        imprevistosPct: data.imprevistosPct ?? null,
        modoGastosGenerales: (data.modoGastosGenerales === "DETALLADO" ? "DETALLADO" : "PORCENTAJE") as ModoGastosGenerales,
        gastosGeneralesDetallado: Array.isArray(data.gastosGeneralesDetallado) ? data.gastosGeneralesDetallado : null,
        fechaInicio: data.fechaInicio ?? null,
        plazoObra: data.plazoObra ?? null,
        diasLaborales: data.diasLaborales ?? null,
        modalidadEjecucion: data.modalidadEjecucion ?? null,
        garantiaFielCumplimiento: data.garantiaFielCumplimiento ?? null,
        garantiaViciosOcultos: data.garantiaViciosOcultos ?? null,
        garantiaResponsabilidad: data.garantiaResponsabilidad ?? null,
        garantiaFielCumplimientoVence: data.garantiaFielCumplimientoVence ?? null,
        garantiaViciosOcultosVence: data.garantiaViciosOcultosVence ?? null,
        garantiaResponsabilidadVence: data.garantiaResponsabilidadVence ?? null,
        fechaUltimaEntrega: data.fechaUltimaEntrega ?? null,
        // satisfies: obliga a copiar TODOS los campos de ProyectoData. Un campo
        // nuevo declarado en ProyectoData y olvidado acá hace fallar
        // `npm run typecheck` (pasó el 2026-11-06 con los dos del IVA: la
        // pantalla nunca los veía).
      } satisfies Record<keyof ProyectoData, unknown>);

      // Mapear capítulos y rubros
      const caps: Capitulo[] = (data.capitulos ?? []).map((cap: {
        id: string; nombre: string; codigo?: string; color?: string;
        fechaInicio?: string | null; fechaFin?: string | null;
        capituloCatalogoId?: string | null;
        tituloId?: string | null;
        rubros: {
          id: string; codigo?: string; descripcion: string; unidad: string;
          cantidad: number; precioUnit: number; apu: unknown;
          precioCongelado?: number | null;
          trabajoEnAltura?: boolean;
          fechaInicio?: string | null; fechaFin?: string | null;
        }[];
      }) => ({
        id:          cap.id,
        nombre:      cap.nombre,
        codigo:      cap.codigo,
        color:       cap.color,
        fechaInicio: cap.fechaInicio,
        fechaFin:    cap.fechaFin,
        capituloCatalogoId: cap.capituloCatalogoId,
        tituloId:    cap.tituloId ?? null,
        rubros: (cap.rubros ?? []).map((r) => ({
          id:          r.id,
          codigo:      r.codigo,
          descripcion: r.descripcion,
          unidad:      r.unidad,
          cantidad:    r.cantidad   || null,
          precioUnit:  r.precioUnit || null,
          precioCongelado: r.precioCongelado ?? null,
          trabajoEnAltura: r.trabajoEnAltura ?? false,
          fechaInicio: r.fechaInicio ?? null,
          fechaFin:    r.fechaFin ?? null,
        })),
      }));
      setCapitulos(caps);

      const tits: Titulo[] = (data.titulos ?? []).map((t: { id: string; nombre: string; orden: number; color?: string }) => ({
        id: t.id,
        nombre: t.nombre,
        orden: t.orden,
        color: t.color,
      }));
      setTitulos(tits);
      setTitulosExpandidos(new Set(tits.map((t) => t.id)));

      // Expandir los 3 primeros con rubros — no mientras se están generando,
      // para no mostrar capítulos vacíos como si ya hubieran sido revisados
      if (!data.generandoRubros) {
        const conRubros = caps.filter((c) => c.rubros.length > 0).slice(0, 3).map((c) => c.id);
        setExpandidos(new Set(conRubros));
      }

      // Mapear APUs
      const apus: Record<string, APU> = {};
      for (const cap of (data.capitulos ?? [])) {
        for (const rubro of (cap.rubros ?? [])) {
          if (rubro.apu) {
            apus[rubro.id] = {
              materiales:         rubro.apu.materiales ?? [],
              manoObra:           rubro.apu.manoObra   ?? [],
              equipos:            rubro.apu.equipos    ?? [],
              gastosGeneralesPct: rubro.apu.gastosGeneralesPct ?? 0,
              utilidadPct:        rubro.apu.utilidadPct        ?? 10,
              utilidadFija:       rubro.apu.utilidadFija        ?? false,
              aportesPatronalesPct: rubro.apu.aportesPatronalesPct ?? APORTES_PATRONALES_PCT_LEGAL_DEFAULT,
              descuentaIvaMateriales: rubro.apu.descuentaIvaMateriales ?? false,
              porcentajePiedra:   rubro.apu.porcentajePiedra   ?? 0.30,
              dosificacion:       rubro.apu.dosificacion       ?? null,
            };
          }
        }
      }
      setApuData(apus);

      // Cruce contra el catálogo vigente de materiales — un solo fetch al
      // catálogo completo (mismo endpoint que ya usa /materiales, sin
      // parámetros), matching en memoria contra los materiales recién
      // cargados. No bloquea el resto de la carga: si falla, simplemente
      // no se detecta nada (no rompe la pantalla).
      fetch("/api/precios-mtop")
        .then((res) => (res.ok ? res.json() : []))
        .then((catalogo: ItemCatalogoMTOP[]) => {
          const { porRubro, porMaterial } = detectarPreciosDesactualizados(apus, Array.isArray(catalogo) ? catalogo : []);
          setRubrosConPrecioDesactualizado(porRubro);
          setPreciosVigentesPorMaterial(porMaterial);
        })
        .catch((err) => console.error("[cruce catálogo vigente]", err));
    } catch (err) {
      console.error("[cargar proyecto]", err);
      setErrorCarga(err instanceof Error ? err.message : "Error al cargar el proyecto");
    } finally {
      setCargando(false);
    }
  }, [proyectoId]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  // ─── Categorías laborales SUNCA (para la Cuantía de la obra) ───
  useEffect(() => {
    let cancelado = false;
    fetch("/api/categorias-laborales")
      .then((res) => res.json())
      .then((data: CategoriaLaboral[]) => { if (!cancelado) setCategoriasLaborales(Array.isArray(data) ? data : []); })
      .catch((err) => console.error("[categorías laborales]", err));
    return () => { cancelado = true; };
  }, []);

  // ─── Polling mientras se generan los rubros automáticos ────
  useEffect(() => {
    if (!proyecto?.generandoRubros) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/proyectos/${proyectoId}?light=1`);
        if (!res.ok) return;
        const data = await res.json();
        if (!data.generandoRubros) {
          clearInterval(interval);
          cargar();
        }
      } catch (err) {
        console.error("[poll generandoRubros]", err);
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [proyecto?.generandoRubros, proyectoId, cargar]);

  // ─── Carga de Leyes Sociales / BPS ─────────────────────────
  useEffect(() => {
    async function cargarLeyesSociales() {
      try {
        const res = await fetch(`/api/proyectos/${proyectoId}/leyes-sociales`);
        if (!res.ok) throw new Error("No se pudo cargar Leyes Sociales");
        const data = await res.json();
        setLeyesSociales({
          tipoContratante:  data.tipoContratante  ?? "empresa",
          montoImponibleMO: data.montoImponibleMO ?? 0,
          aucPct:           data.aucPct           ?? AUC_PCT_DEFAULT,
          focerPatronalPct: data.focerPatronalPct ?? LEYES_SOCIALES_DEFAULTS_FRACCION.focerPatronalPct,
          fscFocapPct:      data.fscFocapPct      ?? LEYES_SOCIALES_DEFAULTS_FRACCION.fscFocapPct,
          fosvocPct:        data.fosvocPct        ?? LEYES_SOCIALES_DEFAULTS_FRACCION.fosvocPct,
          frlPct:           data.frlPct           ?? LEYES_SOCIALES_DEFAULTS_FRACCION.frlPct,
          fondoGarantiaPct: data.fondoGarantiaPct ?? LEYES_SOCIALES_DEFAULTS_FRACCION.fondoGarantiaPct,
          horasLluviaPct:          data.horasLluviaPct          ?? LEYES_SOCIALES_DEFAULTS_FRACCION.horasLluviaPct,
          desgasteRopaPct:         data.desgasteRopaPct         ?? LEYES_SOCIALES_DEFAULTS_FRACCION.desgasteRopaPct,
          desgasteHerramientasPct: data.desgasteHerramientasPct ?? LEYES_SOCIALES_DEFAULTS_FRACCION.desgasteHerramientasPct,
          complementoTransportePct:data.complementoTransportePct ?? LEYES_SOCIALES_DEFAULTS_FRACCION.complementoTransportePct,
          snisAdicionalPct:        data.snisAdicionalPct        ?? LEYES_SOCIALES_DEFAULTS_FRACCION.snisAdicionalPct,
          focerPersonalPct: data.focerPersonalPct ?? LEYES_SOCIALES_DEFAULTS_FRACCION.focerPersonalPct,
          cajaProfesionalesTipo: normalizarTipoCaja(data.cajaProfesionalesTipo),
          coeficienteBpsPublica: data.coeficienteBpsPublica ?? COEFICIENTE_BPS_OBRA_PUBLICA_DEFAULT,
        });
      } catch (err) {
        console.error("[cargar leyes sociales]", err);
      }
    }
    cargarLeyesSociales();
  }, [proyectoId]);

  const recalcularMontoImponible = useCallback(async () => {
    setRecalculandoMO(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/leyes-sociales`, { method: "POST" });
      if (!res.ok) throw new Error("Error al recalcular");
      const data = await res.json();
      setLeyesSociales((prev) => prev ? { ...prev, montoImponibleMO: data.montoImponibleMO ?? 0 } : prev);
      setMetodoMontoImponible(data.metodo ?? null);
    } catch (err) {
      console.error("[recalcular MO]", err);
    } finally {
      setRecalculandoMO(false);
    }
  }, [proyectoId]);

  const guardarLeyesSociales = useCallback(async () => {
    if (!leyesSociales) return;
    setGuardandoLeyes(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/leyes-sociales`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(leyesSociales),
      });
      if (!res.ok) throw new Error("Error al guardar Leyes Sociales");
    } catch (err) {
      console.error("[guardar leyes sociales]", err);
    } finally {
      setGuardandoLeyes(false);
    }
  }, [proyectoId, leyesSociales]);

  // ─── Resumen del presupuesto — Gastos Generales / IVA ──────
  const guardarCampoProyecto = useCallback((campo: string, valor: unknown) => {
    const key = `proyecto:${campo}`;
    clearTimeout(debounceTimers.current[key]);
    debounceTimers.current[key] = setTimeout(async () => {
      try {
        await fetch(`/api/proyectos/${proyectoId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [campo]: valor }),
        });
      } catch (err) {
        console.error(`[auto-save proyecto:${campo}]`, err);
      }
    }, 800);
  }, [proyectoId]);

  const actualizarGastosGeneralesItems = useCallback((items: ItemGastoGeneral[]) => {
    setProyecto((prev) => prev ? { ...prev, gastosGeneralesItems: items } : prev);
    guardarCampoProyecto("gastosGeneralesItems", items);
  }, [guardarCampoProyecto]);

  // ─── Gastos Generales y Utilidades — defaults para rubros nuevos ──
  const actualizarModoGastosGenerales = useCallback((v: ModoGastosGenerales) => {
    setProyecto((prev) => prev ? { ...prev, modoGastosGenerales: v } : prev);
    guardarCampoProyecto("modoGastosGenerales", v);
  }, [guardarCampoProyecto]);

  const actualizarGastosGeneralesPctDefault = useCallback((v: number) => {
    setProyecto((prev) => prev ? { ...prev, gastosGeneralesPctDefault: v } : prev);
    guardarCampoProyecto("gastosGeneralesPctDefault", v);
  }, [guardarCampoProyecto]);

  const actualizarUtilidadPctDefault = useCallback((v: number) => {
    setProyecto((prev) => prev ? { ...prev, utilidadPctDefault: v } : prev);
    guardarCampoProyecto("utilidadPctDefault", v);
  }, [guardarCampoProyecto]);

  // null = campo vacío = 0%. El número llega ya validado (0-100) desde la
  // tarjeta; el servidor lo vuelve a validar.
  const actualizarImprevistosPct = useCallback((v: number | null) => {
    setProyecto((prev) => prev ? { ...prev, imprevistosPct: v } : prev);
    guardarCampoProyecto("imprevistosPct", v);
  }, [guardarCampoProyecto]);

  const actualizarGastosGeneralesDetallado = useCallback((categorias: CategoriaGastoGeneral[]) => {
    setProyecto((prev) => prev ? { ...prev, gastosGeneralesDetallado: categorias } : prev);
    guardarCampoProyecto("gastosGeneralesDetallado", categorias);
  }, [guardarCampoProyecto]);

  // ─── Garantías ──────────────────────────────────────────────
  const actualizarGarantiaFielCumplimiento = useCallback((v: string) => {
    setProyecto((prev) => prev ? { ...prev, garantiaFielCumplimiento: v } : prev);
    guardarCampoProyecto("garantiaFielCumplimiento", v);
  }, [guardarCampoProyecto]);

  const actualizarGarantiaViciosOcultos = useCallback((v: string) => {
    setProyecto((prev) => prev ? { ...prev, garantiaViciosOcultos: v } : prev);
    guardarCampoProyecto("garantiaViciosOcultos", v);
  }, [guardarCampoProyecto]);

  const actualizarGarantiaResponsabilidad = useCallback((v: string) => {
    setProyecto((prev) => prev ? { ...prev, garantiaResponsabilidad: v } : prev);
    guardarCampoProyecto("garantiaResponsabilidad", v);
  }, [guardarCampoProyecto]);

  // Vencimiento de cada garantía — fecha "solo día" (YYYY-MM-DD) o "" para borrarla.
  const actualizarVencimientoGarantia = useCallback(
    (
      campo: "garantiaFielCumplimientoVence" | "garantiaViciosOcultosVence" | "garantiaResponsabilidadVence",
      v: string
    ) => {
      setProyecto((prev) => (prev ? { ...prev, [campo]: v ? `${v}T00:00:00.000Z` : null } : prev));
      guardarCampoProyecto(campo, v || null);
    },
    [guardarCampoProyecto]
  );

  const proyectoActivo = proyecto ?? PROYECTO;

  // Descarga del presupuesto en PDF. Antes era un link a una pestaña nueva: en el celular
  // (y con bloqueador de ventanas) quedaba en blanco y, si el servidor fallaba, se veía un
  // JSON suelto. Ahora se pide el archivo acá, se descarga directo y un fallo se avisa.
  async function descargarPDF(modo: "cerrado" | "abierto" | "interno") {
    setErrorPDF(null);
    setDescargandoPDF(modo);
    try {
      const res = await fetch(`/api/proyectos/${proyectoActivo.id}/pdf?modo=${modo}`);
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { mensaje?: string; ref?: string } | null;
        const motivo =
          data?.mensaje ??
          (res.status === 401
            ? "Tu sesión venció. Volvé a ingresar."
            : res.status === 404
              ? "No encontramos el proyecto."
              : `El servidor respondió con un error (${res.status}).`);
        setErrorPDF(`${motivo}${data?.ref ? ` (código ${data.ref})` : ""}`);
        return;
      }
      const blob = await res.blob();
      const cabecera = res.headers.get("Content-Disposition") ?? "";
      const codificado = /filename\*=UTF-8''([^;]+)/.exec(cabecera)?.[1];
      let nombre = "Presupuesto.pdf";
      try {
        if (codificado) nombre = decodeURIComponent(codificado);
      } catch {
        /* nombre por defecto */
      }
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setMenuPDFAbierto(false);
    } catch (err) {
      console.error("[descargarPDF]", err);
      setErrorPDF("No pudimos conectarnos con el servidor. Revisá tu conexión y probá de nuevo.");
    } finally {
      setDescargandoPDF(null);
    }
  }
  const moneda = proyectoActivo.moneda;
  const estado = ESTADOS[proyectoActivo.estado] ?? ESTADOS.ANTEPROYECTO;
  const esAnteproyecto = proyectoActivo.estado === "ANTEPROYECTO";
  // Presupuesto entregado — solo lectura hasta "Habilitar edición" (ver
  // guards reales en las rutas PATCH/DELETE/POST de rubros y capítulos).
  const soloLectura = proyectoActivo.estado === "FINALIZADO";
  const totalGeneral = capitulos.reduce((s, c) => s + totalCapitulo(c), 0);
  // Costo Directo → Costos Indirectos → Utilidad agregados a nivel
  // proyecto — reemplazan a la vieja tarjeta fija Total/IVA/Total+IVA (ver
  // costoAgregado.ts). Sobre datos ya cargados en memoria, sin consulta
  // nueva — mismo patrón que computarMOTotalPorCapitulo.
  const costoDirectoAgregado = calcularCostoDirectoAgregado(capitulos, apuData);
  // Complementos salariales (Convenio SUNCA) — costo directo del empleador,
  // se suma al Costo Directo antes de Gastos Generales (no es Leyes Sociales).
  const totalComplementosSalariales = leyesSociales && proyectoActivo.tipoContratacion !== "PUBLICA"
    ? leyesSociales.montoImponibleMO * (
        (leyesSociales.horasLluviaPct ?? 0) +
        (leyesSociales.desgasteRopaPct ?? 0) +
        (leyesSociales.desgasteHerramientasPct ?? 0) +
        (leyesSociales.complementoTransportePct ?? 0)
      )
    : 0;
  const costoDirectoConComplementos = costoDirectoAgregado.total + totalComplementosSalariales;
  const costosIndirectosAgregados = calcularCostosIndirectosAgregados(
    proyecto?.modoGastosGenerales,
    proyecto?.gastosGeneralesDetallado,
    proyecto?.gastosGeneralesPctDefault,
    costoDirectoConComplementos,
    proyecto?.gastosGeneralesItems,
    proyecto?.imprevistosPct
  );
  // Ítems de Gastos Generales Detallado marcados exentoIVA (ej. Timbres
  // CJP) — siguen sumando a costoTotalAgregado, pero salen de la base del
  // 22% más abajo (ver gastosGenerales.ts).
  const costosIndirectosExento = calcularCostosIndirectosExento(
    proyecto?.modoGastosGenerales,
    proyecto?.gastosGeneralesDetallado
  );
  // Monto de Imprevistos solo para mostrarlo en la tarjeta — ya viene
  // sumado dentro de costosIndirectosAgregados (misma función pura).
  const montoImprevistos = calcularImprevistos(costoDirectoConComplementos, proyecto?.imprevistosPct);
  const utilidadAgregada = calcularUtilidadAgregada(capitulos, apuData);
  // Mismos términos derivados que ya calcula TarjetaCostoTotalPrecioFinal
  // internamente a partir de costoDirecto+montoGastosGeneralesYBeneficio —
  // nombrados acá (en vez de solo inline en esa tarjeta) para que
  // SeccionResumenPresupuesto pueda mostrarlos como filas de solo lectura,
  const montoGastosGeneralesYBeneficio = costosIndirectosAgregados + utilidadAgregada;
  const costoTotalAgregado = costoDirectoConComplementos + montoGastosGeneralesYBeneficio;
  // 0 si el proyecto no factura IVA (empresa literal E o monotributo).
  const facturaConIva = proyecto?.facturaConIva ?? true;
  const montoIVAAgregado = calcularMontoIva(costoTotalAgregado, costosIndirectosExento, facturaConIva);
  const precioFinalAgregado = costoTotalAgregado + montoIVAAgregado;
  // Mismo cálculo que el header de SeccionLeyesSociales (montoAUC — Timbres
  // CJP se sacó de acá, ahora vive como ítem en Gastos Generales Detallado).
  // Obra pública: monto imponible × coeficiente BPS (SeccionLeyesSocialesPublica).
  const esObraPublica = proyectoActivo.tipoContratacion === "PUBLICA";
  const montoLeyesSociales = leyesSociales
    ? leyesSociales.montoImponibleMO * (esObraPublica ? leyesSociales.coeficienteBpsPublica : leyesSociales.aucPct)
    : null;
  // Obra pública con contrato en UR: equivalente del Precio Final en UR
  // (precio en pesos ÷ valor de la UR). Si el proyecto se muestra en U$S, se
  // pasa a pesos con el mismo dólar BCU de la página (TCU). Privada: nada.
  const equivalenteUR = esObraPublica && proyectoActivo.monedaContrato === "UR"
    ? {
        valorUR: proyectoActivo.valorUR ?? null,
        precioFinalPesos: moneda === "USD" ? precioFinalAgregado * TCU : precioFinalAgregado,
      }
    : null;
  // "Días de Obra" — caso empresa chica (una sola cuadrilla), ver
  // diasObra.ts. Sobre los mismos capitulos+apuData ya en memoria, sin
  // consulta nueva — mismo patrón que costoDirectoAgregado.
  const diasObra = calcularDiasObra(capitulos, apuData);
  const cuantiaObra = computarCuantiaObra(capitulos, apuData, categoriasLaborales);
  // Mismo jornal de referencia que usa computarCuantiaObra — se pasa aparte
  // a SeccionLeyesSociales para calcular sus propios jornales a partir de
  // data.montoImponibleMO (el monto imponible mostrado/editable en esa
  // sección), no del costo de mano de obra en vivo de cuantiaObra — ambos
  // pueden diferir (edición manual, o método "estimado" 38%).
  const jornalMedioOficial = categoriasLaborales.find((c) => c.categoria === "medio_oficial")?.jornal;
  const desgloseMOPorCapitulo = computarMOTotalPorCapitulo(capitulos, apuData);
  // Todo proyecto tiene siempre ≥1 Título (implícito o explícito, ver
  // POST /api/proyectos) — un título sin ningún capítulo no cuenta para
  // esta decisión, mismo criterio que ya usan el PDF/Excel/Planilla de
  // Cómputo. Con ≤1 título, la vista se muestra plana (sin header de título,
  // numeración 01/02) — el caso simple de siempre, sin ningún rastro de que
  // por debajo exista un Titulo. Con 2+ títulos se agrupa por título
  // (N · Nombre, numeración N.M), incluso si alguno todavía no tiene
  // capítulos: así un título recién agregado se ve y tiene su propio
  // "+ Agregar capítulo" (ya no hay un botón global que mande el capítulo
  // al último título sin preguntar). Antes la decisión contaba solo los
  // títulos con contenido; en los 5 proyectos reales no cambia nada (todos
  // los que tienen 2+ títulos ya tenían 2+ con capítulos).
  const modoMultiTitulo = titulos.length >= 2;

  // Rubros sin APU con su ubicación, para el panel del aviso ámbar de Costo
  // Directo. Mismos rubros que cuenta calcularCostoDirectoAgregado, en el
  // orden en que aparecen en el presupuesto (por título y capítulo). Con un
  // solo título (el caso simple) la ubicación es solo el capítulo.
  const rubrosSinApuDetalle = (() => {
    const sinApu = new Set(costoDirectoAgregado.idsRubrosSinApu);
    if (sinApu.size === 0) return [];
    const nombreTitulo = new Map(titulos.map((t) => [t.id, t.nombre]));
    const ordenTitulo = new Map(titulos.map((t) => [t.id, t.orden]));
    const caps = modoMultiTitulo
      ? [...capitulos].sort((a, b) => (ordenTitulo.get(a.tituloId ?? "") ?? 0) - (ordenTitulo.get(b.tituloId ?? "") ?? 0))
      : capitulos;
    return caps.flatMap((cap) =>
      cap.rubros
        .filter((r) => sinApu.has(r.id))
        .map((r) => ({
          id: r.id,
          ubicacion: [
            ...(modoMultiTitulo ? [nombreTitulo.get(cap.tituloId ?? "") ?? "Sin título"] : []),
            cap.nombre,
          ],
          nombre: toTitleCase(r.descripcion) || "Rubro sin nombre",
        }))
    );
  })();
  const capitulosConSubtotal = capitulos.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    codigo: c.codigo,
    subtotal: totalCapitulo(c),
  }));

  const { filas: filasMateriales, total: totalMateriales } = useMemo(
    () => computarMaterialesGlobales(capitulos, apuData),
    [capitulos, apuData]
  );
  const materialesPorCapitulo = useMemo(
    () => computarMaterialesPorCapitulo(capitulos, apuData),
    [capitulos, apuData]
  );
  // Tarjeta "Materiales y Mano de Obra" — mismo criterio que la Cuantía de
  // obra para el total de MO, y jornales por categoría (ver
  // jornalesPorCategoria.ts), todo sobre capitulos + apuData en memoria.
  const totalManoObra = useMemo(
    () => computarCostoManoObraTotal(capitulos, apuData),
    [capitulos, apuData]
  );
  const jornalesPorCategoria = useMemo(
    () => calcularJornalesPorCategoria(capitulos, apuData, categoriasLaborales),
    [capitulos, apuData, categoriasLaborales]
  );

  // Rubro activo en el drawer
  const drawerRubro = drawerRubroId
    ? capitulos.flatMap((c) => c.rubros).find((r) => r.id === drawerRubroId) ?? null
    : null;
  const drawerCapId = drawerRubroId
    ? capitulos.find((c) => c.rubros.some((r) => r.id === drawerRubroId))?.id ?? null
    : null;
  // Default para el APU de un rubro SIN APU propio todavía (rubro recién
  // creado a mano) — usa el default del proyecto en vez de 10 fijo (ver
  // Proyecto.utilidadPctDefault). Gastos Generales ya no se prorratea por
  // rubro (pasó a ser un monto agregado a nivel proyecto, ver
  // costoAgregado.ts) — gastosGeneralesPct queda siempre en 0, campo inerte
  // que se conserva en el modelo pero ya no participa de ningún cálculo.
  const utilidadPctDefaultRubroNuevo = proyecto?.utilidadPctDefault ?? 10;
  // Aportes Patronales: se lee en vivo de Leyes Sociales del proyecto (ya
  // cargado en estado) — fallback al default legal si todavía no se
  // calculó Leyes Sociales para este proyecto (registro perezoso).
  const aportesPatronalesPctDefaultRubroNuevo = leyesSociales
    ? sumarAportesPatronalesPct(leyesSociales)
    : APORTES_PATRONALES_PCT_LEGAL_DEFAULT;
  const drawerAPU = drawerRubroId ? (apuData[drawerRubroId] ?? {
    materiales: [], manoObra: [], equipos: [],
    gastosGeneralesPct: 0, utilidadPct: utilidadPctDefaultRubroNuevo,
    aportesPatronalesPct: aportesPatronalesPctDefaultRubroNuevo, porcentajePiedra: 0.30,
    descuentaIvaMateriales: proyecto?.descuentaIvaCompras ?? false,
  }) : null;

  const toggleCapitulo = (id: string) => {
    setExpandidos((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const eliminarProyecto = async () => {
    setEliminando(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("No se pudo eliminar el proyecto");
      router.push("/proyectos");
    } catch (err) {
      console.error("[eliminarProyecto]", err);
      setEliminando(false);
      setMostrarConfirmEliminar(false);
    }
  };

  // "Entregar" — congela precioCongelado = precioUnit en TODOS los rubros
  // (server-side, ver /api/proyectos/[id]/entregar) y pasa a FINALIZADO.
  // Recarga todo desde la DB después, para que cada rubro tenga su
  // precioCongelado recién escrito reflejado en el estado local.
  const entregarProyecto = async () => {
    setEntregando(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}/entregar`, { method: "POST" });
      if (!res.ok) throw new Error("No se pudo entregar el proyecto");
      await cargar();
      // Nueva ronda de precios pactados — las decisiones de la ronda
      // anterior ("mantener"/"actualizar") ya no aplican.
      setDecisionesPrecioRubro({});
      setMostrarConfirmEntregar(false);
    } catch (err) {
      console.error("[entregarProyecto]", err);
    } finally {
      setEntregando(false);
    }
  };

  // "Habilitar edición" — vuelve a EN_CURSO sin tocar precioCongelado de
  // ningún rubro (sigue siendo la referencia "pactada" durante la edición).
  const habilitarEdicion = async () => {
    setHabilitandoEdicion(true);
    try {
      const res = await fetch(`/api/proyectos/${proyectoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: "EN_CURSO" }),
      });
      if (!res.ok) throw new Error("No se pudo habilitar la edición");
      setProyecto((prev) => (prev ? { ...prev, estado: "EN_CURSO" } : prev));
    } catch (err) {
      console.error("[habilitarEdicion]", err);
    } finally {
      setHabilitandoEdicion(false);
    }
  };

  // "Convertir en proyecto completo" — mismo patrón que habilitarEdicion:
  // un anteproyecto (creado desde Cálculo Rápido, sin capítulos todavía)
  // pasa a EN_CURSO para señalar que ya se está desarrollando en serio. Si
  // todavía tiene el nombre de fórmula ("Anteproyecto — {tipo} en {zona}",
  // anteproyectos creados antes de que el nombre saliera del texto) y hay
  // texto del usuario, pasa a llamarse como ese texto. Un nombre que el
  // usuario ya cambió a mano no se toca.
  // Interceptor: si la empresa está en PRUEBA y tiene cupo disponible,
  // muestra un modal de confirmación antes de convertir.
  const handleConvertirClick = async () => {
    try {
      const res = await fetch("/api/cuenta/estado");
      if (res.ok) {
        const data = await res.json();
        if (data.estado === "PRUEBA") {
          const limiteProyecto = data.cupos?.proyectoAsistido?.limite ?? 0;
          const usadosProyecto = Array.isArray(data.proyectosAsistidos) ? data.proyectosAsistidos.length : 0;
          const cupoDisponible = limiteProyecto - usadosProyecto;
          if (cupoDisponible > 0) {
            setModalConvertirPrueba(true);
            return;
          } else {
            // Cupo agotado — bloquear la conversión y avisar
            setModalCupoAgotado(true);
            return;
          }
        }
      }
    } catch {
      // Si falla el chequeo, dejar pasar (no bloquear la conversión)
    }
    convertirEnProyectoCompleto();
  };

  const convertirEnProyectoCompleto = async () => {
    setModalConvertirPrueba(false);
    setConvirtiendoAnteproyecto(true);
    try {
      const nombreDelTexto = nombreDesdeTexto(proyecto?.textoOriginalCalculoRapido);
      const renombrar = !!nombreDelTexto && !!proyecto?.nombre.startsWith(PREFIJO_NOMBRE_FORMULA);
      // Si el anteproyecto guardó el desglose de Cálculo Rápido, se arma el presupuesto con él (mismo
      // camino que el asistente de Nuevo proyecto: generar-rubros clona los subrubros reales de la
      // biblioteca). Los anteproyectos anteriores a ese campo solo cambian de estado, como siempre.
      const desglose = proyecto?.calculoRapidoResultado?.length ? proyecto.calculoRapidoResultado : null;
      const res = await fetch(`/api/proyectos/${proyectoId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          estado: "EN_CURSO",
          ...(renombrar ? { nombre: nombreDelTexto } : {}),
          ...(desglose ? { generandoRubros: true } : {}),
        }),
      });
      if (!res.ok) throw new Error("No se pudo convertir el anteproyecto");
      setProyecto((prev) =>
        prev
          ? {
              ...prev,
              estado: "EN_CURSO",
              ...(renombrar && nombreDelTexto ? { nombre: nombreDelTexto } : {}),
              ...(desglose ? { generandoRubros: true } : {}),
            }
          : prev
      );
      if (desglose) {
        // generandoRubros: true ya muestra el banner "Generando rubros…" y dispara el polling que
        // recarga el presupuesto cuando el servidor termina.
        const resGen = await fetch(`/api/proyectos/${proyectoId}/generar-rubros`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ capitulosConMontos: desglose }),
        }).catch(() => null);
        if (!resGen?.ok) {
          console.error("[convertirEnProyectoCompleto] generar-rubros falló", resGen?.status);
          await fetch(`/api/proyectos/${proyectoId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ generandoRubros: false }),
          }).catch(() => {});
          setProyecto((prev) => (prev ? { ...prev, generandoRubros: false } : prev));
        }
      }
    } catch (err) {
      console.error("[convertirEnProyectoCompleto]", err);
    } finally {
      setConvirtiendoAnteproyecto(false);
    }
  };

  // Abre el modal de precio pactado — dispara al primer toque de
  // cantidad/precioUnit en un rubro con precioCongelado sin decisión
  // todavía en esta sesión. Trae el precio vigente recalculado para
  // mostrar la comparación antes de que el usuario elija.
  const abrirModalPrecioCongelado = useCallback(async (capId: string, rubro: Rubro) => {
    setModalPrecioCongelado({ capId, rubroId: rubro.id, descripcion: rubro.descripcion || "Rubro sin nombre" });
    setPrecioVigenteInfo(null);
    setCargandoPrecioVigente(true);
    try {
      const res = await fetch(`/api/rubros/${rubro.id}/precio-vigente`);
      if (!res.ok) throw new Error("No se pudo calcular el precio vigente");
      const data = await res.json();
      setPrecioVigenteInfo(data);
    } catch (err) {
      console.error("[abrirModalPrecioCongelado]", err);
    } finally {
      setCargandoPrecioVigente(false);
    }
  }, []);

  // "Mantener precio pactado" — no escribe nada: cantidad queda libre,
  // precioUnit sigue bloqueado en el valor ya pactado (ver render de los
  // inputs, filtra por decisionesPrecioRubro[rubro.id] === "mantener").
  const mantenerPrecioPactado = () => {
    if (!modalPrecioCongelado) return;
    setDecisionesPrecioRubro((prev) => ({ ...prev, [modalPrecioCongelado.rubroId]: "mantener" }));
    setModalPrecioCongelado(null);
  };

  // "Actualizar al precio vigente" — recomputa de verdad en el servidor
  // (lib/recalcularPrecioRubro.ts) y sincroniza precioUnit/precioCongelado
  // local con lo que quedó escrito; de ahí en más cantidad y precioUnit
  // quedan libres para este rubro.
  const actualizarAlPrecioVigente = async () => {
    if (!modalPrecioCongelado) return;
    const { capId, rubroId } = modalPrecioCongelado;
    setAplicandoPrecioVigente(true);
    try {
      const res = await fetch(`/api/rubros/${rubroId}/actualizar-precio-vigente`, { method: "POST" });
      if (!res.ok) throw new Error("No se pudo actualizar el precio vigente");
      const data = await res.json();
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.map((r) =>
              r.id !== rubroId ? r : { ...r, precioUnit: data.precioUnitVigente, precioCongelado: data.precioUnitVigente }
            ),
          }
        )
      );
      setDecisionesPrecioRubro((prev) => ({ ...prev, [rubroId]: "actualizar" }));
      setModalPrecioCongelado(null);
    } catch (err) {
      console.error("[actualizarAlPrecioVigente]", err);
    } finally {
      setAplicandoPrecioVigente(false);
    }
  };

  // Mantener ref sincronizado con el estado más reciente
  capitulosRef.current = capitulos;

  // Ref para llamar a sugerirAPU desde agregarRubro sin problema de orden de hooks
  const sugerirAPURef = useRef<((capId: string, rubroId: string) => void) | null>(null);

  const agregarRubro = useCallback(async (capId: string) => {
    // Debounce: evitar doble click en el botón de agregar rubro
    if (agregandoRubroEnCap === capId) return;
    setAgregandoRubroEnCap(capId);
    // Optimista: agrego un rubro temporal en UI
    const tempId = `temp-${Date.now()}`;
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: [...c.rubros, {
            id: tempId,
            descripcion: "",
            unidad: "",
            cantidad: null,
            precioUnit: null,
          }],
        }
      )
    );
    setExpandidos((prev) => new Set([...prev, capId]));

    try {
      const res = await fetch(`/api/capitulos/${capId}/rubros`, { method: "POST" });
      if (!res.ok) throw new Error("Error al crear rubro");
      const nuevoRubro = await res.json();

      // Leer datos del rubro desde ref (estado más reciente) ANTES de actualizar el ID
      // No usar setCapitulos updater para esto — el updater corre async (React 18 batching)
      const capActual = capitulosRef.current.find((c) => c.id === capId);
      const rubroActual = capActual?.rubros.find((r) => r.id === tempId);
      const desc = rubroActual?.descripcion?.trim() ?? "";
      const unidad = rubroActual?.unidad?.trim() ?? "";
      const cantidad = rubroActual?.cantidad ?? null;

      // Reemplazar el id temporal por el real de la DB
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.map((r) =>
              r.id === tempId ? { ...r, id: nuevoRubro.id } : r
            ),
          }
        )
      );

      // Persistir campos que el usuario tipió mientras el rubro tenía tempId
      // (actualizarRubro saltea el PATCH para IDs temporales)
      if (desc || unidad || cantidad !== null) {
        fetch(`/api/rubros/${nuevoRubro.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(desc && { descripcion: desc }),
            ...(unidad && { unidad }),
            ...(cantidad !== null && { cantidad }),
          }),
        }).catch((err) => console.error("[agregarRubro sync-patch]", err));
      }

      // Si el usuario ya completó descripción y unidad, disparar APU directamente
      // sin pasar por sugerirAPU (que haría lookup en estado que aún no se renderizó)
      if (desc) {
        const rubroId = nuevoRubro.id;
        setApuGenerando((prev) => new Set(prev).add(rubroId));
        fetch(`/api/rubros/${rubroId}/sugerir-apu`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            descripcion: desc,
            unidad,
            capitulo: capActual?.nombre ?? "",
            tipoObra: proyecto?.tipo ?? "",
          }),
        })
          .then((r) => jsonAsistido<{ materiales: MaterialSugerido[]; manoObra: { categoria: string; rendimiento: number; jornal: number }[]; precioUnitarioEstimado: number }>(r, setAvisoAsistencia))
          .then((data) => {
            if (!data) return;
            const nuevoAPU: APU = {
              gastosGeneralesPct: 0,
              utilidadPct: 10,
              aportesPatronalesPct: APORTES_PATRONALES_PCT_LEGAL_DEFAULT,
              descuentaIvaMateriales: proyecto?.descuentaIvaCompras ?? false,
              porcentajePiedra: 0.30,
              materiales: (data.materiales as MaterialSugerido[]).map(insumoDesdeSugerencia),
              manoObra: data.manoObra.map((mo: { categoria: string; rendimiento: number; jornal: number }, i: number) => ({
                id: `ai-mo-${i}`,
                categoria: mo.categoria,
                jornadaHs: 8,
                rendimiento: mo.rendimiento,
                jornalRef: mo.jornal,
              })),
              equipos: [],
            };
            setApuData((prev) => ({ ...prev, [rubroId]: nuevoAPU }));
            const precio = Math.round(data.precioUnitarioEstimado * 100) / 100;
            setCapitulos((prev) =>
              prev.map((c) =>
                c.id !== capId ? c : {
                  ...c,
                  rubros: c.rubros.map((r) =>
                    r.id !== rubroId ? r : { ...r, precioUnit: precio }
                  ),
                }
              )
            );
            guardarEnBibliotecaGlobal(desc, unidad, capActual?.nombre ?? "", precio, moneda);
          })
          .catch((err) => console.error("[agregarRubro sugerirAPU]", err))
          .finally(() => {
            setApuGenerando((prev) => {
              const s = new Set(prev);
              s.delete(rubroId);
              return s;
            });
          });
      }
    } catch (err) {
      console.error("[agregarRubro]", err);
      // Revertir si falla
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.filter((r) => r.id !== tempId),
          }
        )
      );
    } finally {
      setAgregandoRubroEnCap(null);
    }
  }, [moneda, agregandoRubroEnCap]);

  // Fase 2, Etapa 3 — carga (una sola vez) el catálogo canónico completo
  // y lo indexa por nombre para resolución O(1) de capituloId/subcapituloId.
  const cargarCatalogoCapitulos = useCallback(async () => {
    if (catalogoCapitulosRef.current) return;
    if (!catalogoCapitulosPromiseRef.current) {
      catalogoCapitulosPromiseRef.current = fetch("/api/catalogo-capitulos")
        .then((r) => (r.ok ? r.json() : []))
        .then((data: CapituloCatalogoInfo[]) => {
          const mapa = new Map<string, { id: string; subcapitulos: Map<string, string> }>();
          data.forEach((c) => {
            mapa.set(c.nombre, { id: c.id, subcapitulos: new Map(c.subcapitulos.map((s) => [s.nombre, s.id])) });
          });
          catalogoCapitulosRef.current = mapa;
        })
        .catch((err) => {
          console.error("[cargarCatalogoCapitulos]", err);
        });
    }
    await catalogoCapitulosPromiseRef.current;
  }, []);

  // Fase 2, Etapa 5 — carga (una sola vez) todas las filas de
  // ParticionSubcapitulo, para resolver el filtro de partición del
  // capítulo real actual sin pegarle a la DB en cada apertura del panel.
  const cargarParticiones = useCallback(async () => {
    if (particionesRef.current) return;
    if (!particionesPromiseRef.current) {
      particionesPromiseRef.current = fetch("/api/particion-subcapitulo")
        .then((r) => (r.ok ? r.json() : []))
        .then((data: { subcapituloId: string; capituloRealDestino: string; capituloCatalogoId: string }[]) => {
          particionesRef.current = data;
        })
        .catch((err) => {
          console.error("[cargarParticiones]", err);
        });
    }
    await particionesPromiseRef.current;
  }, []);

  const abrirSubrubrosPanel = useCallback(async (cap: Capitulo) => {
    setPanelSubrubrosCapId(cap.id);
    setPestanaPanel("catalogo");
    if (subrubrosPorCapitulo[cap.id]) return;

    setCargandoSubrubros(true);
    try {
      // Fase 2, Etapa 6b — único camino: capituloCatalogoId + ParticionSubcapitulo.
      // El fallback por alias de CAPITULOS_SAU (Etapas 3-5) se eliminó junto
      // con las columnas string de SubrubroEstandar. Un capítulo real sin
      // capituloCatalogoId (hoy: Imprevistos, Conexiones de Servicios,
      // Seguridad y Trabajos en Altura, Gastos Generales de Obra) ya
      // devolvía lista vacía con el fallback viejo — esto no cambia su
      // comportamiento visible.
      if (!cap.capituloCatalogoId) {
        setSubrubrosPorCapitulo((prev) => ({ ...prev, [cap.id]: [] }));
        return;
      }

      const [subrubros, preciosProyecto] = await Promise.all([
        fetch(`/api/subrubros-estandar?capituloId=${cap.capituloCatalogoId}`).then((r) => (r.ok ? r.json() : [])),
        // Precio de cada rubro tal como entraría a este proyecto (si falla,
        // el panel muestra el precio guardado, como antes).
        fetch(`/api/proyectos/${proyectoId}/precios-catalogo?capituloId=${cap.capituloCatalogoId}`)
          .then((r) => (r.ok ? r.json() : {}))
          .catch(() => ({})) as Promise<Record<string, number>>,
        cargarParticiones(),
        // Para poder resolver el id de "Implantación y Replanteo"
        // (esImplantacion en PanelSubrubrosEstandar). Cacheado, solo pega a
        // la red la primera vez que se abre cualquier panel.
        cargarCatalogoCapitulos(),
      ]);
      let lista: SubrubroEstandar[] = (subrubros as SubrubroEstandar[]).map((s) => ({
        ...s,
        precioProyecto: preciosProyecto[s.id] ?? null,
      }));

      const particiones = particionesRef.current ?? [];
      const particionesDeEsteCatalogo = particiones.filter((p) => p.capituloCatalogoId === cap.capituloCatalogoId);
      const particionesParaEsteCapitulo = particionesDeEsteCatalogo.filter((p) => p.capituloRealDestino === cap.nombre);

      if (particionesParaEsteCapitulo.length > 0) {
        // Recorte angosto (ej. Pisos, Impermeabilizaciones, Muros,
        // Revoques, Herrería, Equipamiento, Obra Exterior/Jardín): solo
        // los subcapítulos particionados para ESTE capítulo real.
        const idsPermitidos = new Set(particionesParaEsteCapitulo.map((p) => p.subcapituloId));
        lista = lista.filter((s) => s.subcapituloId && idsPermitidos.has(s.subcapituloId));
      } else if (particionesDeEsteCatalogo.length > 0) {
        // "Paraguas": el capituloCatalogo tiene particiones, pero ninguna
        // apunta a este capítulo real — es el genérico (ej. Albañilería).
        // Solo se excluye un subcapítulo si su capítulo real de destino
        // EXISTE en este mismo proyecto (ej. Matisse Monet tiene
        // "Mampostería y muros"/"Revoques y enlucidos" separados — ahí sí
        // se excluyen de un eventual "Albañilería" combinado). Si el
        // proyecto no tiene ese capítulo separado (ej. HOGAR, todo junto
        // en "Albañilería"), el subcapítulo no tiene dónde más aparecer y
        // se queda en el paraguas.
        const nombresCapitulosDelProyecto = new Set(capitulos.map((c) => c.nombre));
        const idsExcluidos = new Set(
          particionesDeEsteCatalogo
            .filter((p) => nombresCapitulosDelProyecto.has(p.capituloRealDestino))
            .map((p) => p.subcapituloId)
        );
        lista = lista.filter((s) => !s.subcapituloId || !idsExcluidos.has(s.subcapituloId));
      }
      // Si no hay ninguna partición para este capituloCatalogoId, no se
      // filtra nada — se muestra la biblioteca completa de ese capítulo.

      setSubrubrosPorCapitulo((prev) => ({ ...prev, [cap.id]: lista }));
    } catch (err) {
      console.error("[abrirSubrubrosPanel]", err);
      setSubrubrosPorCapitulo((prev) => ({ ...prev, [cap.id]: [] }));
    } finally {
      setCargandoSubrubros(false);
    }
  }, [subrubrosPorCapitulo, cargarCatalogoCapitulos, cargarParticiones, capitulos, proyectoId]);

  const toggleSubrubrosPanel = useCallback((cap: Capitulo) => {
    if (panelSubrubrosCapId === cap.id) {
      setPanelSubrubrosCapId(null);
      return;
    }
    abrirSubrubrosPanel(cap);
  }, [panelSubrubrosCapId, abrirSubrubrosPanel]);

  // "Mis rubros" en el pie del capítulo: abre el panel en esa pestaña (o lo
  // cierra si ya estaba abierto ahí).
  const toggleMisRubrosPanel = useCallback((cap: Capitulo) => {
    if (panelSubrubrosCapId === cap.id && pestanaPanel === "mis-rubros") {
      setPanelSubrubrosCapId(null);
      return;
    }
    setPanelSubrubrosCapId(cap.id);
    setPestanaPanel("mis-rubros");
    setExpandidos((prev) => new Set([...prev, cap.id]));
  }, [panelSubrubrosCapId, pestanaPanel]);

  const cambiarPestanaPanel = useCallback((cap: Capitulo, p: "catalogo" | "mis-rubros") => {
    if (p === "catalogo") {
      abrirSubrubrosPanel(cap);
      return;
    }
    setPanelSubrubrosCapId(cap.id);
    setPestanaPanel("mis-rubros");
  }, [abrirSubrubrosPanel]);

  // Al expandir un capítulo sin rubros (o con rubros sin descripción), mostrar automáticamente la biblioteca de subrubros típicos
  const toggleCapituloConSubrubros = useCallback((cap: Capitulo) => {
    const yaExpandido = expandidos.has(cap.id);
    toggleCapitulo(cap.id);
    if (!yaExpandido && !proyecto?.generandoRubros && capituloVacio(cap) && cap.capituloCatalogoId) {
      abrirSubrubrosPanel(cap);
    }
  }, [expandidos, abrirSubrubrosPanel, proyecto?.generandoRubros]);

  const agregarRubroDesdeSubrubro = useCallback(async (capId: string, sub: SubrubroEstandar) => {
    setPanelSubrubrosCapId(null);
    const sinPrecio = sub.precioUY === 0;
    const precioUnit = sinPrecio ? null : precioDesdeSubrubro(sub, proyecto?.moneda ?? "UYU");
    const tempId = `temp-${Date.now()}`;
    const capActual = capitulos.find((c) => c.id === capId);
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: [...c.rubros, {
            id: tempId,
            descripcion: sub.descripcion,
            unidad: sub.unidad,
            cantidad: null,
            precioUnit,
          }],
        }
      )
    );
    setExpandidos((prev) => new Set([...prev, capId]));

    try {
      const res = await fetch(`/api/capitulos/${capId}/rubros`, { method: "POST" });
      if (!res.ok) throw new Error("Error al crear rubro");
      const nuevoRubro = await res.json();
      const rubroId = nuevoRubro.id;

      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.map((r) =>
              r.id === tempId ? { ...r, id: rubroId } : r
            ),
          }
        )
      );

      await fetch(`/api/rubros/${rubroId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descripcion: sub.descripcion,
          unidad: sub.unidad,
          ...(precioUnit !== null && { precioUnit }),
        }),
      });

      // Subrubro con APU estándar pre-cargado en la biblioteca — clonarlo al rubro real
      if (sub.tieneApuEstandar) {
        try {
          const resClon = await fetch(`/api/subrubros-estandar/${sub.id}/clonar-apu`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ rubroId }),
          });
          if (resClon.ok) {
            const { apu: apuClonado, rubro: rubroActualizado } = await resClon.json();
            const nuevoAPU = apuDesdeClonado(apuClonado);
            setApuData((prev) => ({ ...prev, [rubroId]: nuevoAPU }));
            setCapitulos((prev) =>
              prev.map((c) =>
                c.id !== capId ? c : {
                  ...c,
                  rubros: c.rubros.map((r) =>
                    r.id !== rubroId ? r : { ...r, precioUnit: rubroActualizado.precioUnit }
                  ),
                }
              )
            );
          }
        } catch (err) {
          console.error("[agregarRubroDesdeSubrubro clonarApu]", err);
        }
      }

      // Subrubro sin precio base (precioUY === 0) y sin APU estándar — disparar sugerencia de APU con IA
      if (sinPrecio && !sub.tieneApuEstandar) {
        setApuGenerando((prev) => new Set(prev).add(rubroId));
        fetch(`/api/rubros/${rubroId}/sugerir-apu`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            descripcion: sub.descripcion,
            unidad: sub.unidad,
            capitulo: capActual?.nombre ?? "",
            tipoObra: proyecto?.tipo ?? "",
          }),
        })
          .then((r) => jsonAsistido<{ materiales: MaterialSugerido[]; manoObra: { categoria: string; rendimiento: number; jornal: number }[]; precioUnitarioEstimado: number }>(r, setAvisoAsistencia))
          .then((data) => {
            if (!data) return;
            const nuevoAPU: APU = {
              gastosGeneralesPct: 0,
              utilidadPct: 10,
              aportesPatronalesPct: APORTES_PATRONALES_PCT_LEGAL_DEFAULT,
              descuentaIvaMateriales: proyecto?.descuentaIvaCompras ?? false,
              porcentajePiedra: 0.30,
              materiales: (data.materiales as MaterialSugerido[]).map(insumoDesdeSugerencia),
              manoObra: data.manoObra.map((mo: { categoria: string; rendimiento: number; jornal: number }, i: number) => ({
                id: `ai-mo-${i}`,
                categoria: mo.categoria,
                jornadaHs: 8,
                rendimiento: mo.rendimiento,
                jornalRef: mo.jornal,
              })),
              equipos: [],
            };
            setApuData((prev) => ({ ...prev, [rubroId]: nuevoAPU }));
            const precio = Math.round(data.precioUnitarioEstimado * 100) / 100;
            setCapitulos((prev) =>
              prev.map((c) =>
                c.id !== capId ? c : {
                  ...c,
                  rubros: c.rubros.map((r) =>
                    r.id !== rubroId ? r : { ...r, precioUnit: precio }
                  ),
                }
              )
            );
            guardarEnBibliotecaGlobal(sub.descripcion, sub.unidad, capActual?.nombre ?? "", precio, moneda);
          })
          .catch((err) => console.error("[agregarRubroDesdeSubrubro sugerirAPU]", err))
          .finally(() => {
            setApuGenerando((prev) => {
              const s = new Set(prev);
              s.delete(rubroId);
              return s;
            });
          });
      }
    } catch (err) {
      console.error("[agregarRubroDesdeSubrubro]", err);
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.filter((r) => r.id !== tempId),
          }
        )
      );
    }
  }, [proyecto?.moneda, proyecto?.tipo, capitulos, moneda]);

  // Rubro de Mis rubros (SubrubroEmpresa) → rubro nuevo en el capítulo, con
  // su APU copiado (POST /api/mi-biblioteca/[id]/clonar-apu: precios fijos de
  // Mis rubros, utilidad y aportes patronales del proyecto). Mismo esquema
  // optimista que agregarRubroDesdeSubrubro.
  const agregarRubroDesdeMisRubros = useCallback(async (capId: string, sub: SubrubroEmpresa) => {
    setAgregandoMisRubroId(sub.id);
    const precioEnMoneda = parseFloat((proyecto?.moneda === "USD" ? sub.precioUY / TCU : sub.precioUY).toFixed(2));
    const tempId = `temp-${Date.now()}`;
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: [...c.rubros, { id: tempId, descripcion: sub.nombre, unidad: sub.unidad, cantidad: null, precioUnit: precioEnMoneda }],
        }
      )
    );
    setExpandidos((prev) => new Set([...prev, capId]));

    try {
      const res = await fetch(`/api/capitulos/${capId}/rubros`, { method: "POST" });
      if (!res.ok) throw new Error("Error al crear rubro");
      const rubroId: string = (await res.json()).id;
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : { ...c, rubros: c.rubros.map((r) => (r.id === tempId ? { ...r, id: rubroId } : r)) }
        )
      );

      // Nombre y unidad primero: si la copia del APU fallara, el rubro igual queda con ellos.
      await fetch(`/api/rubros/${rubroId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descripcion: sub.nombre, unidad: sub.unidad }),
      });

      const resClon = await fetch(`/api/mi-biblioteca/${sub.id}/clonar-apu`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rubroId }),
      });
      if (!resClon.ok) throw new Error(`clonar-apu HTTP ${resClon.status}`);
      const { apu: apuClonado, rubro: rubroActualizado } = await resClon.json();
      setApuData((prev) => ({ ...prev, [rubroId]: apuDesdeClonado(apuClonado) }));
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.map((r) => (r.id !== rubroId ? r : { ...r, precioUnit: rubroActualizado.precioUnit })),
          }
        )
      );
      setPanelSubrubrosCapId(null);
    } catch (err) {
      console.error("[agregarRubroDesdeMisRubros]", err);
      setCapitulos((prev) =>
        prev.map((c) => (c.id !== capId ? c : { ...c, rubros: c.rubros.filter((r) => r.id !== tempId) }))
      );
      window.alert("No se pudo agregar el rubro de Mis rubros. Probá de nuevo.");
    } finally {
      setAgregandoMisRubroId(null);
    }
  }, [proyecto?.moneda]);

  const actualizarRubro = useCallback((capId: string, rubroId: string, field: keyof Rubro, value: string) => {
    // Actualización optimista en UI
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: c.rubros.map((r) =>
            r.id !== rubroId ? r : {
              ...r,
              // Cantidad: valores chicos (m³/m²), "." sigue siendo decimal
              // (parseFloat nativo + reemplazo de "," a "."). Precio
              // Unitario: puede llegar a los miles (ej. $35.781,42) — acá
              // "." se descarta como separador de miles, solo "," es
              // decimal (ver parsearDineroTipeado, mismo criterio que
              // materiales/page.tsx). Sin redondeo ni tope de decimales
              // para ninguno de los dos campos — lo que se tipea es lo
              // que se guarda.
              [field]: field === "cantidad"
                ? value === "" ? null : parseFloat(value.replace(",", "."))
                : field === "precioUnit"
                ? value === "" ? null : parsearDineroTipeado(value)
                : value,
            }
          ),
        }
      )
    );

    // Debounce: auto-save a la DB después de 800ms sin cambios
    if (rubroId.startsWith("temp-")) return; // no guardar temporales
    const key = `${rubroId}:${field}`;
    clearTimeout(debounceTimers.current[key]);
    debounceTimers.current[key] = setTimeout(async () => {
      try {
        // Mismo criterio que la actualización optimista de arriba —
        // Cantidad sigue tratando "." como decimal, Precio Unitario lo
        // descarta como separador de miles (parsearDineroTipeado).
        const parsedValue = field === "cantidad"
          ? value === "" ? 0 : parseFloat(value.replace(",", "."))
          : field === "precioUnit"
          ? value === "" ? 0 : parsearDineroTipeado(value)
          : value;
        await fetch(`/api/rubros/${rubroId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [field]: parsedValue }),
        });
      } catch (err) {
        console.error("[auto-save rubro]", err);
      }
    }, 800);
  }, []);

  // Toggle inmediato, sin debounce — el usuario espera feedback instantáneo
  const toggleTrabajoEnAltura = useCallback((capId: string, rubroId: string, actual: boolean) => {
    const nuevoValor = !actual;
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: c.rubros.map((r) =>
            r.id !== rubroId ? r : { ...r, trabajoEnAltura: nuevoValor }
          ),
        }
      )
    );
    if (rubroId.startsWith("temp-")) return;
    fetch(`/api/rubros/${rubroId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trabajoEnAltura: nuevoValor }),
    }).catch((err) => console.error("[toggle trabajoEnAltura]", err));
  }, []);

  // Candado de Utilidad — mismo patrón que toggleTrabajoEnAltura (optimista
  // + PATCH inmediato, sin debounce), pero vive en apuData (parte del APU),
  // no en capitulos. Usa el PATCH liviano de apu/route.ts (no el PUT
  // completo) para no recrear materiales/mano de obra/equipos por un
  // simple toggle.
  const toggleUtilidadFija = useCallback((rubroId: string, actual: boolean) => {
    const nuevoValor = !actual;
    setApuData((prev) => {
      const apuActual = prev[rubroId];
      if (!apuActual) return prev;
      return { ...prev, [rubroId]: { ...apuActual, utilidadFija: nuevoValor } };
    });
    if (rubroId.startsWith("temp-")) return;
    fetch(`/api/rubros/${rubroId}/apu`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ utilidadFija: nuevoValor }),
    }).catch((err) => console.error("[toggle utilidadFija]", err));
  }, []);

  const eliminarRubro = useCallback((capId: string, rubroId: string, descripcion: string) => {
    const tieneDescripcion = descripcion.trim() !== "";
    if (tieneDescripcion) {
      const ok = window.confirm(`¿Eliminar el rubro "${descripcion.trim()}"?`);
      if (!ok) return;
    }

    setEliminandoRubroId(rubroId);
    setCapitulos((prev) =>
      prev.map((c) =>
        c.id !== capId ? c : {
          ...c,
          rubros: c.rubros.filter((r) => r.id !== rubroId),
        }
      )
    );
    setEliminandoRubroId(null);

    if (rubroId.startsWith("temp-")) return; // no persistido aún — nada que borrar en la DB
    fetch(`/api/rubros/${rubroId}`, { method: "DELETE" }).catch((err) =>
      console.error("[eliminarRubro]", err)
    );
  }, []);

  // Copia el rubro + su APU a la biblioteca global (SubrubroEstandar,
  // destino "global") o a la biblioteca personal de la empresa
  // (SubrubroEmpresa, destino "empresa"). Si ya estaba (409 ya_existe) se
  // marca igual como guardado. Los insumos sin vínculo al catálogo vuelven en
  // la respuesta (el ícono queda ámbar con la lista). Los errores se muestran
  // con window.alert, mismo patrón que el resto de esta pantalla.
  const guardarRubroEnBiblioteca = useCallback(async (rubroId: string, destino: "global" | "empresa") => {
    const clave = `${destino}:${rubroId}`;
    const nombreBiblioteca = destino === "global" ? "la biblioteca" : "Mis rubros";
    setEstadoBiblioteca((prev) => ({ ...prev, [clave]: "guardando" }));
    let sinVinculo: string[] | null = null;
    try {
      const ruta = destino === "global" ? "guardar-en-biblioteca" : "guardar-en-mi-biblioteca";
      const res = await fetch(`/api/rubros/${rubroId}/${ruta}`, { method: "POST" });
      const data = await res.json().catch(() => null);
      if (res.ok) {
        sinVinculo = [
          ...(data?.materialesSinVinculo ?? []),
          ...(data?.equiposSinVinculo ?? []),
          ...(data?.manoObraSinVinculo ?? []),
        ];
      } else if (data?.error === "ya_existe") {
        sinVinculo = [];
      } else {
        window.alert(data?.mensaje ?? `No se pudo guardar el rubro en ${nombreBiblioteca}.`);
      }
    } catch (err) {
      console.error("[guardarRubroEnBiblioteca]", err);
      window.alert(`No se pudo guardar el rubro en ${nombreBiblioteca}.`);
    }
    setEstadoBiblioteca((prev) => {
      const siguiente = { ...prev };
      if (sinVinculo) siguiente[clave] = { sinVinculo };
      else delete siguiente[clave];
      return siguiente;
    });
  }, []);

  // Botón de guardado por rubro (spinner mientras guarda; verde = guardado
  // con todo vinculado, ámbar = guardado con insumos sin vínculo).
  const botonGuardarEnBiblioteca = (rubroId: string, destino: "global" | "empresa") => {
    const estado = estadoBiblioteca[`${destino}:${rubroId}`];
    const nombreBiblioteca = destino === "global" ? "biblioteca" : "Mis rubros";
    const Icono = destino === "global" ? BookmarkPlus : Bookmark;
    if (typeof estado === "object") {
      return (
        <span
          title={
            estado.sinVinculo.length === 0
              ? `Guardado en ${nombreBiblioteca}`
              : `Guardado en ${nombreBiblioteca} con materiales sin precio de catálogo: ${estado.sinVinculo.join(", ")}`
          }
          className={cn("flex items-center justify-center", estado.sinVinculo.length === 0 ? "text-emerald-600" : "text-amber-500")}
        >
          {destino === "global" ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5 fill-current" />}
        </span>
      );
    }
    return (
      <button
        onClick={() => guardarRubroEnBiblioteca(rubroId, destino)}
        disabled={estado === "guardando"}
        title={`Guardar en ${destino === "global" ? "biblioteca global" : nombreBiblioteca}`}
        aria-label={`Guardar en ${destino === "global" ? "biblioteca global" : nombreBiblioteca}`}
        className={cn(
          "flex items-center justify-center transition-colors disabled:cursor-wait",
          destino === "global" ? "text-[#2563EB] hover:text-[#1D4ED8]" : "text-slate-400 hover:text-blue-600"
        )}
      >
        {estado === "guardando" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Icono className="w-3.5 h-3.5" />}
      </button>
    );
  };

  // Edición inline del nombre de capítulo — mismo patrón que actualizarRubro:
  // update optimista + debounce 800ms + PATCH. No persiste si queda vacío.
  const actualizarNombreCapitulo = useCallback((capId: string, nombre: string) => {
    setCapitulos((prev) =>
      prev.map((c) => (c.id !== capId ? c : { ...c, nombre }))
    );

    const key = `capitulo-nombre:${capId}`;
    clearTimeout(debounceTimers.current[key]);
    debounceTimers.current[key] = setTimeout(async () => {
      const limpio = nombre.trim();
      if (!limpio) return; // no guardar nombre vacío
      try {
        await fetch(`/api/capitulos/${capId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nombre: limpio }),
        });
      } catch (err) {
        console.error("[actualizarNombreCapitulo]", err);
      }
    }, 800);
  }, []);

  // A diferencia de eliminarRubro, acá NO se borra optimistamente antes de
  // preguntarle al servidor: si el capítulo tiene rubros con certificaciones
  // de avance cargadas, el DELETE responde 409 y no se debe tocar el estado
  // local — ver nota de bloqueo estricto en /api/capitulos/[id]/route.ts.
  const eliminarCapitulo = useCallback(async (cap: Capitulo) => {
    const ok = window.confirm(
      cap.rubros.length > 0
        ? `¿Eliminar el capítulo "${cap.nombre}" y sus ${cap.rubros.length} rubro${cap.rubros.length !== 1 ? "s" : ""}?`
        : `¿Eliminar el capítulo "${cap.nombre}"?`
    );
    if (!ok) return;

    setEliminandoCapituloId(cap.id);
    try {
      const res = await fetch(`/api/capitulos/${cap.id}`, { method: "DELETE" });
      if (res.status === 409) {
        const data = await res.json();
        window.alert(data.mensaje ?? "No se puede eliminar este capítulo.");
        return;
      }
      if (!res.ok) throw new Error(`status ${res.status}`);
      setCapitulos((prev) => prev.filter((c) => c.id !== cap.id));
    } catch (err) {
      console.error("[eliminarCapitulo]", err);
    } finally {
      setEliminandoCapituloId(null);
    }
  }, []);

  const agregarTitulo = useCallback(async (nombre: string) => {
    const res = await fetch(`/api/proyectos/${proyectoId}/titulos`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nombre }),
    });
    if (!res.ok) throw new Error("No se pudo agregar el título");
    const nuevo = await res.json();
    setTitulos((prev) => [...prev, { id: nuevo.id, nombre: nuevo.nombre, orden: nuevo.orden, color: nuevo.color }]);
    setTitulosExpandidos((prev) => new Set(prev).add(nuevo.id));
  }, [proyectoId]);

  // Borrar un título nunca borra capítulos — el servidor los reasigna al
  // título de menor orden que quede en el proyecto, dentro de una
  // transacción (ver DELETE /api/titulos/[id]). Todo proyecto necesita
  // siempre ≥1 título, así que borrar el único que queda se rechaza — no
  // debería poder pasar desde acá (con ≤1 título la vista es plana y no
  // se muestra ningún botón de borrar título), pero se maneja el 400 por
  // las dudas. Se refetchea en vez de adivinar la reasignación en
  // cliente, para no arriesgar un estado local inconsistente.
  const eliminarTitulo = useCallback(async (titulo: Titulo) => {
    const capsDelTitulo = capitulosRef.current.filter((c) => c.tituloId === titulo.id);
    const ok = window.confirm(
      capsDelTitulo.length > 0
        ? `¿Eliminar el título "${titulo.nombre}"? Sus ${capsDelTitulo.length} capítulo${capsDelTitulo.length !== 1 ? "s" : ""} no se borra${capsDelTitulo.length !== 1 ? "n" : ""} — pasa${capsDelTitulo.length !== 1 ? "n" : ""} a otro título del proyecto.`
        : `¿Eliminar el título "${titulo.nombre}"?`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/titulos/${titulo.id}`, { method: "DELETE" });
      if (res.status === 400) {
        const data = await res.json();
        window.alert(data.mensaje ?? "No se puede eliminar este título.");
        return;
      }
      if (!res.ok) throw new Error(`status ${res.status}`);
      await cargar();
    } catch (err) {
      console.error("[eliminarTitulo]", err);
    }
  }, [cargar]);

  const asignarCapituloATitulo = useCallback(async (capId: string, tituloId: string) => {
    setCapitulos((prev) => prev.map((c) => (c.id === capId ? { ...c, tituloId } : c)));
    try {
      const res = await fetch(`/api/capitulos/${capId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tituloId }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
    } catch (err) {
      console.error("[asignarCapituloATitulo]", err);
    }
  }, []);

  // Crea, uno por uno (secuencial a propósito — el POST calcula `orden`
  // leyendo el último capítulo del proyecto antes de crear el suyo;
  // en paralelo varias llamadas leerían el mismo "último" y pisarían el
  // orden entre sí), los capítulos elegidos en el selector estándar,
  // todos con el tituloId del título donde se abrió el selector.
  // tituloId undefined = proyecto sin título cargado en el cliente: el
  // backend resuelve solo al título de menor orden (ver POST .../capitulos).
  const agregarCapitulosATitulo = useCallback(async (tituloId: string | undefined, seleccionados: CapituloSeleccionable[]) => {
    if (agregandoCapitulos) return; // debounce: evitar doble click
    setAgregandoCapitulos(true);
    try {
      for (const sel of seleccionados) {
        try {
          const res = await fetch(`/api/proyectos/${proyectoId}/capitulos`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nombre: sel.nombre, color: sel.color, tituloId }),
          });
          if (!res.ok) throw new Error(`status ${res.status}`);
          const nuevo = await res.json();
          setCapitulos((prev) => [
            ...prev,
            {
              id: nuevo.id,
              nombre: nuevo.nombre,
              codigo: nuevo.codigo,
              color: nuevo.color,
              rubros: nuevo.rubros ?? [],
              capituloCatalogoId: nuevo.capituloCatalogoId ?? null,
              tituloId: nuevo.tituloId ?? null,
            },
          ]);
        } catch (err) {
          console.error("[agregarCapitulosATitulo]", err);
        }
      }
    } finally {
      setAgregandoCapitulos(false);
    }
  }, [agregandoCapitulos]);

  const sugerirAPU = useCallback(async (capId: string, rubroId: string) => {
    if (rubroId.startsWith("temp-")) return;
    const cap = capitulos.find((c) => c.id === capId);
    const rubro = cap?.rubros.find((r) => r.id === rubroId);
    if (!rubro || !rubro.descripcion.trim()) return;
    if (apuData[rubroId]) return; // ya tiene APU — no sobreescribir

    setApuGenerando((prev) => new Set(prev).add(rubroId));
    try {
      const res = await fetch(`/api/rubros/${rubroId}/sugerir-apu`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descripcion: rubro.descripcion,
          unidad: rubro.unidad,
          capitulo: cap?.nombre ?? "",
          tipoObra: proyecto?.tipo ?? "",
        }),
      });
      const data = await jsonAsistido<{
        materiales: MaterialSugerido[];
        manoObra: { categoria: string; rendimiento: number; jornal: number }[];
        precioUnitarioEstimado: number;
      }>(res, setAvisoAsistencia);
      if (!data) return;

      // Construir objeto APU compatible con el estado local
      const nuevoAPU: APU = {
        gastosGeneralesPct: 0,
        utilidadPct: 10,
        aportesPatronalesPct: APORTES_PATRONALES_PCT_LEGAL_DEFAULT,
        descuentaIvaMateriales: proyecto?.descuentaIvaCompras ?? false,
        porcentajePiedra: 0.30,
        materiales: data.materiales.map(insumoDesdeSugerencia),
        manoObra: data.manoObra.map((mo, i) => ({
          id: `ai-mo-${i}`,
          categoria: mo.categoria,
          jornadaHs: 8,
          rendimiento: mo.rendimiento,
          jornalRef: mo.jornal,
        })),
        equipos: [],
      };

      setApuData((prev) => ({ ...prev, [rubroId]: nuevoAPU }));

      // Actualizar precio en UI
      const precio = Math.round(data.precioUnitarioEstimado * 100) / 100;
      setCapitulos((prev) =>
        prev.map((c) =>
          c.id !== capId ? c : {
            ...c,
            rubros: c.rubros.map((r) =>
              r.id !== rubroId ? r : { ...r, precioUnit: precio }
            ),
          }
        )
      );
      guardarEnBibliotecaGlobal(rubro.descripcion, rubro.unidad, cap?.nombre ?? "", precio, moneda);
    } catch (err) {
      console.error("[sugerirAPU]", err);
    } finally {
      setApuGenerando((prev) => { const s = new Set(prev); s.delete(rubroId); return s; });
    }
  }, [capitulos, apuData, proyecto, moneda]);

  // Mantener el ref actualizado para que agregarRubro pueda llamarla sin dep circular
  sugerirAPURef.current = sugerirAPU;

  const aplicarPrecioAPU = useCallback(async (rubroId: string, precio: number, apuActual: APU) => {
    const cap = capitulos.find((c) => c.rubros.some((r) => r.id === rubroId));
    if (!cap) return;

    const precioRedondeado = Math.round(precio * 100) / 100;

    // 1. Guardar APU completo en la DB
    try {
      await fetch(`/api/rubros/${rubroId}/apu`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(apuActual),
      });
    } catch (err) {
      console.error("[guardar APU]", err);
    }

    // 2. Actualizar precioUnit en DB y UI — actualizarRubro() espera el
    // mismo formato que tipearía un usuario (parsearDineroTipeado: "." es
    // separador de miles, "," es decimal), no el String() nativo de JS
    // ("." siempre decimal). Pasar String(precioRedondeado) acá hacía que
    // "73.18" se leyera como "7318" — inflaba el precio ~100x cada vez que
    // el cálculo no redondeaba a un entero (incidente real: EDIFICIO TORRE
    // SIGLO XXI, rubro "DEMOLICIÓN DE membrana" guardado como $143.384 en
    // vez de $1.433,84). fmtMon() ya formatea en ese mismo formato.
    actualizarRubro(cap.id, rubroId, "precioUnit", fmtMon(precioRedondeado));
    setDrawerRubroId(null);
  }, [capitulos, actualizarRubro]);

  // Sincroniza el/los material(es) de un rubro cuyo precio quedó atrás del
  // catálogo (PrecioMTOP) y encadena con aplicarPrecioAPU para recalcular y
  // guardar Rubro.precioUnit — SIN el paso de congelar que sí hace
  // aplicarPrecioVigenteRubro() (precio pactado, ver recalcularPrecioRubro.ts):
  // mismo criterio que corregir un material a mano. Sin soloMaterialId
  // sincroniza TODOS los materiales desactualizados del rubro (ícono en la
  // tabla); con soloMaterialId, solo ese (indicador puntual en el
  // DrawerAPU).
  const sincronizarPrecioAPU = useCallback(async (rubroId: string, apuActual: APU, soloMaterialId?: string) => {
    const idsASincronizar = soloMaterialId
      ? [soloMaterialId]
      : apuActual.materiales.filter((m) => preciosVigentesPorMaterial[m.id] != null).map((m) => m.id);
    if (idsASincronizar.length === 0) return;

    const apuSincronizado = aplicarPreciosVigentesAMateriales(apuActual, preciosVigentesPorMaterial, soloMaterialId);
    const { precioFinal } = calcAPU(apuSincronizado);

    setApuData((prev) => ({ ...prev, [rubroId]: apuSincronizado }));

    setPreciosVigentesPorMaterial((prev) => {
      const next = { ...prev };
      for (const id of idsASincronizar) delete next[id];
      return next;
    });

    setRubrosConPrecioDesactualizado((prev) => {
      const idsSincronizadosSet = new Set(idsASincronizar);
      const desactualizadosRestantes = apuSincronizado.materiales
        .filter((m) => !idsSincronizadosSet.has(m.id) && preciosVigentesPorMaterial[m.id] != null)
        .map((m) => m.descripcion);
      if (desactualizadosRestantes.length === 0) {
        if (!(rubroId in prev)) return prev;
        const next = { ...prev };
        delete next[rubroId];
        return next;
      }
      return { ...prev, [rubroId]: desactualizadosRestantes };
    });

    await aplicarPrecioAPU(rubroId, precioFinal, apuSincronizado);
  }, [aplicarPrecioAPU, preciosVigentesPorMaterial]);

  // Fila de un capítulo (colapsada + panel expandido de rubros) — extraída
  // del .map() original a una función nombrada (no un componente aparte,
  // para no tener que prop-drillear los ~30 handlers/estados que ya usa
  // por closure) así se puede invocar tanto desde el loop anidado bajo
  // cada Título como desde el loop plano de capítulos sin título.
  // codigoMostrado es el número ya calculado por el caller ("1.2" dentro
  // de un título, "03" si está suelto) — la fila no recalcula nada.
  function renderFilaCapitulo(cap: Capitulo, codigoMostrado: string) {
    const expandido = expandidos.has(cap.id);
    const totalCap = totalCapitulo(cap);

    return (
      <div key={cap.id} className={cn("border-b last:border-0", PALETA.capituloBordeClase)}>

        {/* Fila del capítulo — antes era un solo <button> (no se puede anidar
            el input de nombre ni el botón de borrar dentro de otro botón),
            ahora es un <div> con el toggle de expandir/colapsar en el click
            del fondo de la fila; el input y el botón de borrar cortan la
            propagación para no disparar el toggle al usarlos. */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => toggleCapituloConSubrubros(cap)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") toggleCapituloConSubrubros(cap);
          }}
          className={cn("w-full hidden md:grid items-center px-5 py-3 transition-colors text-left group cursor-pointer", PALETA.capituloFila)}
          style={{ gridTemplateColumns: GRID_CAPITULO }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-bold tabular-nums w-6 text-right flex-shrink-0" style={{ color: PALETA.capituloTexto }}>
              {codigoMostrado}
            </span>
            {/* min-w-[64px] en vez de min-w-0 — con el <select> de reasignación
                de título al lado (flex-shrink-0), el nombre podía colapsar a
                0px de ancho en pantallas angostas (bug reportado en mobile).
                Con un piso mínimo siempre queda algo visible, truncado con
                "..." si hace falta; la fila entera scrollea horizontal
                (ver overflow-x-auto en el envoltorio de la tabla) en vez de
                aplastar el nombre a nada. */}
            <input
              type="text"
              value={cap.nombre}
              onChange={(e) => actualizarNombreCapitulo(cap.id, e.target.value)}
              onClick={(e) => e.stopPropagation()}
              disabled={soloLectura}
              className={cn(
                "flex-1 min-w-[64px] text-sm font-semibold bg-transparent truncate focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 disabled:text-slate-400 disabled:cursor-default",
                PALETA.capituloTextoClase
              )}
            />
            {cap.rubros.length > 0 && (
              <span className={cn("text-[11px] flex-shrink-0", PALETA.capituloTextoSecundario)}>
                {cap.rubros.length} rubro{cap.rubros.length !== 1 ? "s" : ""}
              </span>
            )}
            {/* Solo con 2+ títulos con contenido — con ≤1 la vista es
                plana y no tiene sentido ofrecer "mover a otro título"
                (no hay otro visible). Todo capítulo tiene siempre un
                título real (ver schema.prisma), así que ya no existe
                "Sin título" como destino. */}
            {!soloLectura && modoMultiTitulo && (
              <select
                value={cap.tituloId ?? ""}
                onChange={(e) => asignarCapituloATitulo(cap.id, e.target.value)}
                onClick={(e) => e.stopPropagation()}
                title="Mover a otro título"
                className="flex-shrink-0 max-w-[120px] text-[11px] text-slate-400 bg-transparent border border-slate-200 rounded-[4px] px-1 py-0.5 focus:outline-none focus:border-[#2563EB]/40 hover:text-slate-600 hover:border-slate-300 transition-colors"
              >
                {titulos.map((t) => (
                  <option key={t.id} value={t.id}>{t.nombre}</option>
                ))}
              </select>
            )}
          </div>
          <div className="px-2 text-right">
            <span className="text-sm font-bold tabular-nums" style={{ color: totalCap > 0 ? PALETA.capituloTexto : "#CBD5E1" }}>
              {totalCap > 0 ? fmtMoneda(totalCap, moneda) : "—"}
            </span>
          </div>
          <div className="px-2 text-right" title="% de incidencia sobre el Total General del proyecto">
            <span className={cn("text-xs font-medium tabular-nums whitespace-nowrap", PALETA.capituloTextoSecundario)}>
              {fmtPct(pctIncidencia(totalCap, totalGeneral))}
            </span>
          </div>
          <div className="flex items-center justify-center">
            {!soloLectura && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  eliminarCapitulo(cap);
                }}
                disabled={eliminandoCapituloId === cap.id}
                title="Eliminar capítulo"
                className="opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-[4px] text-slate-300 hover:text-red-500 transition-colors disabled:opacity-100 disabled:text-red-400 disabled:cursor-wait"
                style={{ width: 20, height: 20 }}
              >
                {eliminandoCapituloId === cap.id
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <Trash2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
          <div className="flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
            {expandido ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </div>
        </div>

        {/* Header capítulo — mobile (< md): número, nombre, total y flecha;
            el nombre se edita desde la vista desktop. */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => toggleCapituloConSubrubros(cap)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") toggleCapituloConSubrubros(cap);
          }}
          className={cn("flex md:hidden items-center gap-3 px-4 py-3 cursor-pointer", PALETA.capituloFila)}
        >
          <span className="text-xs font-bold tabular-nums w-6 text-right flex-shrink-0" style={{ color: PALETA.capituloTexto }}>
            {codigoMostrado}
          </span>
          <span className={cn("flex-1 min-w-0 text-sm font-semibold truncate", PALETA.capituloTextoClase)}>{cap.nombre}</span>
          <span className="text-sm font-bold tabular-nums flex-shrink-0" style={{ color: totalCap > 0 ? PALETA.capituloTexto : "#CBD5E1" }}>
            {totalCap > 0 ? fmtMoneda(totalCap, moneda) : "—"}
          </span>
          <ChevronDown className={cn("w-4 h-4 text-slate-400 flex-shrink-0 transition-transform", expandido && "rotate-180")} />
        </div>

        {/* Panel expandido — rubros */}
        <AnimatePresence initial={false}>
          {expandido && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="border-t border-slate-100 overflow-x-auto">
                <div className="md:min-w-[800px]">

                {capituloVacio(cap) ? (
                  <>
                    {!soloLectura && (cap.capituloCatalogoId || panelSubrubrosCapId === cap.id) && (
                      <PanelSubrubrosEstandar
                        subrubros={subrubrosPorCapitulo[cap.id] ?? []}
                        cargando={cargandoSubrubros}
                        moneda={moneda}
                        capituloIdImplantacion={catalogoCapitulosRef.current?.get("Implantación y Replanteo")?.id}
                        onSeleccionar={(s) => agregarRubroDesdeSubrubro(cap.id, s)}
                        onCerrar={() => setPanelSubrubrosCapId(null)}
                        pestana={panelSubrubrosCapId === cap.id ? pestanaPanel : cap.capituloCatalogoId ? "catalogo" : "mis-rubros"}
                        onCambiarPestana={(p) => cambiarPestanaPanel(cap, p)}
                        conCatalogo={!!cap.capituloCatalogoId}
                        panelMisRubros={
                          <PanelMisRubros agregandoId={agregandoMisRubroId} onAgregar={(s) => agregarRubroDesdeMisRubros(cap.id, s)} />
                        }
                      />
                    )}
                    {/* Mismo pie que el capítulo con rubros (Rubros · Mis rubros
                        · Agregar rubro): antes acá decía "Agregar rubro
                        personalizado" y no estaba "Rubros", y confundía. */}
                    {!soloLectura && (
                      <div className="flex items-center gap-4 pl-6" style={{ height: 26, borderTop: "1px solid #F1F5F9" }}>
                        {cap.capituloCatalogoId && (
                          <button
                            onClick={() => toggleSubrubrosPanel(cap)}
                            title="Ver los rubros del catálogo para este capítulo"
                            className="text-[11px] text-slate-400 hover:text-slate-600 transition-colors"
                          >
                            Rubros
                          </button>
                        )}
                        <button
                          onClick={() => toggleMisRubrosPanel(cap)}
                          title="Elegir un rubro de Mis rubros"
                          className="text-[11px] text-slate-400 hover:text-slate-600 transition-colors"
                        >
                          Mis rubros
                        </button>
                        <button
                          onClick={() => agregarRubro(cap.id)}
                          disabled={agregandoRubroEnCap === cap.id}
                          className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors disabled:opacity-60 disabled:cursor-wait"
                        >
                          {agregandoRubroEnCap === cap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                          {agregandoRubroEnCap === cap.id ? "Agregando…" : "Agregar rubro"}
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                <>
                {/* Tabla de rubros — desktop (md+). En mobile se ve el card view de abajo. */}
                <div className="hidden md:block">
                {/* Header de columnas — usa GRID_RUBRO, comparte Total/% Incid. con GRID_CAPITULO */}
                <div className="grid items-center bg-slate-50 border-b border-slate-200 px-5" style={{ height: 28, gridTemplateColumns: GRID_RUBRO }}>
                  <div style={stickyIcono("#F8FAFC")} />
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider" style={stickyDescripcion("#F8FAFC")}>Descripción</div>
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-center">Unidad</div>
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Cantidad</div>
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Precio unit.</div>
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right">Total</div>
                  <div className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-right whitespace-nowrap">% Incid.</div>
                  <div />
                  <div />
                </div>

                {/* Filas */}
                <div>
                  {cap.rubros.map((rubro, rubroIdx) => {
                    const tieneAPU = !!apuData[rubro.id];
                    const apuPrecio = tieneAPU ? calcAPU(apuData[rubro.id]).precioFinal : 0;
                    const materialesSinPrecioRubro = tieneAPU
                      ? apuData[rubro.id].materiales.filter((m) => m.precioUnit === 0).length
                      : 0;
                    // Mismo criterio que el badge "Sin verificar" del panel, con el
                    // estado vivo del catálogo — ver materialSinVerificar.
                    const materialesPendientesVerificar = tieneAPU
                      ? apuData[rubro.id].materiales.filter(materialSinVerificar).length
                      : 0;
                    const precioAPUSinAplicar = tieneAPU && precioAPUDesincronizado(rubro.precioUnit, apuPrecio);
                    // Materiales de este rubro cuyo precio guardado quedó
                    // atrás del catálogo (PrecioMTOP) — detectado una sola
                    // vez al cargar el proyecto, ver rubrosConPrecioDesactualizado.
                    const materialesDesactualizadosCatalogo = rubrosConPrecioDesactualizado[rubro.id];
                    const catalogoDesactualizado = !!materialesDesactualizadosCatalogo?.length;
                    // Mismo ícono para las dos causas — ver RefreshCw abajo.
                    const precioDesactualizado = precioAPUSinAplicar || catalogoDesactualizado;
                    // Rubro con precio pactado (sobrevivió a un "Entregar") sin
                    // decisión todavía en esta sesión — cantidad/precioUnit se
                    // bloquean hasta elegir "actualizar" o "mantener" en el modal.
                    const decisionPrecio = decisionesPrecioRubro[rubro.id];
                    const pendienteDecisionPrecio = !soloLectura && rubro.precioCongelado != null && !decisionPrecio;

                    return (
                      <div
                        key={rubro.id}
                        className={cn(
                          "group grid items-center hover:bg-blue-50/20 transition-colors px-5 bg-white"
                        )}
                        style={{ height: 28, borderBottom: "1px solid #F1F5F9", gridTemplateColumns: GRID_RUBRO }}
                      >
                        {/* Botón APU + número */}
                        <div
                          className="flex items-center justify-end gap-1 pr-1"
                          style={stickyIcono(PALETA.rubroFondo)}
                        >
                          <button
                            onClick={() => setDrawerRubroId(rubro.id)}
                            title="Abrir descompuesto (APU)"
                            className={cn(
                              "flex items-center justify-center rounded-[4px] transition-colors",
                              drawerRubroId === rubro.id
                                ? "text-[#2563EB]"
                                : "text-slate-300 hover:text-[#2563EB]"
                            )}
                            style={{ width: 18, height: 18 }}
                          >
                            <LayoutList className="w-3 h-3" />
                          </button>
                          <span className="text-[11px] text-slate-400 tabular-nums w-5 text-right">
                            {rubroIdx + 1}
                          </span>
                        </div>

                        {/* Descripción + badge APU */}
                        <div
                          className="px-2 min-w-0 flex items-center gap-1.5"
                          style={stickyDescripcion(PALETA.rubroFondo)}
                        >
                          <input
                            type="text"
                            value={descripcionEnFoco === rubro.id ? rubro.descripcion : toTitleCase(rubro.descripcion)}
                            onChange={(e) => actualizarRubro(cap.id, rubro.id, "descripcion", e.target.value)}
                            onFocus={() => setDescripcionEnFoco(rubro.id)}
                            onBlur={() => { setDescripcionEnFoco(null); sugerirAPU(cap.id, rubro.id); }}
                            placeholder="Descripción del rubro"
                            disabled={soloLectura}
                            className="flex-1 min-w-0 text-sm text-slate-700 bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 placeholder:text-slate-300 disabled:text-slate-400 disabled:cursor-default"
                          />
                          {!soloLectura && rubro.precioCongelado != null &&
                            (decisionPrecio === "actualizar" ? (
                              <span className="flex-shrink-0" title="Precio actualizado al vigente en esta edición.">
                                <Lock className="w-3 h-3 text-slate-300" />
                              </span>
                            ) : (
                              // Sin decisión o con "mantener": el candado reabre el modal, así el
                              // usuario puede cambiar de opinión sin recargar la página.
                              <button
                                type="button"
                                onClick={() => abrirModalPrecioCongelado(cap.id, rubro)}
                                className="flex-shrink-0 hover:opacity-70 transition-opacity"
                                title={
                                  decisionPrecio === "mantener"
                                    ? "Precio entregado al cliente — precio unitario bloqueado en esta edición. Hacé clic para cambiar la decisión."
                                    : "Precio de entrega anterior — tocá el precio o el candado para mantenerlo o actualizarlo."
                                }
                              >
                                <Lock className={cn("w-3 h-3", pendienteDecisionPrecio ? "text-amber-500" : "text-slate-300")} />
                              </button>
                            ))}
                          {apuGenerando.has(rubro.id) && (
                            <span className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" title="Generando APU…" />
                          )}
                          {/* Mismo estado que el badge "Sin verificar" del descompuesto (todos los roles). */}
                          {materialesPendientesVerificar > 0 && (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); setDrawerRubroId(rubro.id); }}
                              title={`${materialesPendientesVerificar} material${materialesPendientesVerificar !== 1 ? "es" : ""} sin verificar precio de mercado — click para revisar en el descompuesto`}
                              className="flex-shrink-0 hover:opacity-70 transition-opacity"
                            >
                              <Clock className="w-3 h-3 text-amber-500" />
                            </button>
                          )}
                          {materialesSinPrecioRubro > 0 && (
                            <span
                              className="flex-shrink-0"
                              title={`Precio incompleto — ${materialesSinPrecioRubro} material${materialesSinPrecioRubro !== 1 ? "es" : ""} sin precio cargado`}
                            >
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                            </span>
                          )}
                          {precioDesactualizado && !soloLectura && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (catalogoDesactualizado) {
                                  sincronizarPrecioAPU(rubro.id, apuData[rubro.id]);
                                } else {
                                  aplicarPrecioAPU(rubro.id, apuPrecio, apuData[rubro.id]);
                                }
                              }}
                              title={
                                catalogoDesactualizado && precioAPUSinAplicar
                                  ? `${materialesDesactualizadosCatalogo!.length === 1 ? `"${materialesDesactualizadosCatalogo![0]}" cambió` : `${materialesDesactualizadosCatalogo!.length} materiales cambiaron`} de precio en el catálogo, y el APU tiene cambios sin aplicar (guardado ${fmtMon(rubro.precioUnit ?? 0)}, nuevo ${fmtMon(apuPrecio)}). Click para aplicar todo.`
                                  : catalogoDesactualizado
                                  ? `${materialesDesactualizadosCatalogo!.length === 1 ? `"${materialesDesactualizadosCatalogo![0]}" cambió` : `${materialesDesactualizadosCatalogo!.length} materiales cambiaron`} de precio en el catálogo — click para aplicar.`
                                  : `Cambios en el APU sin aplicar (guardado ${fmtMon(rubro.precioUnit ?? 0)}, nuevo ${fmtMon(apuPrecio)}). Click para aplicar.`
                              }
                              className="flex-shrink-0 hover:opacity-70 transition-opacity"
                            >
                              <RefreshCw className="w-3 h-3 text-amber-500" />
                            </button>
                          )}
                        </div>

                        <div className="px-2">
                          {rubro.unidad === "" || UNIDADES_ESTANDAR.includes(normalizarUnidad(rubro.unidad)) ? (
                            <select
                              value={normalizarUnidad(rubro.unidad)}
                              onChange={(e) => {
                                const val = e.target.value;
                                actualizarRubro(cap.id, rubro.id, "unidad", val === "__otra__" ? "" : val);
                                sugerirAPU(cap.id, rubro.id);
                              }}
                              disabled={soloLectura}
                              className="w-full text-sm text-slate-600 bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 text-center disabled:text-slate-400 disabled:cursor-default"
                            >
                              <option value="" disabled>—</option>
                              {UNIDADES_ESTANDAR.map((u) => (
                                <option key={u} value={u}>{u}</option>
                              ))}
                              <option value="__otra__">Otra…</option>
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={rubro.unidad}
                              onChange={(e) => actualizarRubro(cap.id, rubro.id, "unidad", e.target.value)}
                              onBlur={() => sugerirAPU(cap.id, rubro.id)}
                              placeholder="m²"
                              disabled={soloLectura}
                              className="w-full text-sm text-slate-600 bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 text-center placeholder:text-slate-300 disabled:text-slate-400 disabled:cursor-default"
                            />
                          )}
                        </div>
                        <div className="px-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              cantidadEnFoco?.id === rubro.id
                                ? cantidadEnFoco.texto
                                : (rubro.cantidad != null ? fmtRendimiento(rubro.cantidad) : "")
                            }
                            onChange={(e) => {
                              setCantidadEnFoco({ id: rubro.id, texto: e.target.value });
                              actualizarRubro(cap.id, rubro.id, "cantidad", e.target.value);
                            }}
                            onFocus={() => setCantidadEnFoco({ id: rubro.id, texto: rubro.cantidad != null ? String(rubro.cantidad) : "" })}
                            onBlur={() => setCantidadEnFoco(null)}
                            onMouseDown={(e) => {
                              if (pendienteDecisionPrecio) {
                                e.preventDefault();
                                abrirModalPrecioCongelado(cap.id, rubro);
                              }
                            }}
                            placeholder="0"
                            disabled={soloLectura}
                            readOnly={pendienteDecisionPrecio}
                            className={cn(
                              "w-full text-sm bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 text-right placeholder:text-slate-300 disabled:text-slate-400 disabled:cursor-default",
                              pendienteDecisionPrecio ? "text-amber-600 cursor-pointer" : "text-slate-600"
                            )}
                          />
                        </div>
                        <div className="px-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              precioUnitEnFoco?.id === rubro.id
                                ? precioUnitEnFoco.texto
                                : (rubro.precioUnit != null && rubro.precioUnit > 0 ? fmtMon(rubro.precioUnit) : "")
                            }
                            onChange={(e) => {
                              setPrecioUnitEnFoco({ id: rubro.id, texto: e.target.value });
                              actualizarRubro(cap.id, rubro.id, "precioUnit", e.target.value);
                            }}
                            onFocus={() => setPrecioUnitEnFoco({ id: rubro.id, texto: rubro.precioUnit != null ? String(rubro.precioUnit) : "" })}
                            onBlur={() => setPrecioUnitEnFoco(null)}
                            onMouseDown={(e) => {
                              // Sin decisión o con "mantener": tocar el precio abre (o reabre) el modal.
                              if (pendienteDecisionPrecio || decisionPrecio === "mantener") {
                                e.preventDefault();
                                abrirModalPrecioCongelado(cap.id, rubro);
                              }
                            }}
                            placeholder="0.00"
                            disabled={soloLectura}
                            // readOnly y no disabled: un campo deshabilitado no recibe el
                            // clic que reabre el modal.
                            readOnly={pendienteDecisionPrecio || decisionPrecio === "mantener"}
                            title={decisionPrecio === "mantener" ? "Precio entregado al cliente — bloqueado. Tocá el precio para actualizarlo al vigente." : undefined}
                            className={cn(
                              "w-full text-sm bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 text-right placeholder:text-slate-300 disabled:text-slate-400 disabled:cursor-default [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                              pendienteDecisionPrecio
                                ? "text-amber-600 cursor-pointer"
                                : decisionPrecio === "mantener"
                                ? "text-slate-400 cursor-pointer"
                                : "text-slate-600"
                            )}
                          />
                        </div>
                        <div className="px-2 text-right">
                          <span className={cn("text-sm font-semibold tabular-nums", totalRubro(rubro) > 0 ? "text-[#2563EB]" : "text-slate-300")}>
                            {totalRubro(rubro) > 0 ? fmtMoneda(totalRubro(rubro), moneda) : "—"}
                          </span>
                        </div>
                        <div className="px-2 text-right" title="% de incidencia sobre el Total General del proyecto">
                          <span className="text-xs font-medium tabular-nums text-slate-400 whitespace-nowrap">
                            {fmtPct(pctIncidencia(totalRubro(rubro), totalGeneral))}
                          </span>
                        </div>
                        <div className="flex items-center justify-center">
                          {!soloLectura && (
                            <button
                              onClick={() => eliminarRubro(cap.id, rubro.id, rubro.descripcion)}
                              disabled={eliminandoRubroId === rubro.id}
                              title="Eliminar rubro"
                              className="opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-[4px] text-slate-300 hover:text-red-500 transition-colors disabled:opacity-100 disabled:text-red-400 disabled:cursor-wait"
                              style={{ width: 20, height: 20 }}
                            >
                              {eliminandoRubroId === rubro.id
                                ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                : <Trash2 className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-center">
                          {!rubro.id.startsWith("temp-") && (
                            <>
                              {/* Se oculta el botón si el rubro ya está en esa biblioteca; si se acaba de guardar
                                  en esta sesión se sigue mostrando el ícono de estado (guardado). */}
                              {enMiBiblioteca &&
                                (estadoBiblioteca[`empresa:${rubro.id}`] || !enMiBiblioteca.has(normalizarTextoBiblioteca(rubro.descripcion))) &&
                                botonGuardarEnBiblioteca(rubro.id, "empresa")}
                              {esSuperadmin &&
                                enBibliotecaGlobal &&
                                (estadoBiblioteca[`global:${rubro.id}`] ||
                                  !cap.capituloCatalogoId ||
                                  !enBibliotecaGlobal.has(claveBibliotecaGlobal(cap.capituloCatalogoId, rubro.unidad, rubro.descripcion))) &&
                                botonGuardarEnBiblioteca(rubro.id, "global")}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Subtotal — mismo GRID_RUBRO; la etiqueta ocupa las columnas de icono+descripción+unidad+cantidad+precio */}
                <div className={cn("grid items-center border-t px-5", PALETA.subtotalFila)} style={{ height: 26, gridTemplateColumns: GRID_RUBRO }}>
                  <div
                    className={cn("pl-1 text-[11px] font-semibold uppercase tracking-wider", PALETA.subtotalTextoClase)}
                    style={{ gridColumn: "span 5", ...stickyIcono(PALETA.subtotalFondo) }}
                  >
                    Subtotal {cap.nombre}
                  </div>
                  <div className={cn("px-2 text-sm font-bold tabular-nums text-right", PALETA.subtotalTextoClase)}>
                    {fmtMoneda(totalCap, moneda)}
                  </div>
                  <div className={cn("px-2 text-xs font-bold tabular-nums text-right whitespace-nowrap", PALETA.subtotalTextoClase)}>
                    {fmtPct(pctIncidencia(totalCap, totalGeneral))}
                  </div>
                  <div />
                  <div />
                </div>
                </div>

                {/* Card view rubros — mobile (< md). Mismos handlers que la
                    tabla desktop; el precio pactado (precioCongelado) se
                    decide en el mismo modal, al tocar el precio. */}
                <div className="block md:hidden px-3 py-2 space-y-2">
                  {cap.rubros.map((rubro) => {
                    const decisionPrecio = decisionesPrecioRubro[rubro.id];
                    const pendienteDecisionPrecio = !soloLectura && rubro.precioCongelado != null && !decisionPrecio;
                    const precioBloqueado = pendienteDecisionPrecio || decisionPrecio === "mantener";
                    const campoCard =
                      "w-full min-w-0 rounded-[6px] border border-slate-200 bg-white px-2 py-1.5 text-sm text-slate-700 focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]/20 placeholder:text-slate-300 disabled:bg-slate-50 disabled:text-slate-400";
                    return (
                      <div key={rubro.id} className="bg-white border border-slate-200 rounded-xl p-3">
                        <div className="flex items-start gap-2 mb-2">
                          <input
                            type="text"
                            value={descripcionEnFoco === rubro.id ? rubro.descripcion : toTitleCase(rubro.descripcion)}
                            onChange={(e) => actualizarRubro(cap.id, rubro.id, "descripcion", e.target.value)}
                            onFocus={() => setDescripcionEnFoco(rubro.id)}
                            onBlur={() => { setDescripcionEnFoco(null); sugerirAPU(cap.id, rubro.id); }}
                            placeholder="Descripción del rubro"
                            disabled={soloLectura}
                            aria-label="Descripción del rubro"
                            className="flex-1 min-w-0 text-sm font-medium text-[#1A3A5C] bg-transparent focus:outline-none focus:bg-white focus:rounded focus:ring-1 focus:ring-[#2563EB]/20 placeholder:text-slate-300 disabled:cursor-default"
                          />
                          {apuGenerando.has(rubro.id) && (
                            <span className="flex-shrink-0 mt-2 w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" title="Generando APU…" />
                          )}
                          <button
                            type="button"
                            onClick={() => setDrawerRubroId(rubro.id)}
                            disabled={rubro.id.startsWith("temp-")}
                            className="flex-shrink-0 p-1.5 rounded-lg bg-blue-50 text-[#2563EB] hover:bg-blue-100 disabled:opacity-40"
                            title="Ver descompuesto (APU)"
                            aria-label="Ver descompuesto (APU)"
                          >
                            <LayoutList className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-[56px_minmax(0,1fr)_minmax(0,1.3fr)] gap-2 text-[11px] text-slate-400 mb-1">
                          <span>Unidad</span>
                          <span className="text-right">Cant.</span>
                          <span className="text-right">P. unit.</span>
                        </div>
                        <div className="grid grid-cols-[56px_minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
                          <input
                            type="text"
                            value={rubro.unidad}
                            onChange={(e) => actualizarRubro(cap.id, rubro.id, "unidad", e.target.value)}
                            onBlur={() => sugerirAPU(cap.id, rubro.id)}
                            placeholder="m²"
                            disabled={soloLectura}
                            aria-label="Unidad"
                            className={cn(campoCard, "text-center")}
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              cantidadEnFoco?.id === rubro.id
                                ? cantidadEnFoco.texto
                                : (rubro.cantidad != null ? fmtRendimiento(rubro.cantidad) : "")
                            }
                            onChange={(e) => {
                              setCantidadEnFoco({ id: rubro.id, texto: e.target.value });
                              actualizarRubro(cap.id, rubro.id, "cantidad", e.target.value);
                            }}
                            onFocus={() => setCantidadEnFoco({ id: rubro.id, texto: rubro.cantidad != null ? String(rubro.cantidad) : "" })}
                            onBlur={() => setCantidadEnFoco(null)}
                            onClick={() => { if (pendienteDecisionPrecio) abrirModalPrecioCongelado(cap.id, rubro); }}
                            placeholder="0"
                            disabled={soloLectura}
                            readOnly={pendienteDecisionPrecio}
                            aria-label="Cantidad"
                            className={cn(campoCard, "text-right tabular-nums", pendienteDecisionPrecio && "text-amber-600")}
                          />
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              precioUnitEnFoco?.id === rubro.id
                                ? precioUnitEnFoco.texto
                                : (rubro.precioUnit != null && rubro.precioUnit > 0 ? fmtMon(rubro.precioUnit) : "")
                            }
                            onChange={(e) => {
                              setPrecioUnitEnFoco({ id: rubro.id, texto: e.target.value });
                              actualizarRubro(cap.id, rubro.id, "precioUnit", e.target.value);
                            }}
                            onFocus={() => setPrecioUnitEnFoco({ id: rubro.id, texto: rubro.precioUnit != null ? String(rubro.precioUnit) : "" })}
                            onBlur={() => setPrecioUnitEnFoco(null)}
                            onClick={() => { if (precioBloqueado) abrirModalPrecioCongelado(cap.id, rubro); }}
                            placeholder="0.00"
                            disabled={soloLectura}
                            readOnly={precioBloqueado}
                            aria-label="Precio unitario"
                            className={cn(
                              campoCard,
                              "text-right tabular-nums",
                              pendienteDecisionPrecio ? "text-amber-600" : decisionPrecio === "mantener" && "text-slate-400"
                            )}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-100">
                          {!soloLectura ? (
                            <button
                              type="button"
                              onClick={() => eliminarRubro(cap.id, rubro.id, rubro.descripcion)}
                              disabled={eliminandoRubroId === rubro.id}
                              className="text-xs text-red-500 hover:text-red-700 flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait"
                            >
                              {eliminandoRubroId === rubro.id
                                ? <Loader2 className="w-3 h-3 animate-spin" />
                                : <Trash2 className="w-3 h-3" />}
                              {eliminandoRubroId === rubro.id ? "Eliminando…" : "Eliminar"}
                            </button>
                          ) : (
                            <span />
                          )}
                          <span className="text-right">
                            <span className="text-[11px] text-slate-400 mr-1.5">Total</span>
                            <span className={cn("text-sm font-bold tabular-nums", totalRubro(rubro) > 0 ? "text-[#1A3A5C]" : "text-slate-300")}>
                              {totalRubro(rubro) > 0 ? fmtMoneda(totalRubro(rubro), moneda) : "—"}
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <div className={cn("flex items-center justify-between rounded-xl px-3 py-2", PALETA.subtotalFila)}>
                    <span className={cn("text-[11px] font-semibold uppercase tracking-wider truncate", PALETA.subtotalTextoClase)}>Subtotal</span>
                    <span className={cn("text-sm font-bold tabular-nums", PALETA.subtotalTextoClase)}>{fmtMoneda(totalCap, moneda)}</span>
                  </div>
                  {!soloLectura && (
                    <button
                      type="button"
                      onClick={() => agregarRubro(cap.id)}
                      disabled={agregandoRubroEnCap === cap.id}
                      className="w-full py-3 text-sm font-medium text-[#2563EB] border border-dashed border-blue-300 rounded-xl hover:bg-blue-50 flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
                    >
                      {agregandoRubroEnCap === cap.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                      {agregandoRubroEnCap === cap.id ? "Agregando…" : "Agregar rubro"}
                    </button>
                  )}
                </div>

                {/* Botón agregar rubro (en mobile, "+ Agregar rubro" es el botón grande de arriba) */}
                {!soloLectura && (
                  <div className="flex items-center gap-4 pl-6" style={{ height: 26, borderTop: "1px solid #F1F5F9" }}>
                    {cap.capituloCatalogoId && (
                      <button
                        onClick={() => toggleSubrubrosPanel(cap)}
                        title="Ver los rubros del catálogo para este capítulo"
                        className="text-[11px] text-slate-400 hover:text-slate-600 transition-colors"
                      >
                        Rubros
                      </button>
                    )}
                    <button
                      onClick={() => toggleMisRubrosPanel(cap)}
                      title="Elegir un rubro de Mis rubros"
                      className="text-[11px] text-slate-400 hover:text-slate-600 transition-colors"
                    >
                      Mis rubros
                    </button>
                    <button
                      onClick={() => agregarRubro(cap.id)}
                      disabled={agregandoRubroEnCap === cap.id}
                      className="hidden md:flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] transition-colors disabled:opacity-60 disabled:cursor-wait"
                    >
                      {agregandoRubroEnCap === cap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      {agregandoRubroEnCap === cap.id ? "Agregando…" : "Agregar rubro"}
                    </button>
                  </div>
                )}

                {!soloLectura && panelSubrubrosCapId === cap.id && (
                  <PanelSubrubrosEstandar
                    subrubros={subrubrosPorCapitulo[cap.id] ?? []}
                    cargando={cargandoSubrubros}
                    moneda={moneda}
                    capituloIdImplantacion={catalogoCapitulosRef.current?.get("Implantación y Replanteo")?.id}
                    onSeleccionar={(s) => agregarRubroDesdeSubrubro(cap.id, s)}
                    onCerrar={() => setPanelSubrubrosCapId(null)}
                    pestana={pestanaPanel}
                    onCambiarPestana={(p) => cambiarPestanaPanel(cap, p)}
                    conCatalogo={!!cap.capituloCatalogoId}
                    panelMisRubros={
                      <PanelMisRubros agregandoId={agregandoMisRubroId} onAgregar={(s) => agregarRubroDesdeMisRubros(cap.id, s)} />
                    }
                  />
                )}
                </>
                )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // Mismo skeleton que el loading.tsx de la ruta: no hay salto entre la carga
  // de la página y la de los datos.
  if (cargando) return <SkeletonPresupuesto />;

  if (errorCarga || !proyecto) {
    return (
      <div className="min-h-full flex items-center justify-center" style={{ background: "#F0F4F8" }}>
        <div className="text-center space-y-3">
          <p className="text-sm text-red-500 font-medium">No se pudo cargar el proyecto</p>
          <p className="text-xs text-slate-400">{errorCarga ?? "Proyecto no encontrado"}</p>
          <a href="/proyectos" className="inline-block text-xs text-blue-600 hover:underline">
            ← Volver a Mis proyectos
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full flex flex-col" style={{ background: "#F0F4F8" }}>

      {/* ── Header del proyecto ─────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-4 md:px-6 py-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center flex-wrap gap-2 mb-1">
                <h1 className="text-lg md:text-xl font-bold text-[#1A3A5C] break-words">
                  <span className="font-medium text-slate-400">Proyecto: </span>
                  {nombreProyectoParaMostrar(proyectoActivo.nombre)}
                </h1>
                <span
                  className="text-[11px] md:text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
                  style={{ background: estado.bg, color: estado.color }}
                >
                  {estado.label}
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-400 break-words">
                {proyectoActivo.cliente}
                {!!proyectoActivo.area && ` · ${proyectoActivo.area} m²`}
                {proyectoActivo.direccion && ` · ${proyectoActivo.direccion}`}
              </p>
              {/* Indicador rápido: Precio Final / área. Solo formato de salida
                  (mismos totales que las tarjetas: precioFinalAgregado y
                  costoTotalAgregado, así que se actualiza solo al cambiar
                  los totales). Sin área, o con el presupuesto vacío, no se
                  muestra nada. */}
              {proyectoActivo.area > 0 && precioFinalAgregado > 0 && (
                <p className="text-xs md:text-sm text-slate-500 mt-0.5 tabular-nums">
                  <span className="text-slate-400">Precio por m²: </span>
                  <span className="font-semibold text-[#1A3A5C]">{fmtMonedaDecimal(precioFinalAgregado / proyectoActivo.area, moneda)}</span>
                  <NotaInfoIcono
                    texto={`Precio Final (con IVA) dividido el área del proyecto. Costo Total por m²: ${fmtMonedaDecimal(costoTotalAgregado / proyectoActivo.area, moneda)}`}
                  />
                </p>
              )}
              {soloLectura && proyectoActivo.fechaUltimaEntrega && (
                <p className="text-[11px] md:text-xs text-amber-600 mt-0.5">
                  Entregado el{" "}
                  {new Date(proyectoActivo.fechaUltimaEntrega).toLocaleDateString("es-UY", {
                    day: "2-digit", month: "2-digit", year: "numeric",
                  })}{" "}
                  — precios congelados
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={() => router.push(`/proyectos/${proyectoId}/editar`)}
                className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" /> <span className="hidden md:inline">Editar</span>
              </button>
              <button
                onClick={() =>
                  descargarExcelPresupuesto(
                    proyectoActivo,
                    capitulos,
                    titulos,
                    leyesSociales
                      ? {
                          montoImponibleMO: leyesSociales.montoImponibleMO,
                          coeficienteBpsPublica: leyesSociales.coeficienteBpsPublica ?? COEFICIENTE_BPS_OBRA_PUBLICA_DEFAULT,
                        }
                      : null
                  )
                }
                disabled={capitulos.every((c) => c.rubros.length === 0)}
                title={capitulos.every((c) => c.rubros.length === 0) ? "No hay rubros para exportar" : undefined}
                className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> <span className="hidden md:inline">Excel</span>
              </button>
              <div className="relative">
                <button
                  onClick={() => setMenuPDFAbierto((p) => !p)}
                  className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" /> <span className="hidden md:inline">PDF</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {menuPDFAbierto && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuPDFAbierto(false)} />
                    <div className="absolute right-0 top-full mt-1.5 z-50 w-64 bg-white rounded-[10px] border border-slate-200 shadow-lg overflow-hidden">
                      <button
                        type="button"
                        disabled={descargandoPDF !== null}
                        onClick={() => descargarPDF("cerrado")}
                        className="block w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors disabled:opacity-60 border-b border-slate-100"
                      >
                        <p className="text-sm font-semibold text-[#1E293B]">{descargandoPDF === "cerrado" ? "Generando…" : "PDF para cliente"}</p>
                        <p className="text-xs text-slate-400 mt-0.5">Capítulos agregados, sin desglose de rubros</p>
                      </button>
                      <button
                        type="button"
                        disabled={descargandoPDF !== null}
                        onClick={() => descargarPDF("abierto")}
                        className="block w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors disabled:opacity-60 border-b border-slate-100"
                      >
                        <p className="text-sm font-semibold text-[#1E293B]">{descargandoPDF === "abierto" ? "Generando…" : "PDF detallado"}</p>
                        <p className="text-xs text-slate-400 mt-0.5">Obra grande / obra pública — rubro por rubro</p>
                      </button>
                      <button
                        type="button"
                        disabled={descargandoPDF !== null}
                        onClick={() => descargarPDF("interno")}
                        className="block w-full text-left px-4 py-2.5 hover:bg-slate-50 transition-colors disabled:opacity-60"
                      >
                        <p className="text-sm font-semibold text-[#1E293B]">{descargandoPDF === "interno" ? "Generando…" : "PDF de trabajo"}</p>
                        <p className="text-xs text-slate-400 mt-0.5">Uso interno, sin Memoria Descriptiva</p>
                      </button>
                      {errorPDF && (
                        <p role="alert" className="px-4 py-2.5 text-xs text-red-600 bg-red-50 border-t border-red-100">
                          {errorPDF}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
              {/* Candado — refleja el estado real del proyecto, no la
                  acción del click (antes era al revés: acá vivía el ícono
                  de "qué va a pasar si tocás", ahora es "en qué estado
                  está"). EN_CURSO: outline + candado abierto ("tocá para
                  entregar"). FINALIZADO: azul sólido + candado cerrado
                  ("está bloqueado"). Mismo onClick/disabled de siempre —
                  esto es solo estilo/ícono, la lógica no cambió. */}
              {soloLectura ? (
                <button
                  onClick={habilitarEdicion}
                  disabled={habilitandoEdicion}
                  className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  <Lock className="w-3.5 h-3.5" /> <span className="hidden md:inline">{habilitandoEdicion ? "Habilitando…" : "Habilitar edición"}</span>
                </button>
              ) : puedeEntregarYEliminar && (
                <button
                  onClick={() => setMostrarConfirmEntregar(true)}
                  disabled={capitulos.every((c) => c.rubros.length === 0)}
                  title={capitulos.every((c) => c.rubros.length === 0) ? "No hay rubros para entregar" : undefined}
                  className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] border border-slate-300 text-sm font-medium text-slate-600 hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <LockOpen className="w-3.5 h-3.5" /> <span className="hidden md:inline">Entregar</span>
                </button>
              )}
              {puedeEntregarYEliminar && (
                <button
                  onClick={() => setMostrarConfirmEliminar(true)}
                  className="flex items-center gap-1.5 px-2.5 md:px-3 py-2 rounded-[8px] border border-red-200 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> <span className="hidden md:inline">Eliminar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Pestañas de fase ─────────────────────────────── */}
      <div className="bg-white border-b border-slate-200 px-4 md:px-6">
        <div className="max-w-6xl mx-auto flex items-center gap-1">
          {(
            [
              { id: "presupuesto", label: "Presupuesto" },
              { id: "gestion-obra", label: "Gestión de Obra" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setTabActiva(tab.id)}
              className={cn(
                "px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors",
                tabActiva === tab.id
                  ? "border-[#2563EB] text-[#2563EB]"
                  : "border-transparent text-slate-500 hover:text-slate-700"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Banner: generación de rubros en curso ────────────── */}
      {proyecto?.generandoRubros && (
        <div className="bg-blue-50 border-b border-blue-100 px-4 md:px-6 py-2.5">
          <div className="max-w-6xl mx-auto flex items-center gap-2 text-sm text-blue-700">
            <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
            <span className="font-medium">Generando rubros...</span>
            <span className="text-blue-500">Estamos preparando tu presupuesto, listo en unos segundos.</span>
          </div>
        </div>
      )}

      {/* ── Modal confirmación eliminar proyecto ─────────────── */}
      {mostrarConfirmEliminar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1A3A5C]">¿Eliminar este proyecto?</h2>
            <p className="text-sm text-slate-500">
              Esta acción no se puede deshacer. Se eliminarán todos los capítulos, rubros, APUs, certificaciones y metrajes asociados.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setMostrarConfirmEliminar(false)}
                disabled={eliminando}
                className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={eliminarProyecto}
                disabled={eliminando}
                className="flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" /> {eliminando ? "Eliminando…" : "Eliminar proyecto"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal confirmación "Entregar" — congela precioCongelado en
          todos los rubros y pasa a FINALIZADO/solo lectura. ── */}
      {mostrarConfirmEntregar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1A3A5C]">¿Entregar este presupuesto?</h2>
            <p className="text-sm text-slate-500">
              Se congela el precio actual de cada rubro como precio entregado al cliente y el presupuesto pasa a solo lectura.
              Vas a poder habilitar la edición después si necesitás agregar, sacar o modificar algo.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setMostrarConfirmEntregar(false)}
                disabled={entregando}
                className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={entregarProyecto}
                disabled={entregando}
                className="flex items-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" /> {entregando ? "Entregando…" : "Entregar presupuesto"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal "actualizar vigente vs. mantener pactado" — primer toque
          de cantidad/precioUnit en un rubro con precio ya pactado (ver
          pendienteDecisionPrecio en el render de las filas). ── */}
      {/* Modal de confirmación — conversión en prueba gratuita */}
      {modalConvertirPrueba && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-9 h-9 rounded-full bg-violet-100 flex items-center justify-center">
                <HardHat className="w-4 h-4 text-violet-600" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1A3A5C]">¿Convertir en proyecto completo?</h2>
                <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
                  Vas a usar tu único proyecto disponible en la prueba gratuita. Una vez convertido, no podés crear otro proyecto completo hasta suscribirte.
                </p>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button
                onClick={() => setModalConvertirPrueba(false)}
                className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={convertirEnProyectoCompleto}
                disabled={convirtiendoAnteproyecto}
                className="px-4 py-2 rounded-[8px] bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {convirtiendoAnteproyecto ? "Convirtiendo…" : "Convertir igual"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de cupo agotado — prueba gratuita sin proyectos disponibles */}
      {modalCupoAgotado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex-shrink-0 w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center">
                <HardHat className="w-4 h-4 text-amber-600" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#1A3A5C]">Cupo de proyectos agotado</h2>
                <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">
                  Ya usaste el proyecto disponible en tu prueba gratuita. Para crear proyectos completos sin límite, suscribite a CÓMPUTO+.
                </p>
              </div>
            </div>
            <div className="flex gap-2 justify-end pt-1">
              <button
                onClick={() => setModalCupoAgotado(false)}
                className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {modalPrecioCongelado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1A3A5C]">Este rubro ya fue entregado al cliente</h2>
            <p className="text-sm text-slate-500 break-words">{modalPrecioCongelado.descripcion}</p>

            {cargandoPrecioVigente ? (
              <div className="flex items-center gap-2 text-sm text-slate-400 py-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Calculando precio vigente…
              </div>
            ) : precioVigenteInfo ? (
              <div className="rounded-[10px] border border-slate-200 divide-y divide-slate-100">
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-sm text-slate-500">Precio entregado</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-700">{fmtMon(precioVigenteInfo.precioUnitAnterior)}</span>
                </div>
                <div className="flex items-center justify-between px-4 py-2.5">
                  <span className="text-sm text-slate-500">Precio vigente</span>
                  <span className="text-sm font-semibold tabular-nums text-slate-700">
                    {fmtMon(precioVigenteInfo.precioUnitVigente)}
                    {precioVigenteInfo.diffPct !== 0 && (
                      <span className={cn("ml-1.5 text-xs font-medium", precioVigenteInfo.diffPct > 0 ? "text-amber-600" : "text-emerald-600")}>
                        ({precioVigenteInfo.diffPct > 0 ? "+" : ""}{precioVigenteInfo.diffPct.toFixed(1)}%)
                      </span>
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-sm text-red-600">No se pudo calcular el precio vigente.</p>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
              <button
                onClick={mantenerPrecioPactado}
                disabled={aplicandoPrecioVigente}
                className="px-4 py-2 rounded-[8px] text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Mantener precio entregado
              </button>
              <button
                onClick={actualizarAlPrecioVigente}
                disabled={aplicandoPrecioVigente || cargandoPrecioVigente || !precioVigenteInfo}
                className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-[8px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {aplicandoPrecioVigente ? "Actualizando…" : "Actualizar al precio vigente"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Pestaña: Presupuesto — tabla de capítulos + anexos (contenido existente, sin cambios) ── */}
      {tabActiva === "presupuesto" && (
      <div className="max-w-6xl mx-auto w-full px-3 md:px-6 py-6 flex-1">

        {/* Anteproyecto — creado desde Cálculo Rápido, sin capítulos todavía.
            Banner de conversión explícita: mismo patrón que "Habilitar
            edición" (PATCH a EN_CURSO), pero con su propio texto porque acá
            el usuario nunca vino de un "Entregar" previo. */}
        {esAnteproyecto && (
          <div className="mb-6 rounded-[14px] border border-violet-200 bg-violet-50 px-4 md:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 justify-between">
            <div className="flex items-start gap-2.5">
              <HardHat className="w-4 h-4 text-violet-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-violet-800 leading-relaxed">
                <span className="font-semibold">Este es un anteproyecto</span> — una estimación rápida, todavía sin capítulos ni rubros cargados.
              </p>
            </div>
            <button
              onClick={handleConvertirClick}
              disabled={convirtiendoAnteproyecto}
              className="flex-shrink-0 px-3.5 py-2 rounded-[8px] bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {convirtiendoAnteproyecto ? "Convirtiendo…" : "Convertir en proyecto completo"}
            </button>
          </div>
        )}

        {/* Resumen legible de la estimación de "Guardar como anteproyecto"
            (Cálculo Rápido) — mientras sigue en ANTEPROYECTO es el
            contenido principal de la pantalla, va destacado justo debajo
            del banner. Una vez convertido pasa a la versión colapsable,
            más abajo junto a Notas (ver esAnteproyecto === false). */}
        {esAnteproyecto && proyectoActivo.resumenCalculoRapido && (
          <SeccionEstimacionCalculoRapido
            texto={proyectoActivo.resumenCalculoRapido}
            textoOriginal={proyectoActivo.textoOriginalCalculoRapido ?? undefined}
            destacada
          />
        )}

        {/* ── Documentación para metrar + Planilla de cómputo + Calculadora + Visor
            (ver UI_UX_REDESIGN.md sección 2quater — antes vivía en /proyectos/[id]/metrajes).
            Mientras es anteproyecto, la pestaña muestra solo el banner y la
            estimación: metrajes y todo el presupuesto (tabla, totales en $0,
            secciones) aparecen recién al convertir. ── */}
        {!esAnteproyecto && (
          <SeccionMetrajesPresupuesto
            proyectoId={proyectoActivo.id}
            documentacionLlamado={<SeccionDocumentacionLlamado proyectoId={proyectoActivo.id} />}
          />
        )}

        {avisoAsistencia && (
          <AvisoAcceso mensaje={avisoAsistencia.mensaje} contacto={avisoAsistencia.contacto} onCerrar={() => setAvisoAsistencia(null)} />
        )}

        {!esAnteproyecto && (<>
        <div className="bg-white rounded-[16px] border border-slate-300 shadow-sm overflow-hidden">

          {/* Barra de título + "Agregar título". Los capítulos se agregan
              con el "+ Agregar capítulo" del final de la lista de cada
              título (o de toda la lista en la vista plana), mismo estilo
              que "+ Agregar rubro" — ya no hay un botón global arriba. */}
          <div
            className="flex items-center justify-between gap-3 px-5 py-3"
            style={{ background: PALETA.encabezadoFondo, color: PALETA.encabezadoTexto }}
          >
            <span className="text-sm font-bold uppercase tracking-wide">Presupuesto</span>
            {!soloLectura && (
              <div className="flex items-center gap-4">
                {/* Tooltip oscuro — mismo patrón visual que TooltipBarra en
                    SeccionCronograma.tsx (bg-[#1A3A5C], CSS group-hover,
                    sin librería), adaptado con ancho fijo + wrap porque acá
                    el texto es una oración, no una etiqueta corta de una
                    línea. Anclado a la derecha del botón (no centrado):
                    el botón vive pegado al borde derecho de la tabla, así
                    que centrar el tooltip lo sacaría de pantalla —
                    extender hacia la izquierda es seguro. whitespace-nowrap
                    + flex-shrink-0: en el celular el texto no se parte y el
                    "+" queda pegado a "Agregar título". */}
                <div className="group relative flex-shrink-0">
                  <button
                    onClick={() => setMostrarModalTitulo(true)}
                    className={cn("flex items-center gap-1.5 whitespace-nowrap text-xs font-medium transition-colors", PALETA.encabezadoAccion)}
                  >
                    <Plus className="w-3.5 h-3.5 flex-shrink-0" /> Agregar título
                  </button>
                  <div className="pointer-events-none absolute right-0 top-full mt-2 hidden group-hover:block z-20 w-64">
                    <div className="rounded-[8px] bg-[#1A3A5C] text-white text-xs leading-relaxed px-3 py-2 shadow-lg">
                      Agrega un título de sección para organizar visualmente el presupuesto (ej. separar por etapas o bloques)
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Envoltorio con scroll horizontal — GRID_CAPITULO tiene 252px de
              columnas fijas (Total/%/2 acciones); en pantallas angostas eso
              no dejaba espacio real para el nombre (colapsaba a 0px, ver
              bug reportado por Luis en mobile). min-w-[560px] le garantiza
              a la primera columna (nombre) un piso real de ~300px — si no
              entra en la pantalla, se scrollea la fila entera en vez de
              aplastar el nombre a nada. Mismo criterio que ya usa la tabla
              de rubros expandida (overflow-x-auto + min-w-[800px]) más abajo. */}
          <div className="overflow-x-auto">
            {/* El piso de 560px solo en md+: en mobile cada fila de capítulo
                (y de título) tiene su propio header angosto, sin columnas fijas. */}
            <div className="md:min-w-[560px]">
              {/* Cabecera de la tabla — usa GRID_CAPITULO, la misma plantilla de columnas que la fila de Capítulo más abajo y que comparte Total/% Incid. con GRID_RUBRO.
                  Con modoMultiTitulo, esta celda queda vacía a propósito
                  (Total/% Incid. siguen aplicando bien a la fila de Título
                  que va justo abajo, pero "Capítulos" ahí arriba se leía
                  como si describiera esa fila de Título — ver relevamiento.
                  La etiqueta correcta vive repetida más abajo, justo
                  arriba de cada lista 1.1/1.2 real, ver capsDelTitulo.map). */}
              <div className="hidden md:grid border-b border-slate-200 px-5 py-2.5" style={{ gridTemplateColumns: GRID_CAPITULO }}>
                <div className="flex items-center gap-3">
                  <span className="w-6 flex-shrink-0" />
                  {!modoMultiTitulo && (
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Capítulos</span>
                  )}
                </div>
                <span className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-center">Total</span>
                <span className="px-2 text-xs font-semibold text-slate-400 uppercase tracking-wider text-center whitespace-nowrap">% Incid.</span>
                <span />
                <span />
              </div>

          {/* Con 2+ títulos con contenido: cada uno agrupa sus capítulos,
              numerados "N.M" (título N, capítulo M dentro de ese título).
              Con ≤1 (el caso simple de siempre, título implícito o único
              explícito) se salta directo a la vista plana más abajo. */}
          {modoMultiTitulo && titulos.map((titulo, tituloIdx) => {
            const capsDelTitulo = capitulos.filter((c) => c.tituloId === titulo.id);
            const tituloExpandido = titulosExpandidos.has(titulo.id);
            const totalTitulo = capsDelTitulo.reduce((acc, c) => acc + totalCapitulo(c), 0);

            return (
              <div
                key={titulo.id}
                className="border-b last:border-0"
                style={{ borderLeft: `4px solid ${titulo.color ?? "#2563EB"}`, borderBottomColor: PALETA.tituloBorde }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setTitulosExpandidos((prev) => {
                      const next = new Set(prev);
                      if (next.has(titulo.id)) next.delete(titulo.id);
                      else next.add(titulo.id);
                      return next;
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    setTitulosExpandidos((prev) => {
                      const next = new Set(prev);
                      if (next.has(titulo.id)) next.delete(titulo.id);
                      else next.add(titulo.id);
                      return next;
                    });
                  }}
                  className={cn("w-full hidden md:grid items-center px-5 py-3 transition-colors text-left group cursor-pointer", PALETA.tituloFila)}
                  style={{ gridTemplateColumns: GRID_CAPITULO, borderBottom: `1px solid ${PALETA.tituloBorde}` }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-xs font-bold tabular-nums w-6 text-right flex-shrink-0" style={{ color: titulo.color ?? "#2563EB" }}>
                      {tituloIdx + 1}
                    </span>
                    {/* min-w-[64px] en vez de min-w-0 — con min-w-0 el nombre
                        podía colapsar a 0px de ancho en pantallas angostas
                        si sus hermanos flex-shrink-0 (número, "N capítulos")
                        no entraban; con un piso mínimo, ahora siempre queda
                        algo visible (truncado con "..." si hace falta) y es
                        la fila entera (ver overflow-x-auto arriba) la que
                        se scrollea, no el nombre el que desaparece. */}
                    <span className="flex-1 min-w-[64px] text-sm font-bold text-[#1A3A5C] truncate uppercase tracking-wide">
                      {titulo.nombre}
                    </span>
                    <span className={cn("text-[11px] flex-shrink-0", PALETA.tituloTextoSecundario)}>
                      {capsDelTitulo.length} capítulo{capsDelTitulo.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="px-2 text-right">
                    <span className="text-sm font-bold tabular-nums text-[#1A3A5C]">
                      {totalTitulo > 0 ? fmtMoneda(totalTitulo, moneda) : "—"}
                    </span>
                  </div>
                  <div className="px-2 text-right" title="% de incidencia sobre el Total General del proyecto">
                    <span className={cn("text-xs font-medium tabular-nums whitespace-nowrap", PALETA.tituloTextoSecundario)}>
                      {fmtPct(pctIncidencia(totalTitulo, totalGeneral))}
                    </span>
                  </div>
                  <div className="flex items-center justify-center">
                    {!soloLectura && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          eliminarTitulo(titulo);
                        }}
                        title="Eliminar título"
                        className="opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-[4px] text-slate-400 hover:text-red-500 transition-colors"
                        style={{ width: 20, height: 20 }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-center text-slate-400 group-hover:text-slate-600 transition-colors">
                    {tituloExpandido ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </div>
                </div>

                {/* Header de título — mobile (< md) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setTitulosExpandidos((prev) => {
                      const next = new Set(prev);
                      if (next.has(titulo.id)) next.delete(titulo.id);
                      else next.add(titulo.id);
                      return next;
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    setTitulosExpandidos((prev) => {
                      const next = new Set(prev);
                      if (next.has(titulo.id)) next.delete(titulo.id);
                      else next.add(titulo.id);
                      return next;
                    });
                  }}
                  className={cn("flex md:hidden items-center gap-3 px-4 py-3 cursor-pointer", PALETA.tituloFila)}
                  style={{ borderBottom: `1px solid ${PALETA.tituloBorde}` }}
                >
                  <span className="text-xs font-bold tabular-nums w-6 text-right flex-shrink-0" style={{ color: titulo.color ?? "#2563EB" }}>
                    {tituloIdx + 1}
                  </span>
                  <span className="flex-1 min-w-0 text-sm font-bold text-[#1A3A5C] truncate uppercase tracking-wide">{titulo.nombre}</span>
                  <span className="text-sm font-bold tabular-nums text-[#1A3A5C] flex-shrink-0">
                    {totalTitulo > 0 ? fmtMoneda(totalTitulo, moneda) : "—"}
                  </span>
                  <ChevronDown className={cn("w-4 h-4 text-slate-400 flex-shrink-0 transition-transform", tituloExpandido && "rotate-180")} />
                </div>

                <AnimatePresence initial={false}>
                  {tituloExpandido && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      {capsDelTitulo.length === 0 ? (
                        <p className="px-5 py-3 text-xs text-slate-400">
                          Sin capítulos todavía — agregá los primeros abajo, o moveé uno existente desde el selector de título de cualquier capítulo.
                        </p>
                      ) : (
                        <>
                          {/* Reemplaza al "Capítulos" que se vació arriba
                              (ver header global) — acá SÍ queda pegada a
                              capítulos reales (1.1, 1.2...), nunca a la
                              fila de Título. */}
                          <p className="px-5 pt-2 text-[10px] text-slate-400 uppercase tracking-wider">Capítulos</p>
                          {capsDelTitulo.map((cap, i) => renderFilaCapitulo(cap, `${tituloIdx + 1}.${i + 1}`))}
                        </>
                      )}
                      {!soloLectura && (
                        <div
                          className="flex items-center pl-6"
                          style={{ minHeight: 30, borderTop: capsDelTitulo.length > 0 ? "1px solid #F1F5F9" : undefined }}
                        >
                          <BotonAgregarCapitulo onClick={() => setTituloParaAgregarCapitulos(titulo)} />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}

              {/* ≤1 título con contenido — vista plana: sin header de
                  título, numeración 01/02 corrida sobre todos los
                  capítulos del proyecto. El título único (implícito o
                  explícito) no deja ningún rastro visual acá — se ve y
                  funciona exactamente como un proyecto simple de toda la
                  vida. */}
              {!modoMultiTitulo && (
                capitulos.length === 0 ? (
                  <p className="px-5 py-3 text-xs text-slate-400">
                    Sin capítulos todavía — agregá el primero con &quot;+ Agregar capítulo&quot;.
                  </p>
                ) : (
                  capitulos.map((cap, i) => renderFilaCapitulo(cap, String(i + 1).padStart(2, "0")))
                )
              )}
              {/* "+ Agregar capítulo" al final de la lista (o en el espacio
                  vacío si no hay capítulos), igual que "+ Agregar rubro" al
                  final de cada capítulo. Vista plana = un solo título, sin
                  nombre en la ventana. */}
              {!modoMultiTitulo && !soloLectura && (
                <div
                  className="flex items-center pl-6"
                  style={{ minHeight: 30, borderTop: capitulos.length > 0 ? "1px solid #F1F5F9" : undefined }}
                >
                  <BotonAgregarCapitulo onClick={() => setMostrarSelectorCapitulosGlobal(true)} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Costo Directo → Gastos Generales y Beneficio (colapsable,
            monto combinado) → Costo Total → IVA → Precio Final —
            reemplaza a la vieja tarjeta fija Total/IVA/Total+IVA (ya no
            existe: Gastos Generales pasó a ser un monto agregado acá, no
            ignorado como antes). ── */}
        <TarjetaCostoDirecto
          moneda={moneda}
          costoDirecto={costoDirectoConComplementos}
          costoDirectoBase={costoDirectoAgregado.total}
          metodoCostoDirecto={costoDirectoAgregado.metodo}
          rubrosSinApu={costoDirectoAgregado.rubrosSinApu}
          rubrosSinApuDetalle={rubrosSinApuDetalle}
          complementos={leyesSociales && !esObraPublica ? {
            montoImponibleMO:         leyesSociales.montoImponibleMO,
            horasLluviaPct:           leyesSociales.horasLluviaPct,
            desgasteRopaPct:          leyesSociales.desgasteRopaPct,
            desgasteHerramientasPct:  leyesSociales.desgasteHerramientasPct,
            complementoTransportePct: leyesSociales.complementoTransportePct,
            onChangeHorasLluvia:      (v) => setLeyesSociales({ ...leyesSociales, horasLluviaPct: v }),
            onChangeDesgasteRopa:     (v) => setLeyesSociales({ ...leyesSociales, desgasteRopaPct: v }),
            onChangeDesgasteHerramientas: (v) => setLeyesSociales({ ...leyesSociales, desgasteHerramientasPct: v }),
            onChangeTransporte:       (v) => setLeyesSociales({ ...leyesSociales, complementoTransportePct: v }),
            onGuardar:                guardarLeyesSociales,
            guardando:                guardandoLeyes,
          } : undefined}
        />

        <SeccionGastosGeneralesUtilidades
          proyectoId={proyectoId}
          moneda={moneda}
          modo={proyecto?.modoGastosGenerales ?? "PORCENTAJE"}
          gastosGeneralesPctDefault={proyecto?.gastosGeneralesPctDefault ?? null}
          utilidadPctDefault={proyecto?.utilidadPctDefault ?? null}
          imprevistosPct={proyecto?.imprevistosPct ?? null}
          montoImprevistos={montoImprevistos}
          onChangeImprevistosPct={actualizarImprevistosPct}
          categorias={proyecto?.gastosGeneralesDetallado ?? null}
          costosIndirectosAgregados={costosIndirectosAgregados}
          utilidadAgregada={utilidadAgregada}
          gastosGeneralesItems={proyecto?.gastosGeneralesItems ?? []}
          onChangeModo={actualizarModoGastosGenerales}
          onChangeGastosGeneralesPctDefault={actualizarGastosGeneralesPctDefault}
          onChangeUtilidadPctDefault={actualizarUtilidadPctDefault}
          onChangeCategorias={actualizarGastosGeneralesDetallado}
          onChangeGastosGeneralesItems={actualizarGastosGeneralesItems}
        />

        <TarjetaCostoTotalPrecioFinal
          moneda={moneda}
          costoDirecto={costoDirectoConComplementos}
          montoGastosGeneralesYBeneficio={montoGastosGeneralesYBeneficio}
          montoIVA={montoIVAAgregado}
          facturaConIva={facturaConIva}
          precioFinal={precioFinalAgregado}
          equivalenteUR={equivalenteUR}
        />
        {proyecto && (
          <ControlDescuentoIva
            proyectoId={proyectoId}
            descuentaIvaCompras={proyecto.descuentaIvaCompras ?? false}
            moneda={moneda}
            soloLectura={soloLectura}
          />
        )}

        {mostrarModalTitulo && (
          <ModalAgregarTitulo
            onClose={() => setMostrarModalTitulo(false)}
            onGuardar={agregarTitulo}
          />
        )}

        {mostrarSelectorCapitulosGlobal && (
          <ModalSelectorCapitulosTitulo
            titulo={null}
            nombresExcluidos={capitulos.map((c) => c.nombre)}
            onClose={() => setMostrarSelectorCapitulosGlobal(false)}
            onAgregar={(seleccionados) => agregarCapitulosATitulo(titulos[0]?.id, seleccionados)}
          />
        )}

        {tituloParaAgregarCapitulos && (
          <ModalSelectorCapitulosTitulo
            titulo={tituloParaAgregarCapitulos}
            nombresExcluidos={capitulos
              .filter((c) => c.tituloId === tituloParaAgregarCapitulos.id)
              .map((c) => c.nombre)}
            onClose={() => setTituloParaAgregarCapitulos(null)}
            onAgregar={(seleccionados) => agregarCapitulosATitulo(tituloParaAgregarCapitulos.id, seleccionados)}
          />
        )}

        {/* ── Leyes Sociales / BPS — obra pública: módulo alternativo ── */}
        {leyesSociales && esObraPublica && (
          <SeccionLeyesSocialesPublica
            moneda={moneda}
            montoImponible={leyesSociales.montoImponibleMO}
            onMontoImponibleChange={(v) => setLeyesSociales((prev) => prev ? { ...prev, montoImponibleMO: v } : prev)}
            coeficiente={leyesSociales.coeficienteBpsPublica}
            onCoeficienteChange={(v) => setLeyesSociales((prev) => prev ? { ...prev, coeficienteBpsPublica: v } : prev)}
            onGuardar={guardarLeyesSociales}
            guardando={guardandoLeyes}
            jornalMedioOficial={jornalMedioOficial}
          />
        )}
        {leyesSociales && !esObraPublica && (
          <SeccionLeyesSociales
            proyectoId={proyectoActivo.id}
            moneda={moneda}
            data={leyesSociales}
            onChange={setLeyesSociales}
            onRecalcular={recalcularMontoImponible}
            onGuardar={guardarLeyesSociales}
            recalculando={recalculandoMO}
            guardando={guardandoLeyes}
            metodoMontoImponible={metodoMontoImponible}
            jornalMedioOficial={jornalMedioOficial}
            desgloseMOPorCapitulo={desgloseMOPorCapitulo}
          />
        )}

        {/* ── Materiales y Mano de Obra (solo lectura) ─────────── */}
        <SeccionMaterialesManoObra
          moneda={moneda}
          totalMateriales={totalMateriales}
          totalManoObra={totalManoObra}
          jornalesPorCategoria={jornalesPorCategoria}
        />

        {/* ── Días de Obra ───────────────────────────────────── */}
        <SeccionDiasDeObra
          diasObra={diasObra.total}
          rubrosConDatos={diasObra.rubrosConDatos}
          rubrosSinDatos={diasObra.rubrosSinDatos}
          rubrosSinDatosNombres={diasObra.rubrosSinDatosNombres}
        />

        {/* Una vez convertido a proyecto completo, la estimación original
            de Cálculo Rápido pasa a esta versión colapsable — sigue
            accesible, sin competir con la tabla de capítulos/rubros. */}
        {!esAnteproyecto && proyectoActivo.resumenCalculoRapido && (
          <SeccionEstimacionCalculoRapido
            texto={proyectoActivo.resumenCalculoRapido}
            textoOriginal={proyectoActivo.textoOriginalCalculoRapido ?? undefined}
          />
        )}

        {/* ── Notas ──────────────────────────────────────────── */}
        <SeccionNotas
          proyectoId={proyectoActivo.id}
          notasInicial={proyectoActivo.notasPresupuesto ?? null}
        />

        {/* ── Resumen del Presupuesto — desglose por capítulo + espejo de
            solo lectura de la cascada de arriba y de Leyes Sociales/BPS,
            mismos valores por props (ver SeccionResumenPresupuesto.tsx). ── */}
        <SeccionResumenPresupuesto
          moneda={moneda}
          capitulos={capitulosConSubtotal}
          costoDirecto={costoDirectoConComplementos}
          montoGastosGeneralesYBeneficio={montoGastosGeneralesYBeneficio}
          costoTotal={costoTotalAgregado}
          montoIVA={montoIVAAgregado}
          facturaConIva={facturaConIva}
          precioFinal={precioFinalAgregado}
          montoLeyesSociales={montoLeyesSociales}
          diasObra={diasObra.total}
        />

        {/* ── Comparativo de ofertas ────────────────────────── */}
        <SeccionComparativoOfertas proyectoId={proyectoActivo.id} moneda={moneda} />

        {/* ── Detección de rubros faltantes ─────────────────── */}
        <SeccionPartidasFaltantes
          proyectoId={proyectoActivo.id}
          moneda={moneda}
          capitulos={capitulos.map((c) => ({ id: c.id, nombre: c.nombre }))}
          onAgregado={() => window.location.reload()}
        />

        {/* ── Memoria del presupuesto ──────────────────────── */}
        <SeccionMemoriaDescriptiva
          proyectoId={proyectoActivo.id}
          proyectoNombre={nombreProyectoParaMostrar(proyectoActivo.nombre)}
          memoriaInicial={proyectoActivo.memoriaDescriptiva ?? null}
        />

        {/* ── Actualización de precios por índice ICCV ────────── */}
        <SeccionActualizacionPrecios
          proyectoId={proyectoActivo.id}
          moneda={moneda}
          totalActual={totalGeneral}
          fechaBaseDefault={
            proyectoActivo.fechaBaseIndice
              ? proyectoActivo.fechaBaseIndice.slice(0, 7)
              : proyectoActivo.createdAt
              ? proyectoActivo.createdAt.slice(0, 7)
              : null
          }
          ultimaActualizacionIndice={proyectoActivo.ultimaActualizacionIndice ?? null}
        />
        </>)}

      </div>
      )}

      {/* ── Pestaña: Gestión de Obra — organizada en 5 bloques que siguen
          el ciclo de vida real de la obra (ver BloqueGestionObra arriba):
          1. Fase Preliminar y Contractual, 2. Planificación y Técnica,
          3. Ejecución y Control en Terreno, 4. Control Económico y
          Administrativo, 5. Cierre y Post-Obra. Todos los módulos están
          implementados. ── */}
      {tabActiva === "gestion-obra" && (
        <div className="max-w-6xl mx-auto w-full px-3 md:px-6 pt-6 pb-24 md:pb-6 flex-1">
          {/* Resumen de la obra: proyecto, presupuesto, partes, fechas y
              forma de realización. La cuantía se calcula siempre (nunca
              editable ni persistida — ver computarCuantiaObra). */}
          <ResumenObra
            proyectoId={proyectoActivo.id}
            nombre={nombreProyectoParaMostrar(proyectoActivo.nombre)}
            tipo={proyectoActivo.tipo}
            estado={proyectoActivo.estado}
            fechaInicio={fmtFecha(proyectoActivo.fechaInicio) ?? null}
            fechaInicioISO={proyectoActivo.fechaInicio ? proyectoActivo.fechaInicio.slice(0, 10) : null}
            plazoObraMeses={"plazoObra" in proyectoActivo ? proyectoActivo.plazoObra ?? null : null}
            presupuesto={precioFinalAgregado}
            sumaRubros={totalGeneral}
            moneda={moneda}
            formaRealizacion={
              proyectoActivo.modalidadEjecucion
                ? MODALIDAD_EJECUCION_LABEL[proyectoActivo.modalidadEjecucion] ?? proyectoActivo.modalidadEjecucion
                : null
            }
            cuantia={
              cuantiaObra ? (
                <>
                  {cuantiaObra.clasificacion}
                  <span className="font-normal text-slate-500"> ({Math.round(cuantiaObra.jornales)} jornales)</span>
                </>
              ) : (
                <span className="font-normal text-slate-400">A definir</span>
              )
            }
            tipoContratacion={proyectoActivo.tipoContratacion === "PUBLICA" ? "Pública" : "Privada"}
          />

          {/* Resumen del Presupuesto — la misma tarjeta de la pestaña
              Presupuesto, solo lectura, con los mismos valores. */}
          <SeccionResumenPresupuesto
            variante="gestion"
            moneda={moneda}
            capitulos={capitulosConSubtotal}
            costoDirecto={costoDirectoConComplementos}
            montoGastosGeneralesYBeneficio={montoGastosGeneralesYBeneficio}
            costoTotal={costoTotalAgregado}
            montoIVA={montoIVAAgregado}
            facturaConIva={facturaConIva}
            precioFinal={precioFinalAgregado}
            montoLeyesSociales={montoLeyesSociales}
            diasObra={diasObra.total}
          />

          <SeccionDocumentosObra proyectoId={proyectoActivo.id} />

          <BloqueGestionObra
            numero={1}
            titulo="Fase Preliminar y Contractual"
            subtitulo="Contrato de obra e inscripción ante los organismos correspondientes, antes de arrancar la obra."
          >
            <SeccionContratoObra proyectoId={proyectoActivo.id} />
            <SeccionTramitesLegales proyectoId={proyectoActivo.id} />
          </BloqueGestionObra>

          <BloqueGestionObra
            numero={2}
            titulo="Planificación y Técnica"
            subtitulo="Cómputo de materiales y cronograma de obra — la base técnica para ejecutar."
          >
            <SeccionComputoGlobalMateriales
              proyectoId={proyectoActivo.id}
              proyectoNombre={nombreProyectoParaMostrar(proyectoActivo.nombre)}
              filas={filasMateriales}
              total={totalMateriales}
              porCapitulo={materialesPorCapitulo}
            />

            {/* Mano de Obra — la parte MO de "Materiales y Mano de Obra"
                del presupuesto, solo lectura. */}
            <SeccionMaterialesManoObra
              variante="mano-obra"
              moneda={moneda}
              totalMateriales={totalMateriales}
              totalManoObra={totalManoObra}
              jornalesPorCategoria={jornalesPorCategoria}
            />

            <SeccionCronograma
              proyectoId={proyectoActivo.id}
              fechaInicioObra={proyectoActivo.fechaInicio ?? null}
              capitulos={capitulos.map((c) => ({
                id: c.id,
                nombre: c.nombre,
                codigo: c.codigo,
                color: c.color,
                fechaInicio: c.fechaInicio,
                fechaFin: c.fechaFin,
                rubros: c.rubros.map((r) => ({
                  id: r.id,
                  codigo: r.codigo,
                  descripcion: r.descripcion,
                  cantidad: r.cantidad,
                  precioUnit: r.precioUnit,
                  fechaInicio: r.fechaInicio,
                  fechaFin: r.fechaFin,
                })),
              }))}
            />
          </BloqueGestionObra>

          <BloqueGestionObra
            numero={3}
            titulo="Ejecución y Control en Terreno"
            subtitulo="Registro diario, personal, subcontratos y compras mientras la obra está en marcha."
          >
            <SeccionBitacora proyectoId={proyectoActivo.id} />
            <SeccionPersonalObra proyectoId={proyectoActivo.id} />
            <SeccionSubcontratistas proyectoId={proyectoActivo.id} />
            <SeccionOrdenesCompra proyectoId={proyectoActivo.id} materialesGlobales={filasMateriales} />
          </BloqueGestionObra>

          <BloqueGestionObra
            numero={4}
            titulo="Control Económico y Administrativo"
            subtitulo="Avance certificado, costos reales y caja — el seguimiento económico de la obra en marcha."
          >
            <SeccionCertificaciones
              proyectoId={proyectoActivo.id}
              moneda={moneda}
              totalGeneral={totalGeneral}
              capitulos={capitulos.map((c) => ({ id: c.id, nombre: c.nombre }))}
            />
            <SeccionPlanillaJornales proyectoId={proyectoActivo.id} />
            <SeccionControlCostos
              proyectoId={proyectoActivo.id}
              moneda={moneda}
              capitulos={capitulos.map((c) => ({
                id: c.id,
                nombre: c.nombre,
                codigo: c.codigo,
                rubros: c.rubros.map((r) => ({
                  id: r.id,
                  cantidad: r.cantidad,
                  precioUnit: r.precioUnit,
                  costoUnit: apuData[r.id] ? costoDirectoUnitario(apuData[r.id]) : null,
                })),
              }))}
            />
            <SeccionFlujoCaja proyectoId={proyectoActivo.id} />
          </BloqueGestionObra>

          <BloqueGestionObra
            numero={5}
            titulo="Cierre y Post-Obra"
            subtitulo="Recepción, liquidación final y documentación de cierre, una vez terminada la obra."
          >
            <SeccionCierreObra proyectoId={proyectoActivo.id} />
            <SeccionLiquidacionFinal proyectoId={proyectoActivo.id} />
            <SeccionGarantias
              fielCumplimiento={proyectoActivo.garantiaFielCumplimiento ?? ""}
              viciosOcultos={proyectoActivo.garantiaViciosOcultos ?? ""}
              responsabilidad={proyectoActivo.garantiaResponsabilidad ?? ""}
              onChangeFielCumplimiento={actualizarGarantiaFielCumplimiento}
              onChangeViciosOcultos={actualizarGarantiaViciosOcultos}
              onChangeResponsabilidad={actualizarGarantiaResponsabilidad}
              vencimientos={{
                garantiaFielCumplimientoVence: "garantiaFielCumplimientoVence" in proyectoActivo ? proyectoActivo.garantiaFielCumplimientoVence ?? null : null,
                garantiaViciosOcultosVence: "garantiaViciosOcultosVence" in proyectoActivo ? proyectoActivo.garantiaViciosOcultosVence ?? null : null,
                garantiaResponsabilidadVence: "garantiaResponsabilidadVence" in proyectoActivo ? proyectoActivo.garantiaResponsabilidadVence ?? null : null,
              }}
              onChangeVencimiento={actualizarVencimientoGarantia}
              tipoContratacion={proyectoActivo.tipoContratacion ?? "PRIVADA"}
              totalGeneral={totalGeneral}
              moneda={moneda}
            />
            <SeccionDocumentosPostObra proyectoId={proyectoActivo.id} />
          </BloqueGestionObra>
        </div>
      )}

      {/* ── Drawer APU ──────────────────────────────────── */}
      <AnimatePresence>
        {drawerRubroId && drawerRubro && drawerAPU && drawerCapId && (
          <DrawerAPU
            rubro={drawerRubro}
            apu={drawerAPU}
            moneda={moneda}
            onClose={() => setDrawerRubroId(null)}
            onApuChange={(apu) => setApuData((prev) => ({ ...prev, [drawerRubroId]: apu }))}
            onAplicar={(precio, apuActual) => aplicarPrecioAPU(drawerRubroId, precio, apuActual)}
            onToggleTrabajoEnAltura={(actual) => toggleTrabajoEnAltura(drawerCapId, drawerRubroId, actual)}
            onToggleUtilidadFija={(actual) => toggleUtilidadFija(drawerRubroId, actual)}
            preciosVigentesPorMaterial={preciosVigentesPorMaterial}
            onSincronizarMaterial={(materialId) => sincronizarPrecioAPU(drawerRubroId, drawerAPU, materialId)}
            proyectoId={proyectoId}
            soloLectura={soloLectura}
            onHabilitarEdicion={habilitarEdicion}
            habilitandoEdicion={habilitandoEdicion}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
