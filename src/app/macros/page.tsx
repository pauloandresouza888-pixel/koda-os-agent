"use client";

import { useKoda } from "@/components/KodaProvider";
import type { MacroDTO } from "@/lib/types";
import { Mic, Play, Plus, Star, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export default function MacrosPage() {
  const { notify, launchPromptAsNewThread } = useKoda();
  const [macros, setMacros] = useState<MacroDTO[]>([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [trigger, setTrigger] = useState("");
  const [desc, setDesc] = useState("");
  const [promptTemplate, setPromptTemplate] = useState("");
  const [category, setCategory] = useState("gamedev");
  const [stepsText, setStepsText] = useState("");
  const [saving, setSaving] = useState(false);

  const loadMacros = useCallback(async () => {
    const res = await fetch("/api/macros", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setMacros(data.macros ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/macros", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setMacros(data.macros ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleRun(m: MacroDTO) {
    await fetch(`/api/macros/${encodeURIComponent(m.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ incrementRun: true }),
    });
    await launchPromptAsNewThread(m.promptTemplate, {
      targetApp: m.targetApp,
      inputSource: "macro",
    });
  }

  async function handleFavorite(m: MacroDTO) {
    await fetch(`/api/macros/${encodeURIComponent(m.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isFavorite: !m.isFavorite }),
    });
    await loadMacros();
  }

  async function handleDelete(m: MacroDTO) {
    const res = await fetch(`/api/macros/${encodeURIComponent(m.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadMacros();
      notify(`Automação removida: ${m.name}`, "info");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !trigger.trim() || !promptTemplate.trim() || saving) return;
    setSaving(true);
    const stepsPreview = stepsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/macros", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        voiceTrigger: trigger.trim(),
        description: desc.trim() || "Automação personalizada.",
        category,
        promptTemplate: promptTemplate.trim(),
        stepsPreview,
      }),
    });
    setSaving(false);
    if (!res.ok) {
      notify("Erro ao criar automação.", "error");
      return;
    }
    setName("");
    setTrigger("");
    setDesc("");
    setPromptTemplate("");
    setStepsText("");
    setModalOpen(false);
    await loadMacros();
    notify("Nova automação salva!", "success");
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090B] px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Automações & Comandos de Voz
            </h1>
            <p className="mt-1 text-[13px] text-[#A1A1AA]">
              Fluxos reutilizáveis com várias etapas. Clique em executar ou fale a frase de
              ativação no Agente.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Nova Automação</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {macros.map((m) => (
            <div
              key={m.id}
              className="flex flex-col rounded-xl border border-[#222630] bg-[#0F1115] p-4 transition hover:border-[#3B4252]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#34D399]">
                    <Mic className="h-3 w-3" />
                    <span>&ldquo;{m.voiceTrigger}&rdquo;</span>
                  </div>
                  <h2 className="mt-2 text-[15px] font-semibold text-[#F4F4F5]">
                    {m.name}
                  </h2>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleFavorite(m)}
                    className={`rounded p-1.5 hover:bg-[#1E222B] cursor-pointer ${
                      m.isFavorite ? "text-[#F59E0B]" : "text-[#52525B]"
                    }`}
                  >
                    <Star
                      className="h-3.5 w-3.5"
                      fill={m.isFavorite ? "currentColor" : "none"}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="rounded p-1.5 text-[#52525B] hover:bg-[#1E222B] hover:text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#A1A1AA]">
                {m.description}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {m.stepsPreview.map((s, i) => (
                  <span
                    key={i}
                    className="rounded-md border border-[#222630] bg-[#161920] px-2 py-1 text-[11px] text-[#D4D4D8]"
                  >
                    {i + 1}. {s}
                  </span>
                ))}
              </div>

              <div className="mt-auto flex items-center justify-between border-t border-[#222630]/60 pt-4">
                <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                  {m.runCount} execução(ões) · {m.category}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRun(m)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#161920] border border-[#2B3140] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] hover:border-[#10B981]/50 hover:text-[#34D399] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Executar Agora</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={handleCreate}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#2B3140] bg-[#161920] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                Nova Automação
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-[#71717A] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">Nome</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Modo Gravar Devlog"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Frase de voz (gatilho)
                </label>
                <input
                  required
                  value={trigger}
                  onChange={(e) => setTrigger(e.target.value)}
                  placeholder="Ex: começar a gravar devlog"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Categoria
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none"
                >
                  <option value="gamedev">Jogos</option>
                  <option value="3d">Blender 3D</option>
                  <option value="roblox">Roblox Studio</option>
                  <option value="produtividade">Produtividade</option>
                  <option value="sistema">Sistema</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Descrição curta
                </label>
                <input
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="O que essa automação faz?"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Comando enviado ao KODA
                </label>
                <textarea
                  required
                  rows={3}
                  value={promptTemplate}
                  onChange={(e) => setPromptTemplate(e.target.value)}
                  placeholder="Ex: Abra o OBS Studio, o Blender e o VS Code e liste os arquivos do projeto."
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Resumo das etapas (1 por linha)
                </label>
                <textarea
                  rows={2}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  placeholder={"Abrir OBS Studio\nAbrir Blender"}
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#262B36] px-3.5 py-2 text-[12.5px] text-[#A1A1AA] hover:bg-[#1E222B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#10B981] px-4 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
              >
                {saving ? "Salvando..." : "Salvar Automação"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
