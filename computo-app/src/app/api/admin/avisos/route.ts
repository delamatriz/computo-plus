import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requerirSuperadmin } from "@/lib/sesion";
import { estadoEfectivo } from "@/lib/acceso";
import { enviarAvisoPlataforma } from "@/lib/mail";

// Panel /admin — avisos por mail a las empresas. Solo SUPERADMIN.
// El historial vive en EventoAdmin (tipo AVISO_ENVIADO, funcion = asunto): una empresa no
// recibe dos veces el mismo asunto.

const TIPO_EVENTO = "AVISO_ENVIADO";
const PREFIJO_MENSAJE = "MENSAJE\n";
const MAX_EMPRESAS = 200;
const MAX_ASUNTO = 150;
const MAX_MENSAJE = 3000;

/** Destinatarios posibles: una fila por empresa, con los mails de sus administradores. */
export async function GET() {
  const acceso = await requerirSuperadmin();
  if (acceso instanceof NextResponse) return acceso;
  try {
    const [empresas, usos, previos] = await Promise.all([
      db.empresa.findMany({
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          nombre: true,
          estado: true,
          fechaVencimientoPrueba: true,
          users: { where: { rol: "ADMIN" }, select: { email: true } },
        },
      }),
      db.consumoFuncionesAsistidas.groupBy({
        by: ["empresaId"],
        where: { tipo: "calculo_rapido" },
        _count: { _all: true },
      }),
      db.eventoAdmin.findMany({
        where: { tipo: TIPO_EVENTO },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: { id: true, funcion: true, empresaId: true, detalle: true, createdAt: true },
      }),
    ]);
    const uso = new Map(usos.map((u) => [u.empresaId, u._count._all]));
    return NextResponse.json({
      destinatarios: empresas.map((e) => ({
        empresaId: e.id,
        empresa: e.nombre,
        estado: estadoEfectivo(e),
        usoCalculosRapidos: uso.get(e.id) ?? 0,
        emails: e.users.map((u) => u.email),
      })),
      // Mails completos: se leen de los administradores actuales de la empresa (el detalle guardado
      // en EventoAdmin los lleva enmascarados).
      historial: previos.map((h) => {
        const emp = h.empresaId ? empresas.find((e) => e.id === h.empresaId) : undefined;
        return {
          id: h.id,
          funcion: h.funcion,
          createdAt: h.createdAt,
          // Los envíos nuevos guardan el texto; los anteriores solo dejaron constancia del envío.
          mensaje: h.detalle?.startsWith(PREFIJO_MENSAJE) ? h.detalle.slice(PREFIJO_MENSAJE.length) : null,
          empresa: emp?.nombre ?? null,
          emails: emp?.users.map((u) => u.email) ?? [],
        };
      }),
    });
  } catch (err) {
    console.error("[GET /api/admin/avisos]", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const acceso = await requerirSuperadmin();
  if (acceso instanceof NextResponse) return acceso;
  try {
    const body = await req.json().catch(() => ({}));
    const asunto = typeof body?.asunto === "string" ? body.asunto.trim() : "";
    const mensaje = typeof body?.mensaje === "string" ? body.mensaje.trim() : "";
    const ids: string[] = Array.isArray(body?.empresaIds) ? body.empresaIds.filter((x: unknown): x is string => typeof x === "string") : [];

    if (!asunto) return NextResponse.json({ error: "Falta el asunto" }, { status: 400 });
    if (asunto.length > MAX_ASUNTO) return NextResponse.json({ error: `El asunto admite hasta ${MAX_ASUNTO} caracteres` }, { status: 400 });
    if (!mensaje) return NextResponse.json({ error: "Falta el mensaje" }, { status: 400 });
    if (mensaje.length > MAX_MENSAJE) return NextResponse.json({ error: `El mensaje admite hasta ${MAX_MENSAJE} caracteres` }, { status: 400 });
    if (ids.length === 0) return NextResponse.json({ error: "Elegí al menos una empresa" }, { status: 400 });
    if (ids.length > MAX_EMPRESAS) return NextResponse.json({ error: `Máximo ${MAX_EMPRESAS} empresas por envío` }, { status: 400 });

    const [empresas, yaEnviados] = await Promise.all([
      db.empresa.findMany({
        where: { id: { in: ids } },
        select: { id: true, nombre: true, users: { where: { rol: "ADMIN" }, select: { email: true } } },
      }),
      db.eventoAdmin.findMany({
        where: { tipo: TIPO_EVENTO, funcion: asunto, empresaId: { in: ids } },
        select: { empresaId: true },
      }),
    ]);
    const yaRecibieron = new Set(yaEnviados.map((e) => e.empresaId));

    let enviados = 0;
    const omitidos: string[] = [];
    const fallidos: string[] = [];
    for (const emp of empresas) {
      const para = emp.users.map((u) => u.email);
      if (yaRecibieron.has(emp.id) || para.length === 0) {
        omitidos.push(emp.nombre);
        continue;
      }
      try {
        await enviarAvisoPlataforma({ para, empresa: emp.nombre, asunto, mensaje });
        enviados++;
        await db.eventoAdmin.create({
          data: {
            tipo: TIPO_EVENTO,
            empresaId: emp.id,
            funcion: asunto,
            detalle: `${PREFIJO_MENSAJE}${mensaje}`,
          },
        });
      } catch (err) {
        console.error("[POST /api/admin/avisos]", emp.nombre, err);
        fallidos.push(emp.nombre);
      }
    }
    return NextResponse.json({ enviados, omitidos, fallidos });
  } catch (err) {
    console.error("[POST /api/admin/avisos]", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
