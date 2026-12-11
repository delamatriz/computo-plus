// Configuración de NextAuth (Multi-tenant Fase 2, oct-2026): login por
// credenciales (email + contraseña) contra la tabla User, sesión en JWT (sin
// tablas de sesión en la base por ahora). El token lleva id, email, nombre,
// rol y empresaId — empresaId es el tenant de todo lo que haga el usuario.
//
// Segundo provider, "registro" (registro público, oct-2026): al terminar
// /bienvenida el navegador ya no tiene la contraseña, así que entra con el
// token de ingreso de un solo uso que devuelve POST /api/registro/completar.
//
// Tercer provider, Google (dic-2026), solo si GOOGLE_CLIENT_ID y
// GOOGLE_CLIENT_SECRET están cargados: alta o ingreso por email verificado
// (lib/google.ts). Es una opción más, no reemplaza al email y contraseña.

import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { estadoAccesoUsuario } from "@/lib/acceso";
import { entraConGoogle, usuarioDeGoogle } from "@/lib/google";
import { hashear } from "@/lib/registro";
import { esRol, type Rol } from "@/lib/roles";
import { ipDeHeaders, loginBloqueado, registrarLoginCorrecto, registrarLoginFallido } from "@/lib/limiteLogin";

declare module "next-auth" {
  interface User {
    id: string;
    email: string;
    nombre: string;
    rol: Rol;
    empresaId: string;
  }
  interface Session {
    user: {
      id: string;
      email: string;
      nombre: string;
      rol: Rol;
      empresaId: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    email: string;
    nombre: string;
    rol: Rol;
    empresaId: string;
  }
}

// Sin acceso → el error llega a signIn() como `error` (FormularioLogin lo
// traduce). Una empresa VENCIDA sí inicia sesión, pero el proxy la manda a /planes.
async function exigirAcceso(userId: string): Promise<void> {
  const acceso = await estadoAccesoUsuario(userId);
  if (acceso && !acceso.emailVerificado) throw new Error("EMAIL_NO_VERIFICADO");
  if (acceso?.estado === "DESACTIVADA") throw new Error("EMPRESA_DESACTIVADA");
}

function usuarioDeSesion(user: { id: string; email: string; nombre: string; rol: string; empresaId: string }) {
  // Un rol desconocido en la base (no debería pasar) entra con el mínimo.
  const rol: Rol = esRol(user.rol) ? user.rol : "USUARIO";
  return { id: user.id, email: user.email, nombre: user.nombre, rol, empresaId: user.empresaId };
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [
    ...(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            // Alta o búsqueda del usuario; lo que devuelve llega al callback jwt.
            async profile(perfil) {
              const user = await usuarioDeGoogle(perfil);
              return usuarioDeSesion(user);
            },
          }),
        ]
      : []),
    CredentialsProvider({
      name: "Email y contraseña",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials, req) {
        const email = credentials?.email?.trim().toLowerCase();
        const password = credentials?.password;
        if (!email || !password) return null;

        // Límite de intentos fallidos por email y por IP (lib/limiteLogin.ts).
        // Se corta antes de mirar la contraseña.
        const ip = ipDeHeaders(req?.headers);
        if (loginBloqueado(email, ip)) throw new Error("DEMASIADOS_INTENTOS");

        const user = await db.user.findUnique({ where: { email } });
        // Cuenta creada con Google: no tiene contraseña, que entre con Google.
        if (user && entraConGoogle(user.passwordHash)) throw new Error("ENTRA_CON_GOOGLE");
        const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
        if (!user || !ok) {
          registrarLoginFallido(email, ip);
          return null;
        }
        registrarLoginCorrecto(email);

        await exigirAcceso(user.id);
        return usuarioDeSesion(user);
      },
    }),
    CredentialsProvider({
      id: "registro",
      name: "Ingreso tras el registro",
      credentials: { token: { label: "Token", type: "text" } },
      async authorize(credentials) {
        const token = credentials?.token;
        if (!token) return null;
        // Un solo uso: se borra la verificación al consumirla. Si dos pedidos
        // llegan juntos, deleteMany solo le da count 1 a uno de los dos.
        const pendiente = await db.verificacionPendiente.findFirst({
          where: { token: hashear(token), userId: { not: null }, tokenVenceEn: { gt: new Date() } },
          select: { id: true, userId: true },
        });
        if (!pendiente?.userId) return null;
        const consumido = await db.verificacionPendiente.deleteMany({ where: { id: pendiente.id } });
        if (consumido.count === 0) return null;
        const user = await db.user.findUnique({ where: { id: pendiente.userId } });
        return user ? usuarioDeSesion(user) : null;
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      // Las credenciales ya validan el acceso en authorize(); con Google se
      // valida acá y el error vuelve a /login?error=<código>.
      if (account?.provider !== "google") return true;
      try {
        await exigirAcceso(user.id);
        return true;
      } catch (err) {
        return `/login?error=${encodeURIComponent((err as Error).message)}`;
      }
    },
    async jwt({ token, user }) {
      // `user` solo viene en el login; después el token ya tiene los datos.
      if (user) {
        token.id = user.id;
        token.email = user.email;
        token.nombre = user.nombre;
        token.rol = user.rol;
        token.empresaId = user.empresaId;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = { id: token.id, email: token.email, nombre: token.nombre, rol: token.rol, empresaId: token.empresaId };
      return session;
    },
  },
};
