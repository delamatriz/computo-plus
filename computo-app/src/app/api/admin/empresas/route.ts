import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requerirSuperadmin } from "@/lib/sesion";
import { esPlan } from "@/lib/roles";
import { estadoEfectivo } from "@/lib/acceso";
import { entraConGoogle } from "@/lib/google";
import { MENSAJE_RUT_INVALIDO, normalizarRut, rutValido } from "@/lib/rut";

// Panel /admin — empresas (tenants). Solo SUPERADMIN (otro rol → 403).

const SLUG_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function GET() {
  const acceso = await requerirSuperadmin();
  if (acceso instanceof NextResponse) return acceso;
  try {
    const empresas = await db.empresa.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        nombre: true,
        slug: true,
        plan: true,
        rut: true,
        createdAt: true,
        estado: true,
        fechaVencimientoPrueba: true,
        origen: true,
        cupoCalculosRapidos: true,
        cupoProyectosIA: true,
        matricula: true,
        direccion: true,
        telefono: true,
        email: true,
        web: true,
        regimenIva: true,
        users: {
          orderBy: { creadoEn: "asc" },
          select: { nombre: true, email: true, rol: true, creadoEn: true, emailVerificado: true, passwordHash: true },
        },
        _count: { select: { users: true, proyectos: true } },
      },
    });
    // Cálculos rápidos realmente consumidos (los que fallan se devuelven y no cuentan).
    const usos = await db.consumoFuncionesAsistidas.groupBy({
      by: ["empresaId", "tipo"],
      where: { tipo: { in: ["calculo_rapido", "proyecto_ia"] } },
      _count: { _all: true },
    });
    const usoDe = (empresaId: string, tipo: string) =>
      usos.find((u) => u.empresaId === empresaId && u.tipo === tipo)?._count._all ?? 0;
    // Estado efectivo: una PRUEBA con la fecha pasada se muestra como VENCIDA
    // aunque nadie la haya usado todavía (el paso se persiste al primer pedido).
    return NextResponse.json({ empresas: empresas.map((e) => ({
      ...e,
      // Nunca sale el hash: solo si la persona entra con Google o con contraseña.
      users: e.users.map((u) => ({
        nombre: u.nombre,
        email: u.email,
        rol: u.rol,
        creadoEn: u.creadoEn,
        emailVerificado: u.emailVerificado,
        viaGoogle: entraConGoogle(u.passwordHash),
      })),
      estado: estadoEfectivo(e), usoCalculosRapidos: usoDe(e.id, "calculo_rapido"), usoProyectosIA: usoDe(e.id, "proyecto_ia") })) });
  } catch (err) {
    console.error("[GET /api/admin/empresas]", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const acceso = await requerirSuperadmin();
  if (acceso instanceof NextResponse) return acceso;
  try {
    const body = await req.json().catch(() => ({}));
    const nombre = typeof body?.nombre === "string" ? body.nombre.trim() : "";
    const slug = typeof body?.slug === "string" ? body.slug.trim().toLowerCase() : "";
    const plan = body?.plan;
    const rut = typeof body?.rut === "string" ? normalizarRut(body.rut.trim()) : "";

    if (!nombre) return NextResponse.json({ error: "Falta el nombre" }, { status: 400 });
    // RUT opcional; si viene, misma regla que el perfil de empresa (lib/rut.ts).
    if (rut && !rutValido(rut)) return NextResponse.json({ error: MENSAJE_RUT_INVALIDO }, { status: 400 });
    if (!SLUG_VALIDO.test(slug)) {
      return NextResponse.json({ error: "El slug solo admite minúsculas, números y guiones (ej. constructora-sur)" }, { status: 400 });
    }
    if (!esPlan(plan)) return NextResponse.json({ error: "Plan inválido" }, { status: 400 });

    if (await db.empresa.findUnique({ where: { slug }, select: { id: true } })) {
      return NextResponse.json({ error: `Ya existe una empresa con el slug "${slug}"` }, { status: 409 });
    }
    // Empresa.rut es obligatorio y único en el schema; si no se carga en el
    // alta, queda un valor provisorio único hasta que la empresa lo complete
    // desde su perfil.
    const rutFinal = rut || `PENDIENTE-${slug}`;
    if (await db.empresa.findUnique({ where: { rut: rutFinal }, select: { id: true } })) {
      return NextResponse.json({ error: `Ya existe una empresa con el RUT ${rutFinal}` }, { status: 409 });
    }

    const empresa = await db.empresa.create({
      // Alta manual de un cliente: ACTIVA, sin prueba ni cupos (el registro
      // público es el que crea empresas en PRUEBA).
      data: { nombre, slug, plan, rut: rutFinal, estado: "ACTIVA" },
      select: { id: true, nombre: true, slug: true, plan: true, rut: true, createdAt: true, estado: true, fechaVencimientoPrueba: true, origen: true, _count: { select: { users: true, proyectos: true } } },
    });
    return NextResponse.json({ empresa }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/admin/empresas]", err);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
