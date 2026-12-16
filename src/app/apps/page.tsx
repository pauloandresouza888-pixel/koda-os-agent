"use client";

import { AppGlyph } from "@/components/KodaLogo";
import { useKoda } from "@/components/KodaProvider";
import type { ManagedAppDTO } from "@/lib/types";
import { ArrowUpRight, Pin, Play, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

const CATEGORIES = [
  { id: "all", label: "Todos" },
  { id: "3d", label: "3D" },
  { id: "gamedev", label: "Jogos" },
  { id: "code", label: "Código" },
  { id: "system", label: "Sistema" },
  { id: "media", label: "Mídia" },
  { id: "custom", label: "Meus Apps" },
];

export default function AppsPage() {
  const { onlineDevice, notify, launchPromptAsNewThread } = useKoda();
  const [apps, setApps] = useState<ManagedAppDTO[]>([]);
  const [category, setCategory] = useState("all");
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [cat, setCat] = useState("custom");
  const [exeWin, setExeWin] = useState("");
  const [exeMac, setExeMac] = useState("");
  const [capability, setCapability] = useState("Abertura + automação GUI");
  const [saving, setSaving] = useState(false);

  const loadApps = useCallback(async () => {
    const res = await fetch("/api/apps", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setApps(data.apps ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/apps", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setApps(data.apps ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (category === "all") return apps;
    return apps.filter((a) => a.category === category);
  }, [apps, category]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !desc.trim() || saving) return;
    setSaving(true);
    const res = await fetch("/api/apps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        description: desc.trim(),
        category: cat,
        executableWindows: exeWin.trim() || null,
        executableMac: exeMac.trim() || null,
        bridgeCapability: capability.trim() || "Abertura + GUI",
      }),
    });
    setSaving(false);
    if (!res.ok) {
      notify("Erro ao adicionar programa.", "error");
      return;
    }
    setName("");
    setDesc("");
    setExeWin("");
    setExeMac("");
    setModalOpen(false);
    await loadApps();
    notify("Programa adicionado ao catálogo do KODA.", "success");
  }

  async function handleTogglePin(app: ManagedAppDTO) {
    await fetch(`/api/apps/${encodeURIComponent(app.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPinned: !app.isPinned }),
    });
    await loadApps();
  }

  async function handleDelete(app: ManagedAppDTO) {
    const res = await fetch(`/api/apps/${encodeURIComponent(app.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadApps();
      notify(`Removido: ${app.name}`, "info");
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090B] px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Programas do PC
            </h1>
            <p className="mt-1 text-[13px] text-[#A1A1AA]">
              Apps que o KODA pode abrir, automatizar e integrar por voz no seu notebook.
              Adicione qualquer executável extra.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Adicionar Programa</span>
          </button>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`rounded-full border px-3 py-1 text-[12px] font-medium transition cursor-pointer ${
                category === c.id
                  ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#34D399]"
                  : "border-[#222630] bg-[#0F1115] text-[#A1A1AA] hover:border-[#3B4252] hover:text-white"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* App Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((app) => (
            <div
              key={app.id}
              className="flex flex-col rounded-xl border border-[#222630] bg-[#0F1115] p-4 transition hover:border-[#3B4252]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#262B36] bg-[#161920]">
                    <AppGlyph
                      iconKey={app.iconKey}
                      className="h-5 w-5"
                      color={app.accentColor}
                    />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate text-[14px] font-semibold text-[#F4F4F5]">
                      {app.name}
                    </h2>
                    <span className="flex items-center gap-1.5 text-[11px] text-[#71717A]">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          app.isInstalled
                            ? "bg-[#10B981]"
                            : onlineDevice
                            ? "bg-[#52525B]"
                            : "bg-[#F59E0B]"
                        }`}
                      />
                      {app.isInstalled
                        ? "Detectado no PC"
                        : onlineDevice
                        ? "Não detectado"
                        : "Aguardando Ponte"}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(app)}
                    className={`rounded p-1.5 hover:bg-[#1E222B] cursor-pointer ${
                      app.isPinned ? "text-[#10B981]" : "text-[#52525B]"
                    }`}
                    title="Fixar"
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  {app.category === "custom" && (
                    <button
                      type="button"
                      onClick={() => void handleDelete(app)}
                      className="rounded p-1.5 text-[#52525B] hover:bg-[#1E222B] hover:text-[#EF4444] cursor-pointer"
                      title="Remover"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <p className="mt-3 text-[12.5px] leading-relaxed text-[#A1A1AA]">
                {app.description}
              </p>

              <div className="mt-3 rounded-lg border border-[#222630] bg-[#161920] px-2.5 py-1.5 font-mono text-[10.5px] text-[#D4D4D8]">
                {app.bridgeCapability}
              </div>

              {app.quickPrompts.length > 0 && (
                <div className="mt-3 space-y-1">
                  {app.quickPrompts.slice(0, 2).map((qp, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        void launchPromptAsNewThread(qp, {
                          targetApp:
                            app.slug === "roblox-studio" ? "roblox" : app.slug,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-transparent bg-[#12151B] px-2.5 py-1.5 text-left text-[11.5px] text-[#A1A1AA] hover:border-[#262B36] hover:text-[#F4F4F5] cursor-pointer"
                    >
                      <span className="truncate">{qp}</span>
                      <ArrowUpRight className="h-3 w-3 shrink-0 text-[#52525B]" />
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-auto pt-4">
                <button
                  type="button"
                  onClick={() =>
                    void launchPromptAsNewThread(`Abrir ${app.name}`, {
                      targetApp: app.slug === "roblox-studio" ? "roblox" : app.slug,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] py-2 text-[12px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 text-[#10B981]" />
                  <span>Abrir {app.name}</span>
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
            onSubmit={handleAdd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#2B3140] bg-[#161920] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                Adicionar Programa do PC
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
                  placeholder="Ex: Unreal Engine, FL Studio, Photoshop"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Descrição
                </label>
                <input
                  required
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Como o KODA deve usar este programa?"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Categoria
                </label>
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-white outline-none"
                >
                  <option value="custom">Meu App</option>
                  <option value="3d">3D</option>
                  <option value="gamedev">Jogos</option>
                  <option value="code">Código</option>
                  <option value="media">Mídia / Áudio</option>
                  <option value="system">Sistema</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Caminho do executável (Windows)
                </label>
                <input
                  value={exeWin}
                  onChange={(e) => setExeWin(e.target.value)}
                  placeholder="C:\Program Files\...\app.exe"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Caminho (macOS/Linux — opcional)
                </label>
                <input
                  value={exeMac}
                  onChange={(e) => setExeMac(e.target.value)}
                  placeholder="/Applications/App.app"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 font-mono text-[12px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[#A1A1AA]">
                  Capacidade de integração
                </label>
                <input
                  value={capability}
                  onChange={(e) => setCapability(e.target.value)}
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#10B981]"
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
                {saving ? "Salvando..." : "Adicionar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
