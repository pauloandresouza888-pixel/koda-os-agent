"use client";

import { useKoda } from "@/components/KodaProvider";
import type { PermissionsMap } from "@/db/schema";
import type { AppSettingsDTO, AuditLogDTO } from "@/lib/types";
import { Cpu, History, KeyRound, Mic, Save, Shield, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

const PERM_LABELS: Array<{ key: keyof PermissionsMap; label: string; desc: string }> = [
  { key: "filesRead", label: "Ler & listar arquivos", desc: "Explorar pastas e códigos do projeto" },
  { key: "filesWrite", label: "Criar & editar arquivos", desc: "Escrever scripts, cenas e projetos" },
  { key: "filesDelete", label: "Excluir arquivos", desc: "Remover arquivos do workspace ou PC" },
  { key: "blenderScript", label: "Executar Blender (bpy)", desc: "Abrir Blender e rodar scripts Python" },
  { key: "robloxSync", label: "Sync Roblox Studio", desc: "Enviar scripts Luau via KodaSync.lua" },
  { key: "appsLaunch", label: "Abrir programas", desc: "Iniciar VS Code, Unity, Chrome, etc." },
  { key: "terminal", label: "Comandos de terminal", desc: "Rodar PowerShell, Bash, Git e Python" },
  { key: "guiControl", label: "Mouse e teclado (GUI)", desc: "Cliques e atalhos via pyautogui" },
  { key: "screenCapture", label: "Captura de tela", desc: "Enviar screenshot do monitor para o inspetor" },
];

const MODEL_SUGGESTIONS: Record<string, string> = {
  builtin: "koda-codex-v2",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-sonnet-latest",
  gemini: "gemini-2.0-flash",
  openrouter: "openai/gpt-4o-mini",
  ollama: "qwen2.5-coder:7b",
};

export default function SettingsPage() {
  const { notify, refreshBootstrap } = useKoda();
  const [form, setForm] = useState<AppSettingsDTO | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);

  const load = useCallback(async () => {
    const [sRes, aRes] = await Promise.all([
      fetch("/api/settings", { cache: "no-store" }),
      fetch("/api/audit", { cache: "no-store" }),
    ]);
    if (sRes.ok) {
      const sData = await sRes.json();
      setForm(sData.settings);
    }
    if (aRes.ok) {
      const aData = await aRes.json();
      setLogs(aData.logs ?? []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/settings", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/audit", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([sData, aData]) => {
        if (!active) return;
        if (sData?.settings) setForm(sData.settings);
        if (aData?.logs) setLogs(aData.logs);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form || saving) return;
    setSaving(true);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        aiProvider: form.aiProvider,
        aiModel: form.aiModel,
        apiKey: apiKeyInput.trim() || undefined,
        ollamaUrl: form.ollamaUrl,
        defaultAutonomy: form.defaultAutonomy,
        voiceEnabled: form.voiceEnabled,
        voiceAutoSend: form.voiceAutoSend,
        voiceTtsReply: form.voiceTtsReply,
        voiceWakeWord: form.voiceWakeWord,
        voiceLanguage: form.voiceLanguage,
        permissions: form.permissions,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      notify("Erro ao salvar configurações.", "error");
      return;
    }
    const data = await res.json();
    setForm(data.settings);
    setApiKeyInput("");
    await refreshBootstrap();
    await load();
    notify("Configurações salvas com sucesso!", "success");
  }

  async function handleClearKey() {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clearApiKey: true }),
    });
    if (res.ok) {
      const data = await res.json();
      setForm(data.settings);
      notify("Chave de API removida.", "info");
    }
  }

  if (!form) {
    return (
      <div className="grid flex-1 place-items-center text-[13px] text-[#71717A]">
        Carregando configurações...
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090B] px-6 py-6">
      <form onSubmit={handleSave} className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Configurações & Segurança
            </h1>
            <p className="mt-1 text-[13px] text-[#A1A1AA]">
              Personalize o motor de IA, reconhecimento de voz e a matriz de permissões do
              seu notebook.
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-4 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Salvando..." : "Salvar Alterações"}</span>
          </button>
        </div>

        {/* AI Provider */}
        <section className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 space-y-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
            <Cpu className="h-4 w-4 text-[#10B981]" />
            <span>Motor de Inteligência Artificial</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">Provedor</label>
              <select
                value={form.aiProvider}
                onChange={(e) =>
                  setForm({
                    ...form,
                    aiProvider: e.target.value,
                    aiModel: MODEL_SUGGESTIONS[e.target.value] || form.aiModel,
                  })
                }
                className="w-full rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
              >
                <option value="builtin">KODA Integrado v2 (Pronto para usar)</option>
                <option value="openai">OpenAI (GPT-4o / Codex)</option>
                <option value="anthropic">Anthropic (Claude Sonnet)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openrouter">OpenRouter (Qualquer modelo)</option>
                <option value="ollama">Ollama Local (100% offline)</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">Modelo</label>
              <input
                value={form.aiModel}
                onChange={(e) => setForm({ ...form, aiModel: e.target.value })}
                className="w-full rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 font-mono text-[12.5px] text-white outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          {form.aiProvider !== "builtin" && form.aiProvider !== "ollama" && (
            <div className="rounded-lg border border-[#222630] bg-[#161920] p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[12px] font-medium text-[#D4D4D8]">
                  <KeyRound className="h-3.5 w-3.5 text-[#F59E0B]" />
                  <span>Chave de API (armazenada com AES-256-GCM)</span>
                </label>
                {form.hasApiKey && (
                  <button
                    type="button"
                    onClick={() => void handleClearKey()}
                    className="flex items-center gap-1 text-[11px] text-[#FCA5A5] hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remover ({form.apiKeyMasked})</span>
                  </button>
                )}
              </div>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={
                  form.hasApiKey
                    ? "Chave salva — cole uma nova para substituir"
                    : "sk-... / AIza... / sk-ant-..."
                }
                className="w-full rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-2 font-mono text-[12px] text-white placeholder-[#52525B] outline-none focus:border-[#10B981]"
              />
              <p className="text-[11px] text-[#71717A]">
                Se a chave não for preenchida ou a API externa falhar, o KODA volta
                automaticamente para o motor integrado sem travar suas tarefas.
              </p>
            </div>
          )}

          {form.aiProvider === "ollama" && (
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                URL do Ollama Local
              </label>
              <input
                value={form.ollamaUrl}
                onChange={(e) => setForm({ ...form, ollamaUrl: e.target.value })}
                className="w-full rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10B981]"
              />
            </div>
          )}
        </section>

        {/* Voice */}
        <section className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 space-y-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
            <Mic className="h-4 w-4 text-[#10B981]" />
            <span>Voz & Comandos Falados</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">Idioma</label>
              <select
                value={form.voiceLanguage}
                onChange={(e) => setForm({ ...form, voiceLanguage: e.target.value })}
                className="w-full rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 text-[13px] text-white outline-none"
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="pt-PT">Português (Portugal)</option>
                <option value="en-US">English (US)</option>
                <option value="es-ES">Español</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                Palavra de ativação
              </label>
              <input
                value={form.voiceWakeWord}
                onChange={(e) => setForm({ ...form, voiceWakeWord: e.target.value })}
                className="w-full rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {[
              {
                key: "voiceAutoSend" as const,
                label: "Enviar automaticamente ao terminar de falar (mãos livres)",
              },
              {
                key: "voiceTtsReply" as const,
                label: "KODA responde falando em voz alta (síntese de voz pt-BR)",
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between rounded-lg border border-[#222630] bg-[#161920] px-3.5 py-2.5 text-[13px] text-[#E4E4E7] cursor-pointer"
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={form[item.key]}
                  onChange={(e) =>
                    setForm({ ...form, [item.key]: e.target.checked })
                  }
                  className="h-4 w-4 accent-[#10B981]"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Permission Matrix */}
        <section className="rounded-xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222630] px-5 py-3.5">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#F4F4F5]">
              <Shield className="h-4 w-4 text-[#F59E0B]" />
              <span>Matriz de Permissões do Notebook</span>
            </div>
            <select
              value={form.defaultAutonomy}
              onChange={(e) => setForm({ ...form, defaultAutonomy: e.target.value })}
              className="rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1 text-[12px] text-[#D4D4D8] outline-none"
            >
              <option value="ask">Padrão: Pedir aprovação</option>
              <option value="semi">Padrão: Semi-autônomo</option>
              <option value="auto">Padrão: Autônomo</option>
            </select>
          </div>
          <div className="divide-y divide-[#222630]">
            {PERM_LABELS.map((item) => (
              <div
                key={item.key}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div>
                  <div className="text-[13px] font-medium text-[#F4F4F5]">
                    {item.label}
                  </div>
                  <div className="text-[11.5px] text-[#71717A]">{item.desc}</div>
                </div>
                <select
                  value={form.permissions[item.key]}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      permissions: {
                        ...form.permissions,
                        [item.key]: e.target.value as "allow" | "ask" | "deny",
                      },
                    })
                  }
                  className="rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[12px] text-[#F4F4F5] outline-none"
                >
                  <option value="allow">Permitir</option>
                  <option value="ask">Pedir aprovação</option>
                  <option value="deny">Bloquear</option>
                </select>
              </div>
            ))}
          </div>
        </section>

        {/* Audit Log */}
        <section className="rounded-xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#222630] px-5 py-3.5 text-[14px] font-semibold text-[#F4F4F5]">
            <History className="h-4 w-4 text-[#71717A]" />
            <span>Registro de Auditoria</span>
          </div>
          <div className="max-h-72 overflow-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="border-b border-[#222630] bg-[#12151B] text-[10.5px] uppercase text-[#71717A]">
                <tr>
                  <th className="px-4 py-2 font-medium">Ação</th>
                  <th className="px-4 py-2 font-medium">Alvo</th>
                  <th className="px-4 py-2 font-medium">Origem</th>
                  <th className="px-4 py-2 font-medium">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]/60">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#161920]/60">
                    <td className="px-4 py-2 font-mono text-[11px] text-[#E4E4E7]">
                      {l.action}
                    </td>
                    <td className="px-4 py-2 text-[#A1A1AA]">{l.target || "—"}</td>
                    <td className="px-4 py-2 font-mono text-[10.5px] text-[#71717A]">
                      {l.actor}
                    </td>
                    <td className="px-4 py-2 text-[#71717A] truncate max-w-[300px]">
                      {l.details || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </form>
    </div>
  );
}
