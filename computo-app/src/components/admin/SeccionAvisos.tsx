"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Mail, Send } from "lucide-react";
import { cn } from "@/lib/utils";

interface Destinatario {
  empresaId: string;
  empresa: string;
  estado: "PRUEBA" | "ACTIVA" | "VENCIDA" | "DESACTIVADA";
  usoCalculosRapidos: number;
  emails: string[];
}
interface Envio {
  id: string;
  funcion: string | null;
  createdAt: string;
  empresa: string | null;
  emails: string[];
  mensaje: string | null;
}
type Grupo = "todas" | "prueba" | "activas" | "sin_calculos" | "ninguna";

const GRUPOS: { id: Grupo; etiqueta: string }[] = [
  { id: "todas", etiqueta: "Todas" },
  { id: "prueba", etiqueta: "En prueba" },
  { id: "activas", etiqueta: "Activas" },
  { id: "sin_calculos", etiqueta: "Prueba sin cálculos" },
  { id: "ninguna", etiqueta: "Ninguna" },
];

const ETIQUETA_ESTADO: Record<Destinatario["estado"], string> = {
  PRUEBA: "Prueba",
  ACTIVA: "Activa",
  VENCIDA: "Vencida",
  DESACTIVADA: "Desactivada",
};

const INPUT =
  "w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-[#1E293B] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition";
const LABEL = "block text-xs font-semibold text-[#1A3A5C] mb-1";

const fmtFecha = (iso: string) =>
  new Date(iso).toLocaleDateString("es-UY", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function seleccionPorGrupo(destinatarios: Destinatario[], grupo: Grupo): Set<string> {
  const conMail = destinatarios.filter((d) => d.emails.length > 0);
  const elegidas =
    grupo === "todas"
      ? conMail
      : grupo === "prueba"
        ? conMail.filter((d) => d.estado === "PRUEBA")
        : grupo === "activas"
          ? conMail.filter((d) => d.estado === "ACTIVA")
          : grupo === "sin_calculos"
            ? conMail.filter((d) => d.estado === "PRUEBA" && d.usoCalculosRapidos === 0)
            : [];
  return new Set(elegidas.map((d) => d.empresaId));
}

export function SeccionAvisos() {
  const [destinatarios, setDestinatarios] = useState<Destinatario[] | null>(null);
  const [historial, setHistorial] = useState<Envio[]>([]);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [elegidas, setElegidas] = useState<Set<string>>(new Set());
  const [asunto, setAsunto] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function cargar() {
    try {
      const res = await fetch("/api/admin/avisos");
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
      setDestinatarios(data.destinatarios);
      setHistorial(data.historial);
    } catch (err) {
      setErrorCarga(err instanceof Error ? err.message : "No se pudo cargar la lista");
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const seleccionadas = useMemo(
    () => (destinatarios ?? []).filter((d) => elegidas.has(d.empresaId)),
    [destinatarios, elegidas]
  );
  const listo = asunto.trim().length > 0 && mensaje.trim().length > 0 && seleccionadas.length > 0;

  function alternar(id: string) {
    setConfirmando(false);
    setElegidas((prev) => {
      const nuevo = new Set(prev);
      if (nuevo.has(id)) nuevo.delete(id);
      else nuevo.add(id);
      return nuevo;
    });
  }

  async function enviar() {
    setEnviando(true);
    setResultado(null);
    try {
      const res = await fetch("/api/admin/avisos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asunto, mensaje, empresaIds: seleccionadas.map((d) => d.empresaId) }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? `HTTP ${res.status}`);
      const partes = [`${data.enviados} enviado${data.enviados !== 1 ? "s" : ""}`];
      if (data.omitidos.length) partes.push(`${data.omitidos.length} omitido${data.omitidos.length !== 1 ? "s" : ""} (ya lo recibieron o no tienen mail): ${data.omitidos.join(", ")}`);
      if (data.fallidos.length) partes.push(`no salió a: ${data.fallidos.join(", ")}`);
      setResultado({ ok: data.fallidos.length === 0, texto: partes.join(" · ") });
      if (data.fallidos.length === 0) {
        setAsunto("");
        setMensaje("");
        setElegidas(new Set());
      }
      setConfirmando(false);
      cargar();
    } catch (err) {
      setResultado({ ok: false, texto: err instanceof Error ? err.message : "No se pudo enviar" });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="mt-6 bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
        <Mail className="w-4 h-4 text-[#1A3A5C]" />
        <h2 className="text-sm font-bold uppercase tracking-wide text-[#1A3A5C]">Enviar aviso</h2>
        <span className="text-xs text-slate-400 normal-case">mail a los administradores de cada empresa</span>
      </div>

      {errorCarga ? (
        <p className="px-5 py-4 text-sm text-red-600">{errorCarga}</p>
      ) : destinatarios === null ? (
        <p className="px-5 py-4 text-sm text-slate-400 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Cargando…</p>
      ) : (
        <div className="p-5 space-y-5">
          <div>
            <label className={LABEL} htmlFor="aviso-asunto">Asunto</label>
            <input id="aviso-asunto" className={INPUT} maxLength={150} value={asunto} onChange={(e) => { setAsunto(e.target.value); setConfirmando(false); }} placeholder="Ya podés probar el Cálculo Rápido" />
          </div>
          <div>
            <label className={LABEL} htmlFor="aviso-mensaje">Mensaje</label>
            <textarea id="aviso-mensaje" className={cn(INPUT, "min-h-[140px] resize-y")} maxLength={3000} value={mensaje} onChange={(e) => { setMensaje(e.target.value); setConfirmando(false); }} placeholder={"Detectamos un error que afectó al Cálculo Rápido y ya quedó resuelto.\n\nSi lo intentaste y falló, no se te descontó ningún cálculo."} />
            <p className="text-xs text-slate-400 mt-1">Cada mail empieza con «Hola:» y termina con la firma del equipo. Separá los párrafos con una línea en blanco.</p>
          </div>

          <div>
            <p className={LABEL}>Destinatarios</p>
            <div className="flex flex-wrap gap-2 mb-3">
              {GRUPOS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => { setElegidas(seleccionPorGrupo(destinatarios, g.id)); setConfirmando(false); }}
                  className="px-3 py-1 rounded-full border border-slate-200 text-xs font-semibold text-[#1A3A5C] hover:border-[#2563EB] hover:text-[#2563EB] transition-colors"
                >
                  {g.etiqueta}
                </button>
              ))}
            </div>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {destinatarios.map((d) => {
                const sinMail = d.emails.length === 0;
                return (
                  <li key={d.empresaId}>
                    <label className={cn("flex items-center gap-3 px-3 py-2 text-sm", sinMail ? "opacity-50" : "cursor-pointer hover:bg-slate-50")}>
                      <input type="checkbox" className="accent-[#2563EB]" disabled={sinMail} checked={elegidas.has(d.empresaId)} onChange={() => alternar(d.empresaId)} />
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold text-[#1E293B] block truncate">{d.empresa}</span>
                        <span className="text-xs text-slate-400 block truncate">{sinMail ? "sin administrador con mail" : d.emails.join(", ")}</span>
                      </span>
                      <span className="text-xs text-slate-500 flex-shrink-0 tabular-nums">
                        {ETIQUETA_ESTADO[d.estado]} · {d.usoCalculosRapidos} cálc.
                      </span>
                    </label>
                  </li>
                );
              })}
              {destinatarios.length === 0 && <li className="px-3 py-3 text-sm text-slate-400">Todavía no hay empresas.</li>}
            </ul>
          </div>

          {resultado && (
            <p role={resultado.ok ? undefined : "alert"} className={cn("text-sm rounded-lg px-3 py-2 border", resultado.ok ? "text-emerald-700 bg-emerald-50 border-emerald-100" : "text-red-600 bg-red-50 border-red-100")}>
              {resultado.texto}
            </p>
          )}

          {confirmando ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 space-y-3">
              <p className="text-sm text-amber-900">
                Vas a enviar «<strong>{asunto.trim()}</strong>» a <strong>{seleccionadas.length}</strong> empresa{seleccionadas.length !== 1 ? "s" : ""}:{" "}
                {seleccionadas.map((d) => d.empresa).join(", ")}. Una empresa que ya recibió este mismo asunto se omite.
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={enviar} disabled={enviando} className="h-9 px-4 rounded-lg bg-[#1A3A5C] hover:bg-[#2563EB] text-white text-sm font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-1.5">
                  {enviando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Confirmar y enviar
                </button>
                <button type="button" onClick={() => setConfirmando(false)} disabled={enviando} className="h-9 px-4 rounded-lg border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-white transition-colors">
                  Volver
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={!listo} onClick={() => { setResultado(null); setConfirmando(true); }} className="h-9 px-4 rounded-lg bg-[#1A3A5C] hover:bg-[#2563EB] text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5">
              <Send className="w-4 h-4" />Revisar envío{seleccionadas.length > 0 ? ` (${seleccionadas.length})` : ""}
            </button>
          )}

          {historial.length > 0 && (
            <div>
              <p className={LABEL}>Últimos envíos</p>
              <ul className="text-xs text-slate-500 space-y-1">
                {historial.slice(0, 15).map((h) => (
                  <li key={h.id} className="break-words">
                    <details className="group">
                      <summary className="cursor-pointer list-none hover:text-[#2563EB]">
                        <span className="tabular-nums text-slate-400">{fmtFecha(h.createdAt)}</span> · <span className="font-semibold text-[#1E293B]">{h.funcion}</span> · {h.empresa ?? "empresa eliminada"}
                        {h.emails.length > 0 && <> · <span className="text-[#1E293B]">{h.emails.join(", ")}</span></>}
                        <span className="ml-2 text-[#2563EB] group-open:hidden">ver mensaje</span>
                        <span className="ml-2 text-[#2563EB] hidden group-open:inline">ocultar</span>
                      </summary>
                      <div className="mt-1.5 mb-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] leading-relaxed text-[#1E293B] whitespace-pre-wrap">
                        {h.mensaje ?? "El texto de este envío no se guardó (se envió antes de que el panel guardara los mensajes)."}
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
