import { NextRequest, NextResponse } from "next/server";
import type Anthropic from "@anthropic-ai/sdk";
import { crearMensaje } from "@/lib/anthropic-client";
import { db } from "@/lib/db";
import { clasificarCapitulosBiblioteca, buscarSubrubrosPorCapitulos, buscarSubrubrosEmpresa, conCostoDirectoVigente, formatearSubrubrosParaPrompt, resolverProporcionDesglose } from "@/lib/bibliotecaApus";
import { registrarLogConsumoIA } from "@/lib/logConsumoIA";
import { materialesParaPrompt } from "@/lib/materialesParaPrompt";
import { esSuperadmin, requerirSesion } from "@/lib/sesion";
import { ivaDeProyectoNuevo } from "@/lib/regimenIva";
import { precioMaterialSinIva } from "@/lib/apu-calc";
import { tipoCambioVigente } from "@/lib/tipoCambio";
import { nombreTipoObra } from "@/lib/tiposObra";
import { consumirFuncionAsistida, devolverConsumo, respuestaFuncionNoDisponible } from "@/lib/acceso";
import { listaMTOPVigente } from "@/lib/listaMTOPVigente";
import { detalleListaMTOP } from "@/lib/listaMTOP";



// Causas del fallo que se le pueden explicar a la persona (sin detalles internos).
class ErrorCalculo extends Error {
  constructor(public causa: "INCOMPLETA", detalle: string) {
    super(detalle);
  }
}

function explicarFallo(err: unknown): string {
  if (err instanceof ErrorCalculo) {
    return "La estimación salió incompleta (el trabajo descripto es muy extenso). Probá de nuevo o dividilo en dos cálculos.";
  }
  const estado = (err as { status?: unknown })?.status;
  const texto = err instanceof Error ? err.message : String(err);
  if (/image|imagen|media_type/i.test(texto) && estado === 400) {
    return "Una de las fotos no se pudo procesar. Probá sin fotos o con otra foto.";
  }
  if (estado === 429 || estado === 529 || (typeof estado === "number" && estado >= 500) || /overloaded|timeout|timed out|ECONN|fetch failed/i.test(texto)) {
    return "El servicio de cálculo está con mucha demanda en este momento. Probá de nuevo en un minuto.";
  }
  return "No se pudo completar el cálculo. Probá de nuevo; si sigue igual, escribinos por WhatsApp.";
}

export async function POST(request: NextRequest) {
  const sesion = await requerirSesion();
  if (sesion instanceof NextResponse) return sesion;
  const empresaIdLog = sesion.empresaId;
  // Cupo de la prueba gratis: se registra antes de llamar al servicio y se
  // devuelve si algo falla (un error no gasta cupo).
  let consumoId: string | null = null;

  try {
    const { descripcion, tipo, zona, calidad, moneda, fotos } = await request.json();

    if (!descripcion?.trim()) {
      return NextResponse.json({ error: "sin_descripcion" }, { status: 400 });
    }

    const consumo = await consumirFuncionAsistida(sesion, "calculo_rapido");
    if (consumo instanceof NextResponse) return consumo;
    consumoId = consumo.consumoId;

    const tipoLabel = nombreTipoObra(String(tipo).toUpperCase());
    // Dólar BCU del último cierre guardado (o el de referencia), el mismo que muestra la pantalla.
    const tc = (await tipoCambioVigente()).valor;
    const monedaLabel = moneda === "UYU" ? "pesos uruguayos" : `dólares americanos (usar TC ${tc})`;

    const [categorias, preciosMTOP, capitulosBiblioteca] = await Promise.all([
      db.categoriaLaboral.findMany({ orderBy: { nombre: "asc" } }),
      // Materiales base + los relevantes para la descripción de la obra
      // (antes: los primeros 50 alfabéticos, recortados a 30) — ver
      // lib/materialesParaPrompt.ts.
      materialesParaPrompt(descripcion),
      clasificarCapitulosBiblioteca(descripcion, empresaIdLog),
    ]);

    // Subrubros reales de la biblioteca de rubros para los capítulos que matchean
    // la descripción — acotado (nunca la biblioteca completa), con su APU
    // real (materiales + mano de obra + equipos), no solo el precio final.
    // Vacío si la descripción no matchea ningún capítulo con biblioteca —
    // ese es el fallback esperado (obra atípica), no un error.
    // Biblioteca personal de la empresa (SubrubroEmpresa): sus rubros que tocan la descripción van
    // mezclados con los globales en una sola lista, primero los propios (ya vienen por relevancia
    // del texto). El SUPERADMIN no tiene biblioteca personal: solo ve el catálogo global.
    const [subrubrosGlobalesBase, subrubrosPropios] = await Promise.all([
      buscarSubrubrosPorCapitulos(capitulosBiblioteca.map((c) => c.id)),
      (await esSuperadmin(sesion)) ? Promise.resolve([]) : buscarSubrubrosEmpresa(sesion.empresaId, descripcion),
    ]);
    // Catálogo general: con su COSTO DIRECTO VIGENTE (sin Utilidad) en vez del "Precio base"
    // guardado, y sin los que tienen algún material sin precio (ver conCostoDirectoVigente).
    // Los de "Mi biblioteca" siguen con su precio propio.
    const { subrubros: subrubrosGlobales, desgloses: desglosesGlobales } = await conCostoDirectoVigente(subrubrosGlobalesBase);
    const subrubrosBiblioteca = [...subrubrosPropios, ...subrubrosGlobales];
    const tablaBiblioteca = formatearSubrubrosParaPrompt(subrubrosBiblioteca);

    const tablaJornales = categorias
      .map((c) => `${c.nombre}: $${c.jornal} UYU/jornada (8hs)`)
      .join("\n");

    const tablaMateriales = preciosMTOP
      .map((p) => `${p.descripcion}: ${p.precioUnitario} UYU/${p.unidad}`)
      .join("\n");

    // Número y mes de la lista oficial vigente, de la base (antes estaba escrito "N°599, Nov 2025").
    const listaMTOP = await listaMTOPVigente();

    const prompt = `Sos un presupuestador experto en construcción uruguaya con 20 años de experiencia.

JORNALES SUNCA VIGENTES (Uruguay 2025):
${tablaJornales}

PRECIOS DE REFERENCIA MTOP (${listaMTOP ? `Lista ${detalleListaMTOP(listaMTOP)}, ` : ""}en UYU):
${tablaMateriales}
${
  tablaBiblioteca
    ? `\nSUBRUBROS REALES DE BIBLIOTECA (biblioteca de rubros de CÓMPUTO+ — precios y composiciones reales, no estimados). Para cada capítulo que generes, si alguno de estos aplica al trabajo descripto, USALO como base (podés ajustar cantidades/escala a lo que describe la tarea, pero no inventes una composición nueva si ya hay una real que cubre el trabajo). Cuando dos o más subrubros de esta lista cubren la misma necesidad (mismo tipo de material/sistema, distinto nivel de prestación), MIRÁ el precio "$...UY" de cada uno y ELEGÍ EL MÁS BARATO por defecto — no el más caro ni el que te resulte más familiar. Subí a una opción más cara SOLO si el texto del usuario la pide explícitamente (nombra la característica premium) o la exige técnicamente:\n${tablaBiblioteca}\n`
    : ""
}
TAREA A PRESUPUESTAR:
Tipo: ${tipoLabel}
Descripción: ${descripcion}
Zona: ${zona} (Interior del país tiene ~10% menos costo de MO)
Calidad: ${calidad}
Moneda solicitada: ${moneda}

Calculá el presupuesto usando los jornales y precios de referencia provistos.
Para mano de obra: usá rendimientos reales uruguayos (ej: colocación de aberturas = 2-3hs/unidad oficial carpintero).
Para materiales: usá los precios MTOP como referencia base.

Devolvé un JSON con esta estructura exacta:
{
  "totalGeneral": number,
  "totalMateriales": number,
  "totalManoObra": number,
  "capitulos": [
    {
      "nombre": string,
      "monto": number,
      "materiales": number,
      "manoObra": number,
      "origen": "biblioteca" | "estimado",
      "codigoSubrubro": string | null,
      "cantidad": number | null
    }
  ],
  "advertencia": "Materiales y mano de obra: estimación automática según tu descripción. Gastos Generales, Beneficio e IVA se calculan de forma simple sobre esa estimación, no son una cotización. Para mayor exactitud desarrollá un proyecto completo."
}

${
  fotos?.length
    ? "\nSe adjuntan fotos del lugar/obra. Analizalas para ajustar la estimación (estado actual, materiales existentes, dimensiones aproximadas, complejidad de los trabajos)."
    : ""
}

Reglas:
- Solo incluí los capítulos relevantes para la tarea descripta
- Los montos en ${monedaLabel}
- totalMateriales + totalManoObra debe ser igual a totalGeneral
- Los capítulos son SOLO rubros constructivos reales (materiales + mano de obra de la obra en sí, ej. "Pintura interior", "Reparación de cañería"). NUNCA generes un capítulo llamado "Gastos Generales", "Beneficio", "Utilidad", "IVA" o similar — esos conceptos no van en este JSON, se calculan aparte en la aplicación
- Retiro y disposición de residuos: incluí esta línea SOLO si la tarea descripta implica demolición, retiro de material/revestimiento existente, remoción o picado — proporcional al volumen de lo retirado. Si la tarea es una instalación, colocación o aplicación nueva sin demolición/retiro previo, NO incluyas esta línea salvo que el texto del usuario la mencione explícitamente
- Limpieza final de obra: incluí esta línea ÚNICAMENTE si el usuario la menciona explícitamente en su descripción. NUNCA la agregues por tu cuenta como línea de cierre automática, aunque la tarea genere escombro o residuo — eso ya se cubre, si corresponde, con "Retiro y disposición de residuos"
- Elemento descripto SOLO por altura, sin longitud/perímetro (ej. "pretiles de 40cm a 1.60m de altura", sin decir cuántos metros lineales): NUNCA inventes un perímetro libremente — es la principal fuente de resultados inconsistentes entre corridas para el mismo texto. Si el texto menciona el área de la superficie principal a la que pertenece ese elemento (ej. "azotea de 144 m²"), calculá el perímetro con esta fórmula fija: perímetro (ml) = 4 × raíz_cuadrada(área en m²) — el perímetro de un cuadrado de esa área, que es el mínimo geométrico esperable y da un ancla consistente entre corridas (un edificio real rara vez tiene menos perímetro que esto para su superficie). Si el texto no menciona ningún área de referencia tampoco, usá tu mejor estimación explícita más conservadora. En ambos casos, marcá "origen": "estimado" para ese capítulo y agregá al final de su "nombre" la aclaración "(perímetro estimado, a confirmar con medición real)" — nunca lo presentes como si fuera un dato dado por el usuario
- Los subrubros marcados "(MI BIBLIOTECA)" son los precios propios de la empresa del usuario: ante igual cobertura del mismo trabajo, preferilos sobre los demás aunque sean más caros (esta regla pisa a la de elegir el más barato). Su precio "$...UY" es el valor del capítulo: no lo corrijas por tu criterio, aunque te parezca alto o bajo
- "cantidad": para un capítulo con origen "biblioteca", la cantidad de la unidad del subrubro (la que figura en la lista, ej. m2, ml, u) que corresponde a la tarea — por ejemplo 50 si se piden 50 m2 de un subrubro en m2. Es null si el origen es "estimado"
- Para cada capítulo: si usaste (aunque sea parcialmente, ajustando cantidades) alguno de los SUBRUBROS REALES DE BIBLIOTECA de arriba, marcá "origen": "biblioteca" y "codigoSubrubro" con el código EXACTO entre corchetes de ese subrubro (ej. "6.6.8", nunca su descripción). Si no había ninguno aplicable para ese capítulo y estimaste con tu criterio usando MTOP/jornales, marcá "origen": "estimado" y "codigoSubrubro": null
- Si para un mismo trabajo hay más de un SUBRUBRO REAL DE BIBLIOTECA aplicable (ej. variantes de membrana, pintura, vidrio, carpintería con distinto nivel de prestación), preferí SIEMPRE la opción estándar/más económica entre las aplicables. Usá una variante premium o reforzada (ej. "con geotextil", "reforzada", "Low-E", "DVH", "alta gama") únicamente si la descripción del usuario la menciona explícitamente, o si el trabajo la requiere por una razón técnica que la propia descripción deja clara (ej. superficie enterrada expuesta a punzonamiento). Nunca asumas la variante premium por defecto ante una descripción genérica
- No dupliques un proceso que ya está incluido en un SUBRUBRO REAL DE BIBLIOTECA que usaste para una superficie o elemento. Antes de agregar una línea aparte para un proceso relacionado (ej. imprimación previa, sellado, terminación) sobre la MISMA superficie/elemento que ya cubriste con un subrubro real, revisá su lista de "Materiales" en la tabla de arriba — si ese proceso ya figura ahí (aunque sea con otro nombre), NO generes una línea extra para él, el precio del subrubro ya lo tiene adentro. Ante la duda de si un ítem de biblioteca ya incluye o no un proceso, preferí usar el ítem completo tal cual (sin desglosarlo en pasos separados) antes que arriesgarte a cobrarlo dos veces
- No inventes tu propia apertura de materiales/mano de obra para un capítulo con origen "biblioteca" — usá el "monto" que corresponde a cantidad × precio real de ese subrubro, y para materiales/manoObra hacé tu mejor estimación proporcional (la aplicación va a recalcular esa apertura con el desglose real del subrubro si el código es válido, así que no es crítico que sea exacta, pero mantené materiales + manoObra = monto)
- Respondé SOLO con JSON válido, sin texto adicional ni markdown`;

    const content: Anthropic.Messages.ContentBlockParam[] = [
      { type: "text", text: prompt },
    ];

    const MEDIA_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
    type ImageMediaType = (typeof MEDIA_TYPES)[number];

    if (Array.isArray(fotos)) {
      for (const foto of fotos.slice(0, 5)) {
        if (!foto?.data || !MEDIA_TYPES.includes(foto?.mediaType)) continue;
        content.push({
          type: "image",
          source: {
            type: "base64",
            media_type: foto.mediaType as ImageMediaType,
            data: foto.data,
          },
        });
      }
    }

    const message = await crearMensaje({ empresaId: sesion.empresaId, funcion: "calcular-rapido" }, {
      model: "claude-sonnet-4-6",
      // 4096, no 1024: con la biblioteca real inyectada, la IA tiende a
      // devolver más capítulos (uno por subrubro real que aplica, en vez
      // de agrupar en 3-4 genéricos) — 1024 (y hasta 2048, en una prueba
      // con una tarea multi-dominio real: piscina + invernadero) se
      // quedaban cortos y cortaban el JSON a mitad de un capítulo,
      // rompiendo el parseo.
      max_tokens: 8192,
      // 0.15 — margen mínimo para el razonamiento libre que sí requiere
      // esta llamada (interpretar descripción de obra en texto natural),
      // muy por debajo del default de la API (1.0) que era la causa de
      // fondo del segundo nivel de variación diagnosticado (inclusión/
      // exclusión no determinística de ítems de alcance como "Retiro y
      // disposición de residuos"). Ver diagnóstico sep-2026.
      temperature: 0.15,
      messages: [{ role: "user", content }],
    });

    void registrarLogConsumoIA({
      funcion: "calcular-rapido",
      empresaId: empresaIdLog,
      inputTokens: message.usage.input_tokens ?? 0,
      outputTokens: message.usage.output_tokens ?? 0,
    });

    const text =
      message.content[0].type === "text" ? message.content[0].text : "";

    // Respuesta cortada por el tope de salida: el JSON queda a medias y no se puede leer.
    if (message.stop_reason === "max_tokens") throw new ErrorCalculo("INCOMPLETA", "stop_reason=max_tokens");

    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new ErrorCalculo("INCOMPLETA", "sin JSON en la respuesta");

    let resultado;
    try {
      resultado = JSON.parse(match[0]);
    } catch {
      throw new ErrorCalculo("INCOMPLETA", "JSON inválido");
    }

    // El monto de un capítulo "biblioteca" ya viene anclado a un precio real
    // (cantidad inferida × precioUY del subrubro), pero la apertura interna
    // materiales/manoObra que la IA devuelve para ESE mismo capítulo la
    // vuelve a inventar en cada corrida — es la causa del segundo nivel de
    // variación detectado en el diagnóstico de precio (sep-2026): el total
    // era estable, la apertura no. Acá se reemplaza esa apertura inventada
    // por la proporción real materiales/mano de obra del subrubro que la IA
    // dijo haber usado (codigoSubrubro), resuelta en vivo contra PrecioMTOP/
    // CategoriaLaboral — el monto del capítulo no se toca, solo cómo se
    // reparte entre materiales y mano de obra. Si el código no vino o no
    // matchea ningún subrubro real (alucinado), se deja la apertura de la
    // IA sin tocar — degradación silenciosa, no rompe la respuesta.
    if (Array.isArray(resultado.capitulos)) {
      const subrubrosPorCodigo = new Map(subrubrosBiblioteca.map((s) => [s.codigo, s]));
      for (const cap of resultado.capitulos as {
        monto?: number;
        materiales?: number;
        manoObra?: number;
        origen?: string;
        codigoSubrubro?: string | null;
        cantidad?: number | null;
        fuenteBiblioteca?: "global" | "empresa";
      }[]) {
        if (cap.origen !== "biblioteca" || !cap.codigoSubrubro || typeof cap.monto !== "number") continue;
        const subrubro = subrubrosPorCodigo.get(cap.codigoSubrubro);
        if (!subrubro) continue;
        // De qué biblioteca salió: la UI marca los de "Mis rubros".
        cap.fuenteBiblioteca = subrubro.fuente === "empresa" ? "empresa" : "global";
        // El monto se calcula acá, sin depender de que la IA multiplique bien ni de que "corrija" un
        // precio que le parece alto: monto = cantidad × precio del subrubro. En "Mi biblioteca" es su
        // precio propio; en el catálogo general, su costo directo vigente (el mismo que se le mandó).
        // El precio del subrubro está siempre en pesos: si la estimación es en dólares, se pasa a USD
        // con el mismo tipo de cambio que se le indicó a la IA (tc).
        const montoIA = cap.monto;
        if (typeof cap.cantidad === "number" && cap.cantidad > 0) {
          const precioEnMoneda = moneda === "USD" ? subrubro.precioUY / tc : subrubro.precioUY;
          cap.monto = Math.round(cap.cantidad * precioEnMoneda * 100) / 100;
        }

        // Catálogo general: el desglose ya se calculó junto con el costo vigente (no se repite la consulta).
        const desglose = desglosesGlobales.get(subrubro.id) ?? (await resolverProporcionDesglose(subrubro));
        const base = desglose ? desglose.materialesTotal + desglose.manoObraTotal + desglose.equiposTotal : 0;
        if (!desglose || base <= 0) {
          // Sin desglose real: se conserva la proporción de la IA, escalada al monto nuevo para que
          // materiales + mano de obra sigan sumando el monto del capítulo.
          if (cap.monto !== montoIA && montoIA > 0 && typeof cap.materiales === "number") {
            cap.materiales = Math.round(cap.materiales * (cap.monto / montoIA) * 100) / 100;
            cap.manoObra = Math.round((cap.monto - cap.materiales) * 100) / 100;
          }
          continue;
        }

        const proporcionMateriales = desglose.materialesTotal / base;
        cap.materiales = Math.round(cap.monto * proporcionMateriales * 100) / 100;
        cap.manoObra = Math.round((cap.monto - cap.materiales) * 100) / 100;
      }
    }

    // IVA de los materiales: los precios de la biblioteca y del catálogo son
    // de barraca (con IVA). Una empresa de régimen general lo descuenta con
    // la factura, así que al costo entra materiales ÷ 1,22 y el 22% va una
    // sola vez, al final (en la pantalla). Literal E / monotributo: queda
    // con IVA. Ver lib/regimenIva.ts y sumMateriales en apu-calc.ts.
    const empresaIva = await db.empresa.findUnique({ where: { id: sesion.empresaId }, select: { regimenIva: true } });
    if (ivaDeProyectoNuevo(empresaIva?.regimenIva).descuentaIvaCompras && Array.isArray(resultado.capitulos)) {
      for (const cap of resultado.capitulos as { monto?: number; materiales?: number }[]) {
        if (typeof cap.materiales !== "number" || cap.materiales <= 0) continue;
        const sinIva = Math.round(precioMaterialSinIva(cap.materiales) * 100) / 100;
        if (typeof cap.monto === "number") cap.monto = Math.round((cap.monto - (cap.materiales - sinIva)) * 100) / 100;
        cap.materiales = sinIva;
      }
    }

    // totalGeneral/totalMateriales/totalManoObra que devuelve la IA son un
    // número "de conjunto" que arma ANTES de haber detallado el desglose
    // (el schema del JSON pide esos campos antes que "capitulos") — cuando
    // hay buena cobertura de biblioteca, el detalle bottom-up (capítulo por
    // capítulo, con precios reales) suele reflejar más ítems de los que ese
    // número de conjunto contempló, y como la generación es secuencial la
    // IA nunca vuelve a corregirlo. Confirmado con repros reales: la brecha
    // varía de corrida en corrida (1.61x, 2.01x, 2.03x con la misma
    // descripción) — no es un valor contado dos veces, es que las dos
    // cifras nunca se cruzan. Fix: la suma real de "capitulos" pasa a ser
    // la única fuente de verdad — nunca se muestra al usuario un total que
    // no coincida con su propio desglose. totalMateriales/totalManoObra se
    // recalculan igual (sumando cada capítulo), no proporcionalmente: en
    // los repros, materiales+manoObra de cada capítulo ya coincide exacto
    // con su propio monto, así que sumarlos da, por construcción, el mismo
    // total recalculado — sin necesidad de prorratear nada.
    if (Array.isArray(resultado.capitulos) && resultado.capitulos.length > 0) {
      const capitulos = resultado.capitulos as { monto?: number; materiales?: number; manoObra?: number; origen?: string }[];
      const num = (v: number | undefined) => (typeof v === "number" ? v : 0);

      const totalRecalculado = capitulos.reduce((s, c) => s + num(c.monto), 0);
      const totalMaterialesRecalculado = capitulos.reduce((s, c) => s + num(c.materiales), 0);
      const totalManoObraRecalculado = capitulos.reduce((s, c) => s + num(c.manoObra), 0);
      const totalBiblioteca = capitulos
        .filter((c) => c.origen === "biblioteca")
        .reduce((s, c) => s + num(c.monto), 0);

      // El totalGeneral crudo de la IA no se descarta silenciosamente — se
      // loguea junto al recalculado para poder monitorear en el futuro qué
      // tan seguido y cuánto difieren, sin tener que reproducir el bug a
      // mano cada vez.
      if (typeof resultado.totalGeneral === "number") {
        const diffPct = resultado.totalGeneral > 0
          ? ((totalRecalculado - resultado.totalGeneral) / resultado.totalGeneral) * 100
          : null;
        console.log(
          "[calcular-rapido] totalGeneral IA vs. recalculado:",
          JSON.stringify({
            totalGeneralIA: resultado.totalGeneral,
            totalRecalculado: Math.round(totalRecalculado * 100) / 100,
            diffPct: diffPct != null ? Math.round(diffPct * 10) / 10 : null,
          })
        );
      }

      resultado.totalGeneral = totalRecalculado;
      resultado.totalMateriales = totalMaterialesRecalculado;
      resultado.totalManoObra = totalManoObraRecalculado;
      resultado.proporcionBiblioteca = totalRecalculado > 0 ? totalBiblioteca / totalRecalculado : 0;
    } else {
      resultado.proporcionBiblioteca = 0;
    }

    return NextResponse.json(resultado);
  } catch (err) {
    // Código corto para ubicar este error en los logs a partir de lo que ve la persona.
    const ref = Math.random().toString(36).slice(2, 8).toUpperCase();
    console.error(`[calcular-rapido] ref=${ref}`, err);
    await devolverConsumo(consumoId);
    const noDisponible = respuestaFuncionNoDisponible(err, sesion.email);
    if (noDisponible) return noDisponible;
    return NextResponse.json(
      { error: "ERROR_CALCULO", mensaje: explicarFallo(err), ref },
      { status: 500 }
    );
  }
}
