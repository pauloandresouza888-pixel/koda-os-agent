"use client";

import type {
  AppSettingsDTO,
  BridgeDeviceDTO,
  ProjectDTO,
  ThreadDTO,
} from "@/lib/types";
import { useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type InspectorTab = "preview" | "code" | "terminal" | "files";

export type ToastItem = {
  id: string;
  message: string;
  tone: "info" | "success" | "warn" | "error";
};

type KodaContextValue = {
  projects: ProjectDTO[];
  activeProject: ProjectDTO | null;
  threads: ThreadDTO[];
  devices: BridgeDeviceDTO[];
  onlineDevice: BridgeDeviceDTO | null;
  settings: AppSettingsDTO | null;
  pendingApprovals: number;
  loading: boolean;
  inspectorOpen: boolean;
  setInspectorOpen: (v: boolean | ((p: boolean) => boolean)) => void;
  inspectorTab: InspectorTab;
  setInspectorTab: (t: InspectorTab) => void;
  selectedFilePath: string | null;
  setSelectedFilePath: (p: string | null) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  newProjectOpen: boolean;
  setNewProjectOpen: (v: boolean) => void;
  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem["tone"]) => void;
  dismissToast: (id: string) => void;
  refreshBootstrap: () => Promise<void>;
  selectProject: (projectId: string) => Promise<void>;
  createProject: (data: {
    name: string;
    description: string;
    category: string;
    localPath?: string;
  }) => Promise<ProjectDTO | null>;
  deleteThread: (threadId: string) => Promise<void>;
  stopAllRuns: () => Promise<void>;
  toggleTts: () => Promise<void>;
  speak: (text: string) => void;
  launchPromptAsNewThread: (
    prompt: string,
    opts?: {
      projectId?: string;
      targetApp?: string;
      inputSource?: "text" | "voice" | "macro";
      autonomyMode?: "ask" | "semi" | "auto";
    }
  ) => Promise<string | null>;
};

const KodaContext = createContext<KodaContextValue | null>(null);

export function KodaProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [threads, setThreads] = useState<ThreadDTO[]>([]);
  const [devices, setDevices] = useState<BridgeDeviceDTO[]>([]);
  const [settings, setSettings] = useState<AppSettingsDTO | null>(null);
  const [pendingApprovals, setPendingApprovals] = useState(0);
  const [loading, setLoading] = useState(true);

  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("preview");
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, tone: ToastItem["tone"] = "info") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
      setTimeout(() => dismissToast(id), 4200);
    },
    [dismissToast]
  );

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setProjects(data.projects ?? []);
      setThreads(data.threads ?? []);
      setDevices(data.devices ?? []);
      setSettings(data.settings ?? null);
      setPendingApprovals(Number(data.pendingApprovals ?? 0));
    } catch {
      // Keep previous state on transient network failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void refreshBootstrap();
    }, 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshBootstrap();
      }
    }, 8000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refreshBootstrap]);

  // Global keyboard shortcuts (Cmd/Ctrl+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeProject = useMemo(
    () => projects.find((p) => p.isActive) ?? projects[0] ?? null,
    [projects]
  );

  const onlineDevice = useMemo(
    () => devices.find((d) => d.isOnline) ?? null,
    [devices]
  );

  const selectProject = useCallback(
    async (projectId: string) => {
      const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });
      if (!res.ok) {
        notify("Não foi possível trocar de projeto.", "error");
        return;
      }
      setSelectedFilePath(null);
      await refreshBootstrap();
      const chosen = projects.find((p) => p.id === projectId);
      if (chosen) notify(`Projeto ativo: ${chosen.name}`, "info");
    },
    [notify, projects, refreshBootstrap]
  );

  const createProject = useCallback(
    async (data: {
      name: string;
      description: string;
      category: string;
      localPath?: string;
    }) => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        notify(err.error || "Erro ao criar projeto.", "error");
        return null;
      }
      const { project } = await res.json();
      await fetch(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: true }),
      });
      await refreshBootstrap();
      notify(`Projeto "${project.name}" criado.`, "success");
      return project as ProjectDTO;
    },
    [notify, refreshBootstrap]
  );

  const deleteThread = useCallback(
    async (threadId: string) => {
      const res = await fetch(`/api/threads/${encodeURIComponent(threadId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        notify("Erro ao excluir tarefa.", "error");
        return;
      }
      setThreads((prev) => prev.filter((t) => t.id !== threadId));
      notify("Tarefa removida.", "info");
    },
    [notify]
  );

  const stopAllRuns = useCallback(async () => {
    const res = await fetch("/api/runs/stop-all", { method: "POST" });
    if (!res.ok) {
      notify("Falha ao acionar parada de emergência.", "error");
      return;
    }
    const data = await res.json();
    await refreshBootstrap();
    window.dispatchEvent(new CustomEvent("koda:runs-stopped"));
    notify(
      data.stoppedCount > 0
        ? `Parada de emergência: ${data.stoppedCount} execução(ões) interrompida(s).`
        : "Nenhuma execução ativa no momento.",
      data.stoppedCount > 0 ? "warn" : "info"
    );
  }, [notify, refreshBootstrap]);

  const toggleTts = useCallback(async () => {
    const next = !(settings?.voiceTtsReply ?? false);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voiceTtsReply: next }),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
      notify(
        next ? "Resposta falada do KODA ativada." : "Resposta falada silenciada.",
        "info"
      );
      if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [notify, settings?.voiceTtsReply]);

  const speak = useCallback(
    (text: string) => {
      if (!settings?.voiceTtsReply) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      try {
        window.speechSynthesis.cancel();
        const plain = text
          .replace(/```[\s\S]*?```/g, "")
          .replace(/[*_`#>-]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 320);
        if (!plain) return;
        const utter = new SpeechSynthesisUtterance(plain);
        utter.lang = settings.voiceLanguage || "pt-BR";
        utter.rate = 1.05;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore TTS playback errors
      }
    },
    [settings]
  );

  const launchPromptAsNewThread = useCallback(
    async (
      prompt: string,
      opts?: {
        projectId?: string;
        targetApp?: string;
        inputSource?: "text" | "voice" | "macro";
        autonomyMode?: "ask" | "semi" | "auto";
      }
    ) => {
      const pid = opts?.projectId || activeProject?.id;
      if (!pid) {
        notify("Selecione ou crie um projeto primeiro.", "warn");
        return null;
      }
      const res = await fetch("/api/threads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: pid,
          prompt,
          targetApp: opts?.targetApp ?? "auto",
          inputSource: opts?.inputSource ?? "text",
          autonomyMode:
            opts?.autonomyMode ??
            (settings?.defaultAutonomy as "ask" | "semi" | "auto") ??
            "ask",
        }),
      });
      if (!res.ok) {
        notify("Erro ao iniciar tarefa no KODA.", "error");
        return null;
      }
      const detail = await res.json();
      await refreshBootstrap();
      const tid = detail?.thread?.id as string | undefined;
      if (tid) {
        router.push(`/?thread=${encodeURIComponent(tid)}`);
        return tid;
      }
      return null;
    },
    [activeProject?.id, notify, refreshBootstrap, router, settings?.defaultAutonomy]
  );

  const value = useMemo<KodaContextValue>(
    () => ({
      projects,
      activeProject,
      threads,
      devices,
      onlineDevice,
      settings,
      pendingApprovals,
      loading,
      inspectorOpen,
      setInspectorOpen,
      inspectorTab,
      setInspectorTab,
      selectedFilePath,
      setSelectedFilePath,
      commandPaletteOpen,
      setCommandPaletteOpen,
      newProjectOpen,
      setNewProjectOpen,
      toasts,
      notify,
      dismissToast,
      refreshBootstrap,
      selectProject,
      createProject,
      deleteThread,
      stopAllRuns,
      toggleTts,
      speak,
      launchPromptAsNewThread,
    }),
    [
      activeProject,
      commandPaletteOpen,
      createProject,
      deleteThread,
      devices,
      dismissToast,
      inspectorOpen,
      inspectorTab,
      launchPromptAsNewThread,
      loading,
      newProjectOpen,
      notify,
      onlineDevice,
      pendingApprovals,
      projects,
      refreshBootstrap,
      selectedFilePath,
      selectProject,
      settings,
      speak,
      stopAllRuns,
      threads,
      toasts,
      toggleTts,
    ]
  );

  return <KodaContext.Provider value={value}>{children}</KodaContext.Provider>;
}

export function useKoda() {
  const ctx = useContext(KodaContext);
  if (!ctx) throw new Error("useKoda precisa estar dentro de KodaProvider");
  return ctx;
}
