"use client";

import { AppGlyph, KodaMark } from "@/components/KodaLogo";
import { useKoda } from "@/components/KodaProvider";
import {
  Blocks,
  Cable,
  Check,
  ChevronDown,
  FolderCode,
  Menu,
  MonitorDown,
  OctagonX,
  PanelRight,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Workflow,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Agente", icon: Sparkles },
  { href: "/files", label: "Arquivos", icon: FolderCode },
  { href: "/apps", label: "Programas", icon: Blocks },
  { href: "/macros", label: "Automações", icon: Workflow },
  { href: "/bridge", label: "Ponte do PC", icon: Cable },
  { href: "/desktop", label: "App Windows", icon: MonitorDown },
  { href: "/settings", label: "Configurações", icon: Settings },
];

function threadDotColor(status: string): string {
  switch (status) {
    case "running":
      return "bg-[#10B981] animate-pulse";
    case "awaiting_approval":
      return "bg-[#F59E0B]";
    case "failed":
    case "stopped":
      return "bg-[#EF4444]";
    case "completed":
      return "bg-[#52525B]";
    default:
      return "bg-[#3F3F46]";
  }
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    projects,
    activeProject,
    threads,
    onlineDevice,
    settings,
    pendingApprovals,
    inspectorOpen,
    setInspectorOpen,
    commandPaletteOpen,
    setCommandPaletteOpen,
    newProjectOpen,
    setNewProjectOpen,
    toasts,
    dismissToast,
    selectProject,
    createProject,
    deleteThread,
    stopAllRuns,
    toggleTts,
  } = useKoda();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [projMenuOpen, setProjMenuOpen] = useState(false);
  const projMenuRef = useRef<HTMLDivElement>(null);

  const [paletteQuery, setPaletteQuery] = useState("");
  const [npName, setNpName] = useState("");
  const [npDesc, setNpDesc] = useState("");
  const [npCategory, setNpCategory] = useState("game");
  const [npPath, setNpPath] = useState("");
  const [npSaving, setNpSaving] = useState(false);

  const hasActiveRuns = useMemo(
    () =>
      pendingApprovals > 0 ||
      threads.some((t) => t.status === "running" || t.status === "awaiting_approval"),
    [pendingApprovals, threads]
  );

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (projMenuRef.current && !projMenuRef.current.contains(e.target as Node)) {
        setProjMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const filteredPalette = useMemo(() => {
    const q = paletteQuery.trim().toLowerCase();
    const items: Array<{ id: string; group: string; label: string; run: () => void }> = [];
    items.push({
      id: "act_new_task",
      group: "Ações",
      label: "Nova tarefa no Agente",
      run: () => router.push("/?new=1"),
    });
    items.push({
      id: "act_new_proj",
      group: "Ações",
      label: "Criar novo projeto",
      run: () => setNewProjectOpen(true),
    });
    for (const nav of NAV_ITEMS) {
      items.push({
        id: `nav_${nav.href}`,
        group: "Navegação",
        label: `Ir para ${nav.label}`,
        run: () => router.push(nav.href),
      });
    }
    for (const p of projects) {
      items.push({
        id: `proj_${p.id}`,
        group: "Projetos",
        label: `Trocar para ${p.name}`,
        run: () => void selectProject(p.id),
      });
    }
    for (const t of threads.slice(0, 12)) {
      items.push({
        id: `thr_${t.id}`,
        group: "Tarefas",
        label: t.title,
        run: () => router.push(`/?thread=${encodeURIComponent(t.id)}`),
      });
    }
    if (!q) return items.slice(0, 10);
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q)
    );
  }, [paletteQuery, projects, router, selectProject, setNewProjectOpen, threads]);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!npName.trim() || npSaving) return;
    setNpSaving(true);
    const created = await createProject({
      name: npName.trim(),
      description: npDesc.trim(),
      category: npCategory,
      localPath: npPath.trim() || undefined,
    });
    setNpSaving(false);
    if (created) {
      setNpName("");
      setNpDesc("");
      setNpPath("");
      setNewProjectOpen(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F1115]">
      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            router.push(`/?new=${Date.now()}`);
          }}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-3 py-2 text-[13px] font-semibold text-[#042116] transition hover:bg-[#34D399] cursor-pointer"
        >
          <Plus className="h-4 w-4" strokeWidth={2.25} />
          <span>Nova Tarefa</span>
        </button>
      </div>

      <nav className="px-2 space-y-0.5" aria-label="Principal">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileNavOpen(false)}
              className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition whitespace-nowrap ${
                active
                  ? "bg-[#1E222B] text-[#F4F4F5] border border-[#2B3140]"
                  : "text-[#A1A1AA] hover:bg-[#161920] hover:text-[#F4F4F5] border border-transparent"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#10B981]" : "text-[#71717A]"
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.href === "/bridge" && (
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    onlineDevice ? "bg-[#10B981]" : "bg-[#F59E0B]"
                  }`}
                />
              )}
              {item.href === "/" && pendingApprovals > 0 && (
                <span className="rounded-full bg-[#F59E0B]/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#F59E0B] tabular-nums">
                  {pendingApprovals}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-5 flex min-h-0 flex-1 flex-col border-t border-[#222630] pt-3">
        <div className="px-4 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
          Tarefas Recentes
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
          {threads.length === 0 ? (
            <p className="px-2.5 py-3 text-[12px] text-[#71717A]">
              Nenhuma tarefa ainda. Fale ou digite um comando!
            </p>
          ) : (
            threads.map((t) => (
              <div
                key={t.id}
                className="group flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12.5px] text-[#A1A1AA] hover:bg-[#161920] hover:text-[#F4F4F5] transition"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    router.push(`/?thread=${encodeURIComponent(t.id)}`);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  title={t.title}
                >
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${threadDotColor(
                      t.status
                    )}`}
                  />
                  <span className="truncate">{t.title}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void deleteThread(t.id);
                  }}
                  className="hidden shrink-0 rounded p-1 text-[#71717A] hover:bg-[#262B36] hover:text-[#EF4444] group-hover:block cursor-pointer"
                  title="Excluir tarefa"
                  aria-label="Excluir tarefa"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="border-t border-[#222630] p-3">
        <Link
          href="/bridge"
          onClick={() => setMobileNavOpen(false)}
          className="block rounded-lg border border-[#222630] bg-[#161920] px-3 py-2 transition hover:border-[#3B4252]"
        >
          <div className="flex items-center justify-between text-[11px] font-medium">
            <span className="flex items-center gap-1.5 text-[#F4F4F5]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  onlineDevice ? "bg-[#10B981] animate-pulse" : "bg-[#F59E0B]"
                }`}
              />
              {onlineDevice ? "PC Conectado" : "Modo Sandbox"}
            </span>
            <span className="font-mono text-[10px] text-[#71717A]">
              {settings?.aiProvider === "builtin"
                ? "Koda v2"
                : settings?.aiProvider || "Koda v2"}
            </span>
          </div>
          <p className="mt-0.5 truncate font-mono text-[10.5px] text-[#71717A]">
            {onlineDevice
              ? `${onlineDevice.hostname} · ${onlineDevice.os}`
              : "Instalar ponte no notebook →"}
          </p>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#09090B] text-[#F4F4F5]">
      {/* Top Utility Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#222630] bg-[#0F1115] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-[#1E222B] hover:text-white lg:hidden cursor-pointer"
            aria-label="Abrir menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 pr-1 whitespace-nowrap"
          >
            <KodaMark className="h-6 w-6" />
            <span className="text-[14px] font-semibold tracking-[0.04em] text-[#F4F4F5]">
              KODA
            </span>
            <span className="hidden rounded border border-[#222630] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A] sm:inline-block">
              OS
            </span>
          </Link>

          <div className="hidden h-4 w-px bg-[#222630] sm:block" />

          {/* Project Switcher */}
          <div className="relative" ref={projMenuRef}>
            <button
              type="button"
              onClick={() => setProjMenuOpen((v) => !v)}
              className="flex h-8 max-w-[190px] items-center gap-2 rounded-lg border border-[#222630] bg-[#161920] px-2.5 text-[12.5px] font-medium text-[#F4F4F5] transition hover:border-[#3B4252] sm:max-w-[230px] cursor-pointer"
            >
              <AppGlyph
                iconKey={activeProject?.category || "code"}
                className="h-3.5 w-3.5 shrink-0 text-[#10B981]"
              />
              <span className="truncate">
                {activeProject?.name || "Carregando..."}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
            </button>

            {projMenuOpen && (
              <div className="absolute left-0 top-10 z-50 w-72 rounded-xl border border-[#2B3140] bg-[#161920] p-1.5 shadow-2xl">
                <div className="px-2.5 py-1 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                  Projetos do Workspace
                </div>
                <div className="max-h-60 overflow-y-auto space-y-0.5">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setProjMenuOpen(false);
                        void selectProject(p.id);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] hover:bg-[#1E222B] cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <AppGlyph
                          iconKey={p.category}
                          className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-[#F4F4F5]">
                            {p.name}
                          </span>
                          <span className="block font-mono text-[10px] text-[#71717A]">
                            {p.fileCount ?? 0} arquivo(s) · {p.category}
                          </span>
                        </span>
                      </span>
                      {p.id === activeProject?.id && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
                      )}
                    </button>
                  ))}
                </div>
                <div className="mt-1 border-t border-[#222630] pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProjMenuOpen(false);
                      setNewProjectOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-[#10B981] hover:bg-[#10B981]/10 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Novo projeto...</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Command Palette Trigger */}
          <button
            type="button"
            onClick={() => {
              setPaletteQuery("");
              setCommandPaletteOpen(true);
            }}
            className="hidden h-8 items-center gap-2 rounded-lg border border-[#222630] bg-[#09090B] px-2.5 text-[12px] text-[#71717A] transition hover:border-[#3B4252] hover:text-[#A1A1AA] md:flex whitespace-nowrap cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
            <span>Buscar comandos...</span>
            <kbd className="ml-2 rounded border border-[#222630] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Telemetry readout */}
          <div className="hidden items-center gap-3 rounded-lg border border-[#222630] bg-[#09090B] px-2.5 py-1 font-mono text-[11px] text-[#A1A1AA] tabular-nums xl:flex whitespace-nowrap">
            <span>
              CPU{" "}
              <strong className="font-medium text-[#F4F4F5]">
                {onlineDevice ? `${onlineDevice.cpuPercent}%` : "—"}
              </strong>
            </span>
            <span className="text-[#262B36]">|</span>
            <span>
              RAM{" "}
              <strong className="font-medium text-[#F4F4F5]">
                {onlineDevice ? `${onlineDevice.ramPercent}%` : "—"}
              </strong>
            </span>
          </div>

          {/* Bridge Status Pill */}
          <Link
            href="/bridge"
            className={`hidden h-8 items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-medium transition sm:flex whitespace-nowrap shrink-0 ${
              onlineDevice
                ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#34D399] hover:bg-[#10B981]/15"
                : "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FBBF24] hover:bg-[#F59E0B]/15"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                onlineDevice ? "bg-[#10B981] animate-pulse" : "bg-[#F59E0B]"
              }`}
            />
            <span>{onlineDevice ? "Ponte Online" : "Conectar PC"}</span>
          </Link>

          {/* TTS Reply Toggle */}
          <button
            type="button"
            onClick={() => void toggleTts()}
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
              settings?.voiceTtsReply
                ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#34D399]"
                : "border-[#222630] bg-[#161920] text-[#71717A] hover:text-[#F4F4F5]"
            }`}
            title={
              settings?.voiceTtsReply
                ? "KODA responde falando (clique para silenciar)"
                : "Ativar resposta falada (TTS pt-BR)"
            }
            aria-label="Alternar resposta por voz"
          >
            {settings?.voiceTtsReply ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Emergency Kill Switch */}
          <button
            type="button"
            onClick={() => void stopAllRuns()}
            className={`flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition whitespace-nowrap cursor-pointer ${
              hasActiveRuns
                ? "border-[#EF4444]/60 bg-[#EF4444]/15 text-[#FCA5A5] hover:bg-[#EF4444]/25"
                : "border-[#222630] bg-[#161920] text-[#A1A1AA] hover:border-[#EF4444]/40 hover:text-[#FCA5A5]"
            }`}
            title="Parada de Emergência — interrompe imediatamente todas as ações pendentes ou em execução"
          >
            <OctagonX className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Parar</span>
          </button>

          {/* Toggle Inspector on Agent route */}
          {pathname === "/" && (
            <button
              type="button"
              onClick={() => setInspectorOpen((v) => !v)}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition cursor-pointer ${
                inspectorOpen
                  ? "border-[#3B4252] bg-[#1E222B] text-[#F4F4F5]"
                  : "border-[#222630] bg-[#161920] text-[#71717A] hover:text-[#F4F4F5]"
              }`}
              title={inspectorOpen ? "Ocultar inspetor" : "Mostrar inspetor"}
              aria-label="Alternar painel inspetor"
            >
              <PanelRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Main Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Desktop Left Rail */}
        <aside className="hidden w-[244px] shrink-0 border-r border-[#222630] lg:block">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside className="relative z-50 h-full w-[264px] border-r border-[#222630] bg-[#0F1115]">
              {sidebarContent}
            </aside>
          </div>
        )}

        <main className="flex min-w-0 flex-1 overflow-hidden bg-[#09090B]">
          {children}
        </main>
      </div>

      {/* Command Palette Modal */}
      {commandPaletteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-4 pt-20 backdrop-blur-xs"
          onClick={() => setCommandPaletteOpen(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#2B3140] bg-[#161920] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 border-b border-[#222630] px-4 py-3">
              <Search className="h-4 w-4 text-[#71717A]" />
              <input
                autoFocus
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
                placeholder="Digite um comando, página, projeto ou tarefa..."
                className="flex-1 bg-transparent text-[13.5px] text-[#F4F4F5] placeholder-[#71717A] outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(false)}
                className="rounded p-1 text-[#71717A] hover:bg-[#1E222B] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {filteredPalette.length === 0 ? (
                <p className="px-3 py-6 text-center text-[12.5px] text-[#71717A]">
                  Nenhum resultado encontrado.
                </p>
              ) : (
                filteredPalette.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setCommandPaletteOpen(false);
                      item.run();
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] text-[#E4E4E7] hover:bg-[#1E222B] cursor-pointer"
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="ml-3 shrink-0 rounded border border-[#262B36] bg-[#0F1115] px-1.5 py-0.5 text-[10px] text-[#71717A]">
                      {item.group}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* New Project Modal */}
      {newProjectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 px-4 backdrop-blur-xs"
          onClick={() => setNewProjectOpen(false)}
        >
          <form
            onSubmit={handleCreateProject}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#2B3140] bg-[#161920] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                Novo Projeto
              </h2>
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                className="rounded p-1 text-[#71717A] hover:bg-[#1E222B] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#A1A1AA]">
                  Nome do projeto
                </label>
                <input
                  required
                  value={npName}
                  onChange={(e) => setNpName(e.target.value)}
                  placeholder="Ex: RPG-Medieval-Roblox"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-[#F4F4F5] placeholder-[#52525B] outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#A1A1AA]">
                  Tipo principal
                </label>
                <select
                  value={npCategory}
                  onChange={(e) => setNpCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-[#F4F4F5] outline-none focus:border-[#10B981]"
                >
                  <option value="blender">Blender 3D</option>
                  <option value="roblox">Roblox Studio</option>
                  <option value="game">Jogo (HTML5 / Godot / Unity)</option>
                  <option value="code">Código / Software</option>
                  <option value="system">Automação do PC</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#A1A1AA]">
                  Descrição curta
                </label>
                <input
                  value={npDesc}
                  onChange={(e) => setNpDesc(e.target.value)}
                  placeholder="O que você vai criar aqui?"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 text-[13px] text-[#F4F4F5] placeholder-[#52525B] outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#A1A1AA]">
                  Pasta no notebook (opcional)
                </label>
                <input
                  value={npPath}
                  onChange={(e) => setNpPath(e.target.value)}
                  placeholder="C:\Users\MeuPC\KodaProjetos\MeuJogo"
                  className="w-full rounded-lg border border-[#262B36] bg-[#0F1115] px-3 py-2 font-mono text-[12px] text-[#F4F4F5] placeholder-[#52525B] outline-none focus:border-[#10B981]"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                className="rounded-lg border border-[#262B36] px-3.5 py-2 text-[12.5px] font-medium text-[#A1A1AA] hover:bg-[#1E222B] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={npSaving}
                className="rounded-lg bg-[#10B981] px-4 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:opacity-60 cursor-pointer"
              >
                {npSaving ? "Criando..." : "Criar Projeto"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Toast Stack */}
      <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-medium shadow-xl backdrop-blur-md ${
              t.tone === "success"
                ? "border-[#10B981]/40 bg-[#0F1D17]/95 text-[#A7F3D0]"
                : t.tone === "warn"
                ? "border-[#F59E0B]/40 bg-[#1F180D]/95 text-[#FDE68A]"
                : t.tone === "error"
                ? "border-[#EF4444]/40 bg-[#221112]/95 text-[#FECACA]"
                : "border-[#2B3140] bg-[#161920]/95 text-[#F4F4F5]"
            }`}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="opacity-60 hover:opacity-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
