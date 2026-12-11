"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2 } from "lucide-react";

function LogoGoogle() {
  return (
    <svg viewBox="0 0 48 48" className="w-4 h-4" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.4-4.7 7l7.3 5.7c4.3-4 6.8-9.9 6.8-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.9-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.3-5.7c-2 1.4-4.7 2.3-8.6 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

// Botón "Continuar con Google": alta o ingreso (lib/google.ts). Una opción más
// al lado del email y contraseña.
export function BotonGoogle({ destino, texto = "Continuar con Google" }: { destino: string; texto?: string }) {
  const [yendo, setYendo] = useState(false);
  return (
    <button
      type="button"
      disabled={yendo}
      onClick={() => {
        setYendo(true);
        void signIn("google", { callbackUrl: destino });
      }}
      className="w-full h-10 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-[#1E293B] transition-colors disabled:opacity-60 flex items-center justify-center gap-2.5"
    >
      {yendo ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogoGoogle />}
      {texto}
    </button>
  );
}

export function SeparadorO() {
  return (
    <div className="flex items-center gap-3 text-xs text-slate-400">
      <span className="h-px flex-1 bg-slate-200" />o<span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
