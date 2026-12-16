"use client";

import { useKoda } from "@/components/KodaProvider";
import {
  copyTextToClipboard,
  isEmbeddedFrame,
  triggerBlobDownload,
} from "@/lib/download";
import type { BridgeDeviceDTO } from "@/lib/types";
import {
  Archive,
  Cable,
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  GitBranch,
  Info,
  Laptop,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type RecentJob = {
  id: string;
  toolName: string;
  category: string;
  title: string;
  status: string;
  riskLevel: string;
  durationMs: number | null;
  createdAt: string;
};

type BundleFileKey =
  | "python"
  | "app"
  | "win"
  | "unix"
  | "roblox"
  | "requirements"
  | "readme";

type BundleFile = {
  key: BundleFileKey;
  filename: string;
  language: string;
  description: string;
  content: string;
};

type BundlePayload = {
  serverUrl: string;
  deviceId: string | null;
  deviceName: string;
  files: BundleFile[];
  offlinePs1?: string;
};

const FILE_SAVE_HINTS: Record<BundleFileKey, string> = {
  python: "Salve como koda_bridge.py (ex: em C:\\Koda\\koda_bridge.py)",
  app: "Salve como KODA-App.bat e dê duplo clique para abrir o KODA como app no Windows",
  win: "Salve como instalar-koda.bat na mesma pasta do koda_bridge.py e dê duplo clique",
  unix: "Salve como instalar-koda.sh e rode: chmod +x instalar-koda.sh && ./instalar-koda.sh",
  roblox: "Salve em %LOCALAPPDATA%\\Roblox\\Plugins\\KodaSync.lua (Windows)",
  requirements: "Salve como requirements.txt e rode: pip install -r requirements.txt",
  readme: "Guia rápido de instalação",
};

export default function BridgePage() {
  const { notify, refreshBootstrap, launchPromptAsNewThread } = useKoda();
  const [devices, setDevices] = useState<BridgeDeviceDTO[]>([]);
  const [jobs, setJobs] = useState<RecentJob[]>([]);
  const [revealedTokens, setRevealedTokens] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  // Download & embedded preview handling
  const [embedded, setEmbedded] = useState(false);
  const [protectedPreview, setProtectedPreview] = useState(false);
  const [clientOrigin, setClientOrigin] = useState("");
  const [bundle, setBundle] = useState<BundlePayload | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [osTab, setOsTab] = useState<"windows" | "unix">("windows");

  // Modal de Download & Código (fallback garantido quando iframe bloqueia download)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<BundleFileKey | "command">("python");
  const [modalDownloadedName, setModalDownloadedName] = useState<string | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const codeTextareaRef = useRef<HTMLTextAreaElement>(null);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/bridge/devices", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setDevices(data.devices ?? []);
    setJobs(data.recentJobs ?? []);
  }, []);

  useEffect(() => {
    const envTimer = setTimeout(() => {
      const host = window.location.hostname.toLowerCase();
      setEmbedded(isEmbeddedFrame());
      setProtectedPreview(host.endsWith(".e2b.app") || host.endsWith(".e2b.dev"));
      setClientOrigin(window.location.origin);
    }, 0);

    let active = true;
    fetch("/api/bridge/devices", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) {
          setDevices(data.devices ?? []);
          setJobs(data.recentJobs ?? []);
        }
      })
      .catch(() => {});
    const timer = setInterval(() => void loadData(), 5000);
    return () => {
      active = false;
      clearTimeout(envTimer);
      clearInterval(timer);
    };
  }, [loadData]);

  const primary = devices[0];
  const online = devices.find((d) => d.isOnline);
  const primaryId = primary?.id ?? "";

  const buildDownloadUrl = useCallback(
    (file: BundleFileKey | "zip" | "all", opts?: { inline?: boolean }) => {
      const params = new URLSearchParams();
      params.set("file", file);
      if (primaryId) params.set("deviceId", primaryId);
      if (clientOrigin) params.set("origin", clientOrigin);
      if (opts?.inline) params.set("inline", "1");
      return `/api/bridge/download?${params.toString()}`;
    },
    [clientOrigin, primaryId]
  );

  const ensureBundle = useCallback(
    async (force = false): Promise<BundlePayload | null> => {
      if (bundle && !force && (!primaryId || bundle.deviceId === primaryId)) {
        return bundle;
      }
      const res = await fetch(buildDownloadUrl("all"), { cache: "no-store" });
      if (!res.ok) return null;
      const data = (await res.json()) as BundlePayload;
      setBundle(data);
      return data;
    },
    [buildDownloadUrl, bundle, primaryId]
  );

  async function flashCopy(key: string, text: string, label: string) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      notify(`${label} copiado!`, "success");
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    } else {
      notify("Use Ctrl+C para copiar o texto selecionado.", "warn");
    }
  }

  async function handleDownload(file: BundleFileKey | "zip") {
    if (downloadingKey) return;
    setDownloadingKey(file);
    try {
      if (embedded) {
        setModalDownloadedName(
          file === "zip" ? "koda-ponte-local.zip" : file
        );
        setModalTab(file === "zip" ? "command" : file);
        setModalOpen(true);
        setModalLoading(true);
        const data = await ensureBundle();
        setModalLoading(false);
        if (file !== "zip") {
          const entry = data?.files.find((f) => f.key === file);
          if (entry) {
            setModalDownloadedName(entry.filename);
            triggerBlobDownload(
              entry.content,
              entry.filename,
              "application/octet-stream"
            );
          }
        }
        notify(
          "A prévia bloqueia downloads diretos. Use o comando de copiar, o código ou publique no GitHub.",
          "warn"
        );
        return;
      }

      if (file === "zip") {
        const res = await fetch(buildDownloadUrl("zip"), { cache: "no-store" });
        if (!res.ok) {
          notify("Não foi possível gerar o pacote ZIP.", "error");
          return;
        }
        const blob = await res.blob();
        triggerBlobDownload(blob, "koda-ponte-local.zip", "application/zip");
        notify("Download iniciado: koda-ponte-local.zip", "success");
        return;
      }

      const data = await ensureBundle();
      const entry = data?.files.find((f) => f.key === file);
      if (!entry) {
        notify("Não foi possível carregar o arquivo.", "error");
        return;
      }

      triggerBlobDownload(
        entry.content,
        entry.filename,
        "application/octet-stream"
      );
      notify(`Download iniciado: ${entry.filename}`, "success");
    } catch {
      notify("Erro de conexão ao preparar o download.", "error");
    } finally {
      setDownloadingKey(null);
    }
  }

  async function handleOpenViewer(tab: BundleFileKey | "command") {
    setModalDownloadedName(null);
    setModalTab(tab);
    setModalOpen(true);
    if (!bundle) {
      setModalLoading(true);
      await ensureBundle();
      setModalLoading(false);
    }
  }

  function handleSelectAllCode() {
    const el = codeTextareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
    el.setSelectionRange(0, el.value.length);
    notify("Código selecionado! Aperte Ctrl+C para copiar.", "info");
  }

  const baseServerUrl = protectedPreview
    ? "http://127.0.0.1:3000"
    : clientOrigin || bundle?.serverUrl || "http://127.0.0.1:3000";
  const deviceQuery = primaryId ? `&deviceId=${encodeURIComponent(primaryId)}` : "";

  const windowsOneLiner = useMemo(() => {
    const u = baseServerUrl || "https://SEU-PAINEL-KODA";
    return `$u="${u}"; mkdir "$HOME\\Koda" -Force >$null; cd "$HOME\\Koda"; iwr -UseBasicParsing "$u/api/bridge/download?file=python&inline=1${deviceQuery}" -OutFile koda_bridge.py; iwr -UseBasicParsing "$u/api/bridge/download?file=win&inline=1" -OutFile instalar-koda.bat; iwr -UseBasicParsing "$u/api/bridge/download?file=roblox&inline=1" -OutFile KodaSync.lua; .\\instalar-koda.bat`;
  }, [baseServerUrl, deviceQuery]);

  const unixOneLiner = useMemo(() => {
    const u = baseServerUrl || "https://SEU-PAINEL-KODA";
    return `u="${u}" && mkdir -p ~/Koda && cd ~/Koda && curl -fsSL "$u/api/bridge/download?file=python&inline=1${deviceQuery}" -o koda_bridge.py && curl -fsSL "$u/api/bridge/download?file=unix&inline=1" -o instalar-koda.sh && chmod +x instalar-koda.sh && ./instalar-koda.sh`;
  }, [baseServerUrl, deviceQuery]);

  const activeModalFile = useMemo(
    () =>
      modalTab === "command"
        ? null
        : bundle?.files.find((f) => f.key === modalTab) ?? null,
    [bundle?.files, modalTab]
  );

  async function handleReveal(id: string) {
    const res = await fetch(`/api/bridge/devices/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revealToken: true }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.token) {
      setRevealedTokens((prev) => ({ ...prev, [id]: data.token }));
    }
  }

  async function handleRotate(id: string) {
    const res = await fetch(`/api/bridge/devices/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rotateToken: true }),
    });
    if (!res.ok) return;
    const data = await res.json();
    if (data.token) setRevealedTokens((prev) => ({ ...prev, [id]: data.token }));
    setBundle(null);
    await loadData();
    notify(
      "Token rotacionado. Baixe o novo koda_bridge.py ou copie o código atualizado.",
      "warn"
    );
  }

  async function handleRevoke(dev: BridgeDeviceDTO) {
    const res = await fetch(`/api/bridge/devices/${encodeURIComponent(dev.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setBundle(null);
      await loadData();
      await refreshBootstrap();
      notify(`Dispositivo revogado: ${dev.name}`, "info");
    }
  }

  async function handleCreateDevice(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creating) return;
    setCreating(true);
    const res = await fetch("/api/bridge/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    });
    setCreating(false);
    if (!res.ok) {
      notify("Erro ao criar dispositivo.", "error");
      return;
    }
    const data = await res.json();
    if (data.device && data.oneTimeToken) {
      setRevealedTokens((prev) => ({
        ...prev,
        [data.device.id]: data.oneTimeToken,
      }));
    }
    setNewName("");
    setBundle(null);
    await loadData();
    await refreshBootstrap();
    notify("Novo notebook pareável criado!", "success");
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090B] px-6 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#222630] bg-[#0F1115] px-2.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
              <Cable className="h-3 w-3 text-[#10B981]" />
              <span>KODA Local Bridge v2.4</span>
            </div>
            <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Ponte do PC — Controle Real do Notebook
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#A1A1AA]">
              Navegadores bloqueiam acesso direto ao Windows/macOS/Linux por segurança.
              Instale o script leve{" "}
              <span className="font-mono text-[#E4E4E7]">koda_bridge.py</span> no seu
              notebook para que o KODA leia arquivos reais, rode scripts no Blender,
              sincronize o Roblox Studio, abra qualquer programa e veja sua tela.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/desktop"
              className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399]"
            >
              <GitBranch className="h-4 w-4" />
              <span>GitHub & App Windows</span>
            </Link>
            <button
              type="button"
              onClick={() => void handleOpenViewer("python")}
              className="flex items-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-2 text-[12.5px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] cursor-pointer"
            >
              <Code2 className="h-4 w-4 text-[#10B981]" />
              <span>Ver / Copiar Arquivos</span>
            </button>
            {online && (
              <button
                type="button"
                onClick={() =>
                  void launchPromptAsNewThread(
                    "Capture a tela atual do meu notebook para revisarmos.",
                    { targetApp: "system" }
                  )
                }
                className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Capturar Tela Agora</span>
              </button>
            )}
          </div>
        </div>

        {/* Embedded iframe / protected preview notice */}
        {(embedded || protectedPreview) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/[0.07] px-4 py-3 text-[12.5px]">
            <div className="flex items-start gap-2.5 text-[#FDE68A]">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>
                {protectedPreview ? (
                  <>
                    <strong>Prévia temporária protegida:</strong> o navegador bloqueia
                    downloads nesta janela e o link externo desta prévia exige um token
                    interno da plataforma (erro 403). Para baixar o projeto e usar a Ponte
                    no seu notebook de verdade, publique no seu GitHub em{" "}
                    <strong>GitHub &amp; App Windows</strong> e rode localmente em{" "}
                    <span className="font-mono">http://127.0.0.1:3000</span>.
                  </>
                ) : (
                  <>
                    <strong>Janela de prévia detectada:</strong> alguns navegadores
                    bloqueiam downloads dentro de quadros embutidos. Se não baixar, use{" "}
                    <strong>Ver / Copiar Arquivos</strong> ou publique em{" "}
                    <strong>GitHub &amp; App Windows</strong>.
                  </>
                )}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href="/desktop"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F59E0B] px-3 py-1.5 text-[12px] font-semibold text-[#1C1302] hover:bg-[#FBBF24]"
              >
                <GitBranch className="h-3.5 w-3.5" />
                <span>Publicar no GitHub</span>
              </Link>
              <button
                type="button"
                onClick={() => void handleOpenViewer("python")}
                className="rounded-lg border border-[#F59E0B]/40 bg-[#09090B]/60 px-2.5 py-1.5 text-[12px] font-medium text-[#FDE68A] hover:bg-[#09090B] cursor-pointer"
              >
                Ver / Copiar código
              </button>
            </div>
          </div>
        )}

        {/* Live Telemetry if online */}
        {online && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.06] p-4">
              <span className="text-[11px] font-medium text-[#A7F3D0]">STATUS</span>
              <div className="mt-1 flex items-center gap-2 text-[15px] font-semibold text-[#F4F4F5]">
                <span className="h-2 w-2 rounded-full bg-[#10B981] animate-pulse" />
                {online.hostname}
              </div>
              <span className="font-mono text-[11px] text-[#A1A1AA]">{online.os}</span>
            </div>
            <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4">
              <span className="text-[11px] text-[#71717A]">CPU</span>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#F4F4F5] tabular-nums">
                {online.cpuPercent}%
              </div>
              <span className="text-[11px] text-[#71717A]">{online.arch}</span>
            </div>
            <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4">
              <span className="text-[11px] text-[#71717A]">MEMÓRIA RAM</span>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#F4F4F5] tabular-nums">
                {online.ramPercent}%
              </div>
              <span className="font-mono text-[11px] text-[#71717A]">
                de {online.ramTotalGb} GB
              </span>
            </div>
            <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4">
              <span className="text-[11px] text-[#71717A]">APPS DETECTADOS</span>
              <div className="mt-1 font-mono text-[22px] font-semibold text-[#10B981] tabular-nums">
                {online.detectedApps.length}
              </div>
              <span className="truncate block text-[11px] text-[#71717A]">
                {online.detectedApps.map((a) => a.name).join(", ") || "—"}
              </span>
            </div>
          </div>
        )}

        {/* 3-Step Installation Downloads */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 flex flex-col">
            <span className="font-mono text-[11px] font-semibold text-[#10B981]">
              PASSO 01
            </span>
            <h2 className="mt-1 text-[15px] font-semibold text-[#F4F4F5]">
              Baixar Ponte Local
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#A1A1AA]">
              O <span className="font-mono text-[#E4E4E7]">.zip</span> já reúne todos os
              arquivos configurados com o endereço deste painel e o token seguro do seu
              notebook.
            </p>
            <div className="mt-auto pt-4 space-y-2">
              <button
                type="button"
                disabled={downloadingKey !== null}
                onClick={() => void handleDownload("zip")}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#10B981] px-3 py-2 text-[12.5px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:opacity-60 cursor-pointer"
              >
                {downloadingKey === "zip" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Archive className="h-4 w-4" />
                )}
                <span>Baixar Pacote Completo (.zip)</span>
              </button>

              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() => void handleDownload("python")}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-2.5 py-1.5 text-[12px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] disabled:opacity-60 cursor-pointer"
                >
                  {downloadingKey === "python" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5 text-[#10B981]" />
                  )}
                  <span>koda_bridge.py</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenViewer("python")}
                  className="rounded-lg border border-[#262B36] bg-[#12151B] px-2.5 py-1.5 text-[#A1A1AA] hover:bg-[#1E222B] hover:text-white cursor-pointer"
                  title="Ver e copiar koda_bridge.py"
                  aria-label="Ver e copiar koda_bridge.py"
                >
                  <Code2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={downloadingKey !== null}
                    onClick={() => void handleDownload("win")}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#262B36] bg-[#161920] px-2 py-1.5 text-[11.5px] text-[#D4D4D8] hover:text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>Windows .bat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenViewer("win")}
                    className="rounded-lg border border-[#262B36] bg-[#12151B] px-2 text-[#71717A] hover:text-white cursor-pointer"
                    title="Ver instalar-koda.bat"
                  >
                    <Code2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={downloadingKey !== null}
                    onClick={() => void handleDownload("unix")}
                    className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#262B36] bg-[#161920] px-2 py-1.5 text-[11.5px] text-[#D4D4D8] hover:text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                    <span>Mac/Linux .sh</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenViewer("unix")}
                    className="rounded-lg border border-[#262B36] bg-[#12151B] px-2 text-[#71717A] hover:text-white cursor-pointer"
                    title="Ver instalar-koda.sh"
                  >
                    <Code2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleOpenViewer("command")}
                className="w-full pt-0.5 text-center text-[11px] text-[#71717A] underline-offset-2 hover:text-[#34D399] hover:underline cursor-pointer"
              >
                Não baixou? Copiar código ou comando de 1 linha →
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 flex flex-col">
            <span className="font-mono text-[11px] font-semibold text-[#3B82F6]">
              PASSO 02
            </span>
            <h2 className="mt-1 text-[15px] font-semibold text-[#F4F4F5]">
              Executar no Notebook
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#A1A1AA]">
              Extraia o ZIP e, no Windows, dê duplo clique em{" "}
              <span className="font-mono text-[#E4E4E7]">instalar-koda.bat</span> (ou
              rode no terminal):
            </p>
            <div className="mt-3 rounded-lg border border-[#222630] bg-[#09090B] p-3 font-mono text-[11.5px] leading-relaxed text-[#D4D4D8]">
              <div className="text-[#71717A]"># 1. Dependências opcionais (tela/mouse)</div>
              <div className="text-[#34D399]">pip install psutil pyautogui mss pillow</div>
              <div className="mt-2 text-[#71717A]"># 2. Iniciar ponte</div>
              <div className="text-[#F4F4F5]">python koda_bridge.py</div>
            </div>
            <p className="mt-auto pt-3 text-[11px] text-[#71717A]">
              Dica: adicione{" "}
              <span className="font-mono">--safe-dir &quot;C:\Projetos&quot;</span> para
              restringir acesso a uma única pasta.
            </p>
          </div>

          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 flex flex-col">
            <span className="font-mono text-[11px] font-semibold text-[#00A2FF]">
              PASSO 03 · OPCIONAL
            </span>
            <h2 className="mt-1 text-[15px] font-semibold text-[#F4F4F5]">
              Plugin Roblox Studio
            </h2>
            <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#A1A1AA]">
              O <span className="font-mono">.bat</span> já copia automaticamente quando
              estão na mesma pasta. Depois ative <em>Allow HTTP Requests</em> no Roblox
              Studio.
            </p>
            <div className="mt-3 rounded-lg border border-[#222630] bg-[#09090B] px-3 py-2 font-mono text-[10.5px] text-[#A1A1AA] break-all">
              %LOCALAPPDATA%\Roblox\Plugins\KodaSync.lua
            </div>
            <div className="mt-auto pt-4 space-y-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={downloadingKey !== null}
                  onClick={() => void handleDownload("roblox")}
                  className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#00A2FF]/35 bg-[#00A2FF]/10 px-3 py-2 text-[12.5px] font-medium text-[#7DD3FC] hover:bg-[#00A2FF]/15 disabled:opacity-60 cursor-pointer"
                >
                  {downloadingKey === "roblox" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>Baixar KodaSync.lua</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenViewer("roblox")}
                  className="rounded-lg border border-[#00A2FF]/30 bg-[#00A2FF]/5 px-2.5 text-[#7DD3FC] hover:bg-[#00A2FF]/15 cursor-pointer"
                  title="Ver e copiar KodaSync.lua"
                >
                  <Code2 className="h-4 w-4" />
                </button>
              </div>
              <div className="flex items-center justify-center gap-3 text-[11px]">
                <button
                  type="button"
                  onClick={() => void handleDownload("requirements")}
                  className="font-mono text-[#71717A] hover:text-white cursor-pointer"
                >
                  Baixar requirements.txt
                </button>
                <span className="text-[#262B36]">·</span>
                <button
                  type="button"
                  onClick={() => void handleOpenViewer("requirements")}
                  className="text-[#71717A] hover:text-white cursor-pointer"
                >
                  Ver
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Instant 1-Command Installer (bypasses all browser download blockers) */}
        <div className="rounded-xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] px-5 py-3">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[#10B981]" />
              <h2 className="text-[13.5px] font-semibold text-[#F4F4F5]">
                Instalação Rápida em 1 Comando (sem precisar baixar arquivos)
              </h2>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-[#262B36] bg-[#09090B] p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => setOsTab("windows")}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  osTab === "windows"
                    ? "bg-[#1E222B] text-white"
                    : "text-[#71717A] hover:text-white"
                }`}
              >
                Windows (PowerShell)
              </button>
              <button
                type="button"
                onClick={() => setOsTab("unix")}
                className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                  osTab === "unix"
                    ? "bg-[#1E222B] text-white"
                    : "text-[#71717A] hover:text-white"
                }`}
              >
                macOS / Linux
              </button>
            </div>
          </div>
          <div className="p-4 space-y-2.5">
            {protectedPreview && (
              <div className="rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/[0.06] px-3 py-2 text-[11.5px] text-[#FDE68A]">
                Rode este comando <strong>depois</strong> que o KODA estiver rodando
                localmente no seu notebook (via <span className="font-mono">INICIAR-KODA.bat</span>{" "}
                em <span className="font-mono">http://127.0.0.1:3000</span>), porque o
                endereço temporário da prévia retorna erro 403 para comandos externos.
              </div>
            )}
            <p className="text-[12px] text-[#A1A1AA]">
              {osTab === "windows"
                ? "Abra o PowerShell no seu notebook, cole o comando abaixo e aperte Enter. Ele baixa tudo na pasta Koda e inicia automaticamente:"
                : "Abra o Terminal, cole o comando abaixo e aperte Enter:"}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-[#222630] bg-[#09090B] px-3 py-2.5 font-mono text-[11.5px] text-[#34D399] select-all">
                {osTab === "windows" ? windowsOneLiner : unixOneLiner}
              </pre>
              <button
                type="button"
                onClick={() =>
                  void flashCopy(
                    `cmd_${osTab}`,
                    osTab === "windows" ? windowsOneLiner : unixOneLiner,
                    "Comando"
                  )
                }
                className="flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[#161920] border border-[#2B3140] px-3.5 py-2 text-[12px] font-medium text-[#F4F4F5] hover:border-[#10B981]/50 hover:text-[#34D399] cursor-pointer"
              >
                {copiedKey === `cmd_${osTab}` ? (
                  <Check className="h-4 w-4 text-[#10B981]" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
                <span>{copiedKey === `cmd_${osTab}` ? "Copiado" : "Copiar"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Paired Devices */}
        <div className="rounded-xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] px-5 py-3.5">
            <div className="flex items-center gap-2">
              <Laptop className="h-4 w-4 text-[#10B981]" />
              <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
                Dispositivos Pareados
              </h2>
            </div>
            <form onSubmit={handleCreateDevice} className="flex items-center gap-2">
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ex: PC Gamer de Casa"
                className="rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-1.5 text-[12px] text-white placeholder-[#52525B] outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="flex items-center gap-1 rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Novo Token</span>
              </button>
            </form>
          </div>
          <div className="divide-y divide-[#222630]">
            {devices.map((dev) => {
              const revealed = revealedTokens[dev.id];
              return (
                <div
                  key={dev.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          dev.isOnline ? "bg-[#10B981] animate-pulse" : "bg-[#52525B]"
                        }`}
                      />
                      <span className="text-[13.5px] font-medium text-[#F4F4F5]">
                        {dev.name}
                      </span>
                      <span className="rounded border border-[#262B36] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] text-[#71717A]">
                        {dev.isOnline ? "ONLINE" : "OFFLINE"}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[#71717A]">
                      Host: {dev.hostname} · Token:{" "}
                      <span className="text-[#D4D4D8] select-all">
                        {revealed || dev.tokenPrefix}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {revealed ? (
                      <button
                        type="button"
                        onClick={() => void flashCopy(`tok_${dev.id}`, revealed, "Token")}
                        className="flex items-center gap-1 rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[11.5px] text-[#D4D4D8] hover:text-white cursor-pointer"
                      >
                        {copiedKey === `tok_${dev.id}` ? (
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copiar</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleReveal(dev.id)}
                        className="flex items-center gap-1 rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[11.5px] text-[#A1A1AA] hover:text-white cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Revelar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRotate(dev.id)}
                      className="rounded-lg border border-[#262B36] bg-[#161920] p-1.5 text-[#A1A1AA] hover:text-[#FBBF24] cursor-pointer"
                      title="Gerar novo token"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    {devices.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void handleRevoke(dev)}
                        className="rounded-lg border border-[#262B36] bg-[#161920] p-1.5 text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer"
                        title="Revogar acesso"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Security Note & Job Queue */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#F4F4F5]">
              <ShieldCheck className="h-4 w-4 text-[#10B981]" />
              <span>Arquitetura de Segurança</span>
            </div>
            <ul className="space-y-2 text-[12px] leading-relaxed text-[#A1A1AA]">
              <li>• Tokens armazenados com hash SHA-256 + criptografia AES-256-GCM.</li>
              <li>
                • Comandos destrutivos (ex:{" "}
                <span className="font-mono">format C:</span>,{" "}
                <span className="font-mono">rm -rf /</span>) são bloqueados no cliente
                Python.
              </li>
              <li>
                • <span className="font-mono">pyautogui.FAILSAFE</span> ativo: arraste o
                mouse para o canto superior esquerdo para abortar.
              </li>
              <li>
                • Botão <strong>Parar</strong> no topo cancela qualquer fila
                instantaneamente.
              </li>
            </ul>
          </div>

          <div className="rounded-xl border border-[#222630] bg-[#0F1115] overflow-hidden lg:col-span-2">
            <div className="flex items-center gap-2 border-b border-[#222630] px-5 py-3">
              <Terminal className="h-4 w-4 text-[#71717A]" />
              <h2 className="text-[13.5px] font-semibold text-[#F4F4F5]">
                Fila & Histórico de Execuções
              </h2>
            </div>
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="border-b border-[#222630] bg-[#12151B] text-[10.5px] uppercase text-[#71717A]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Ferramenta</th>
                    <th className="px-4 py-2 font-medium">Ação</th>
                    <th className="px-4 py-2 font-medium">Status</th>
                    <th className="px-4 py-2 font-medium text-right">Tempo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222630]/60">
                  {jobs.slice(0, 12).map((j) => (
                    <tr key={j.id} className="hover:bg-[#161920]/60">
                      <td className="px-4 py-2 font-mono text-[11px] text-[#A1A1AA]">
                        {j.toolName}
                      </td>
                      <td className="px-4 py-2 text-[#E4E4E7] truncate max-w-[260px]">
                        {j.title}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                            j.status === "completed"
                              ? "bg-[#10B981]/10 text-[#34D399]"
                              : j.status === "awaiting_approval"
                              ? "bg-[#F59E0B]/10 text-[#FBBF24]"
                              : j.status === "failed"
                              ? "bg-[#EF4444]/10 text-[#FCA5A5]"
                              : "bg-[#3B82F6]/10 text-[#93C5FD]"
                          }`}
                        >
                          {j.status}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-right font-mono text-[11px] text-[#71717A] tabular-nums">
                        {j.durationMs ? `${j.durationMs}ms` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Download & Code Center Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2B3140] bg-[#0F1115] shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 border-b border-[#222630] bg-[#12151B] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="text-[15px] font-semibold text-[#F4F4F5]">
                  Central de Instalação & Código da Ponte Local
                </h2>
                <p className="text-[12px] text-[#A1A1AA]">
                  Baixe, abra em nova aba, copie o código completo ou instale em 1
                  comando.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-[#71717A] hover:bg-[#1E222B] hover:text-white cursor-pointer"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {modalDownloadedName && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#10B981]/25 bg-[#10B981]/[0.08] px-5 py-2.5 text-[12px] text-[#D1FAE5]">
                <span>
                  Tentamos iniciar o download de{" "}
                  <strong className="font-mono">{modalDownloadedName}</strong>. Se o
                  navegador bloqueou dentro da janela de prévia, use uma opção abaixo:
                </span>
                {protectedPreview ? (
                  <Link
                    href="/desktop"
                    onClick={() => setModalOpen(false)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#10B981] px-2.5 py-1 text-[11.5px] font-semibold text-[#042116] hover:bg-[#34D399]"
                  >
                    <GitBranch className="h-3 w-3" />
                    <span>Publicar no GitHub</span>
                  </Link>
                ) : (
                  <a
                    href={buildDownloadUrl(
                      modalDownloadedName === "koda-ponte-local.zip"
                        ? "zip"
                        : modalTab === "command"
                        ? "python"
                        : modalTab
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    download={modalDownloadedName}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#10B981] px-2.5 py-1 text-[11.5px] font-semibold text-[#042116] hover:bg-[#34D399]"
                  >
                    <ExternalLink className="h-3 w-3" />
                    <span>Abrir em nova aba</span>
                  </a>
                )}
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-1 overflow-x-auto border-b border-[#222630] bg-[#0B0D11] px-4 py-2">
              <button
                type="button"
                onClick={() => setModalTab("command")}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium cursor-pointer ${
                  modalTab === "command"
                    ? "bg-[#10B981]/15 text-[#34D399] border border-[#10B981]/30"
                    : "text-[#A1A1AA] hover:bg-[#161920] hover:text-white border border-transparent"
                }`}
              >
                <Terminal className="h-3.5 w-3.5" />
                <span>1 Comando</span>
              </button>
              {(
                [
                  ["python", "koda_bridge.py"],
                  ["app", "KODA-App.bat"],
                  ["win", "instalar-koda.bat"],
                  ["unix", "instalar-koda.sh"],
                  ["roblox", "KodaSync.lua"],
                  ["requirements", "requirements.txt"],
                  ["readme", "LEIA-ME.txt"],
                ] as Array<[BundleFileKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModalTab(key)}
                  className={`shrink-0 rounded-lg px-2.5 py-1.5 font-mono text-[11.5px] font-medium cursor-pointer ${
                    modalTab === key
                      ? "bg-[#1E222B] text-white border border-[#2B3140]"
                      : "text-[#A1A1AA] hover:bg-[#161920] hover:text-white border border-transparent"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Body */}
            <div className="min-h-0 flex-1 overflow-y-auto p-5">
              {modalLoading ? (
                <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-[#A1A1AA]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                  <span>Carregando arquivos configurados...</span>
                </div>
              ) : modalTab === "command" ? (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#222630] bg-[#12151B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#F4F4F5]">
                        Opção 1 — Windows (PowerShell)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void flashCopy("modal_win", windowsOneLiner, "Comando Windows")
                        }
                        className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[11.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
                      >
                        {copiedKey === "modal_win" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copiar comando</span>
                      </button>
                    </div>
                    <p className="text-[12px] text-[#A1A1AA]">
                      Aperte a tecla Windows, digite <strong>PowerShell</strong>, abra,
                      cole abaixo e dê Enter:
                    </p>
                    <textarea
                      readOnly
                      rows={3}
                      value={windowsOneLiner}
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full resize-none rounded-lg border border-[#222630] bg-[#09090B] p-3 font-mono text-[11.5px] text-[#34D399] outline-none"
                    />
                  </div>

                  <div className="rounded-xl border border-[#222630] bg-[#12151B] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#F4F4F5]">
                        Opção 2 — macOS / Linux (Terminal)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void flashCopy("modal_unix", unixOneLiner, "Comando Terminal")
                        }
                        className="flex items-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-1.5 text-[11.5px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] cursor-pointer"
                      >
                        {copiedKey === "modal_unix" ? (
                          <Check className="h-3.5 w-3.5 text-[#10B981]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copiar comando</span>
                      </button>
                    </div>
                    <textarea
                      readOnly
                      rows={3}
                      value={unixOneLiner}
                      onFocus={(e) => e.currentTarget.select()}
                      className="w-full resize-none rounded-lg border border-[#222630] bg-[#09090B] p-3 font-mono text-[11.5px] text-[#93C5FD] outline-none"
                    />
                  </div>

                  {bundle?.offlinePs1 && (
                    <div className="rounded-xl border border-[#10B981]/30 bg-[#12151B] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[13px] font-semibold text-[#F4F4F5]">
                          Opção 3 — Script 100% direto (zero download HTTP)
                        </div>
                        <p className="text-[12px] text-[#A1A1AA]">
                          Cola no PowerShell e grava todos os arquivos + atalho{" "}
                          <strong>KODA AI</strong> na Área de Trabalho sem baixar nada da
                          internet.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void flashCopy(
                            "modal_offline",
                            bundle.offlinePs1 || "",
                            "Script direto"
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copiar script direto</span>
                      </button>
                    </div>
                  )}

                  <div className="rounded-xl border border-[#222630] bg-[#12151B] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-semibold text-[#F4F4F5]">
                        Opção 4 — Publicar no GitHub e baixar o .exe do Windows
                      </div>
                      <p className="text-[12px] text-[#A1A1AA]">
                        Envie o KODA inteiro para o seu GitHub com 1 clique para gerar{" "}
                        <span className="font-mono text-[#E4E4E7]">KODA-OS-Agent-Portable.exe</span>.
                      </p>
                    </div>
                    <Link
                      href="/desktop"
                      onClick={() => setModalOpen(false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-3.5 py-2 text-[12px] font-medium text-[#F4F4F5] hover:bg-[#1E222B]"
                    >
                      <GitBranch className="h-3.5 w-3.5 text-[#10B981]" />
                      <span>Ir para GitHub & App Windows</span>
                    </Link>
                  </div>
                </div>
              ) : activeModalFile ? (
                <div className="flex h-full flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono text-[13px] font-semibold text-[#F4F4F5]">
                        {activeModalFile.filename}
                      </div>
                      <div className="text-[12px] text-[#A1A1AA]">
                        {FILE_SAVE_HINTS[activeModalFile.key]}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void flashCopy(
                            `file_${activeModalFile.key}`,
                            activeModalFile.content,
                            activeModalFile.filename
                          )
                        }
                        className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[12px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
                      >
                        {copiedKey === `file_${activeModalFile.key}` ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>Copiar código</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSelectAllCode}
                        className="rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[12px] text-[#D4D4D8] hover:text-white cursor-pointer"
                      >
                        Selecionar tudo
                      </button>
                      <a
                        href={buildDownloadUrl(activeModalFile.key)}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={activeModalFile.filename}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[12px] text-[#D4D4D8] hover:text-white"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Nova aba</span>
                      </a>
                    </div>
                  </div>

                  <textarea
                    ref={codeTextareaRef}
                    readOnly
                    value={activeModalFile.content}
                    spellCheck={false}
                    className="h-[48vh] w-full resize-none rounded-xl border border-[#222630] bg-[#09090B] p-4 font-mono text-[11.5px] leading-[1.6] text-[#E4E4E7] outline-none"
                  />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
