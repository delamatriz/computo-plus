// "Continuar con Google" (dic-2026): alta o ingreso de un usuario que viene de
// Google. Google ya verificó el email, así que no pasa por /verificar.
//
// - Si el email ya tiene cuenta (se registró con contraseña), se entra a esa
//   misma cuenta: no se crea nada ni se toca su contraseña.
// - Si no existe, se crea Empresa en PRUEBA + User ADMIN, igual que
//   POST /api/registro/completar. El nombre de la empresa arranca con el nombre
//   de la persona y el RUT queda provisorio; se completan en el perfil de empresa.
// - User.passwordHash es obligatorio: a quien nace por Google se le guarda un
//   marcador que ningún bcrypt.compare puede igualar (ver PREFIJO_SIN_PASSWORD).

import { randomBytes } from "crypto";
import { db } from "@/lib/db";
import { CUPO_CALCULOS_RAPIDOS, CUPO_PROYECTOS_ASISTIDOS, DIAS_PRUEBA } from "@/lib/config-prueba";
import { enviarAvisoNuevaEmpresa, enviarBienvenida } from "@/lib/mail";
import { generarSlugEmpresa, normalizarEmail } from "@/lib/registro";

/** passwordHash de quien se registró con Google: no es un hash bcrypt válido. */
export const PREFIJO_SIN_PASSWORD = "google:";

export const entraConGoogle = (passwordHash: string) => passwordHash.startsWith(PREFIJO_SIN_PASSWORD);

const limpiar = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export async function usuarioDeGoogle(perfil: { email?: unknown; name?: unknown; email_verified?: unknown }) {
  const email = normalizarEmail(perfil.email);
  if (!email || perfil.email_verified !== true) throw new Error("GOOGLE_EMAIL_NO_VERIFICADO");

  const existente = await db.user.findUnique({ where: { email } });
  if (existente) {
    // Google verificó el email: si la cuenta quedó sin verificar, queda verificada.
    if (!existente.emailVerificado) {
      await db.user.update({ where: { id: existente.id }, data: { emailVerificado: true } });
    }
    return existente;
  }

  const nombre = limpiar(perfil.name, 80) || email.split("@")[0];
  const nombreEmpresa = nombre.slice(0, 120);
  const slug = await generarSlugEmpresa(nombreEmpresa);
  const ahora = new Date();
  const vencePrueba = new Date(ahora.getTime() + DIAS_PRUEBA * 24 * 60 * 60_000);

  try {
    const user = await db.$transaction(async (tx) => {
      const empresa = await tx.empresa.create({
        data: {
          nombre: nombreEmpresa,
          rut: `PENDIENTE-${slug}`,
          slug,
          plan: "basico",
          estado: "PRUEBA",
          fechaVencimientoPrueba: vencePrueba,
          origen: "google",
          cupoCalculosRapidos: CUPO_CALCULOS_RAPIDOS,
          cupoProyectosIA: CUPO_PROYECTOS_ASISTIDOS,
        },
        select: { id: true },
      });
      return tx.user.create({
        data: {
          email,
          passwordHash: PREFIJO_SIN_PASSWORD + randomBytes(24).toString("hex"),
          nombre,
          rol: "ADMIN",
          empresaId: empresa.id,
          emailVerificado: true,
        },
      });
    });

    void enviarAvisoNuevaEmpresa({
      empresa: nombreEmpresa,
      usuario: nombre,
      email,
      rut: null,
      registradaEn: ahora,
      vencePrueba,
    }).catch((err) => console.error("[google] no se pudo enviar el aviso de empresa nueva", err));

    void enviarBienvenida({ para: email, nombre }).catch((err) =>
      console.error("[google] no se pudo enviar la bienvenida", err)
    );

    return user;
  } catch (err) {
    // Dos ingresos simultáneos: el otro creó el usuario primero.
    if ((err as { code?: string })?.code === "P2002") {
      const creado = await db.user.findUnique({ where: { email } });
      if (creado) return creado;
    }
    throw err;
  }
}
