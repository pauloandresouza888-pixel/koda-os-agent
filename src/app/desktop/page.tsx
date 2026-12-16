"use client";

import { useKoda } from "@/components/KodaProvider";
import { copyTextToClipboard } from "@/lib/download";
import { formatBytes } from "@/lib/diff";
import {
  AlertTriangle,
  AppWindow,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  KeyRound,
  Loader2,
  Lock,
  MonitorDown,
  Package,
  ShieldCheck,
  Terminal,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type RepoSummary = {
  fileCount: number;
  totalBytes: number;
  hasDesktopApp: boolean;
  hasWorkflow: boolean;
  excludedSecrets: string[];
};

type PublishResult = {
  ok: boolean;
  owner: string;
  repoName: string;
  branch: string;
  repoUrl: string;
  actionsUrl: string;
  newWorkflowUrl: string;
  filesUploaded: number;
  workflowSkipped: boolean;
  workflowYaml: string | null;
};

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export default function DesktopAndGithubPage() {
  const { devices, notify } = useKoda();
  const [summary, setSummary] = useState<RepoSummary | null>(null);
  const [origin, setOrigin] = useState("");
  const [protectedPreview, setProtectedPreview] = useState(false);
  const [offlinePs1, setOfflinePs1] = useState("");
  const [offlineLoading, setOfflineLoading] = useState(false);

  // GitHub publish form
  const [token, setToken] = useState("");
  const [repoName, setRepoName] = useState("koda-os-agent");
  const [description, setDescription] = useState(
    "KODA OS Agent — IA estilo Codex por voz e texto com App Windows (.exe), Blender, Roblox Studio e Ponte Local."
  );
  const [defaultServerUrl, setDefaultServerUrl] = useState("http://127.0.0.1:3000");
  const [isPrivate, setIsPrivate] = useState(false);
  const [updateIfExists, setUpdateIfExists] = useState(true);
  const [includeWorkflow, setIncludeWorkflow] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [result, setResult] = useState<PublishResult | null>(null);

  // Copy & PWA install
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const ps1Ref = useRef<HTMLTextAreaElement>(null);

  const primaryDeviceId = devices[0]?.id ?? "";

  useEffect(() => {
    const t = setTimeout(() => {
      const host = window.location.hostname.toLowerCase();
      const isProt = host.endsWith(".e2b.app") || host.endsWith(".e2b.dev");
      setOrigin(window.location.origin);
      setProtectedPreview(isProt);
      if (!isProt && /^https?:\/\//i.test(window.location.origin)) {
        setDefaultServerUrl(window.location.origin);
      }
    }, 0);
    fetch("/api/github/publish", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setSummary(d as RepoSummary);
      })
      .catch(() => {});

    const onBip = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onBip);
    };
  }, []);

  async function flashCopy(key: string, text: string, label: string) {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      notify(`${label} copiado!`, "success");
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 2000);
    } else {
      notify("Selecione o texto na caixa e aperte Ctrl+C.", "warn");
    }
  }

  async function loadOfflineScript() {
    if (offlinePs1 || offlineLoading) return;
    setOfflineLoading(true);
    try {
      const params = new URLSearchParams({ file: "offline-ps1", inline: "1" });
      if (primaryDeviceId) params.set("deviceId", primaryDeviceId);
      if (origin) params.set("origin", origin);
      const res = await fetch(`/api/bridge/download?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setOfflinePs1(await res.text());
      } else {
        notify("Erro ao gerar script direto.", "error");
      }
    } finally {
      setOfflineLoading(false);
    }
  }

  async function handleCopyOfflineScript() {
    let text = offlinePs1;
    if (!text) {
      setOfflineLoading(true);
      try {
        const params = new URLSearchParams({ file: "offline-ps1", inline: "1" });
        if (primaryDeviceId) params.set("deviceId", primaryDeviceId);
        if (origin) params.set("origin", origin);
        const res = await fetch(`/api/bridge/download?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.ok) {
          text = await res.text();
          setOfflinePs1(text);
        }
      } finally {
        setOfflineLoading(false);
      }
    }
    if (text) {
      await flashCopy("offline_ps1", text, "Script Windows direto");
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    if (!token.trim() || !repoName.trim() || publishing) return;
    setPublishing(true);
    setPublishError(null);
    setResult(null);

    try {
      const res = await fetch("/api/github/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token.trim(),
          repoName: repoName.trim(),
          description: description.trim(),
          isPrivate,
          updateIfExists,
          includeWorkflow,
          defaultServerUrl: defaultServerUrl.trim() || "http://127.0.0.1:3000",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setPublishError(data.error || "Não foi possível publicar no GitHub.");
        return;
      }
      setResult(data as PublishResult);
      setToken(""); // clear immediately from memory
      notify(
        `KODA publicado em github.com/${data.owner}/${data.repoName}!`,
        "success"
      );
    } catch {
      setPublishError("Falha de rede ao enviar arquivos para o GitHub.");
    } finally {
      setPublishing(false);
    }
  }

  async function handleInstallPwa() {
    if (!installPrompt) {
      notify(
        "No Edge ou Chrome, abra esta URL fora da prévia e clique em 'Instalar aplicativo' na barra de endereços.",
        "info"
      );
      return;
    }
    await installPrompt.prompt();
    setInstallPrompt(null);
  }

  const tokenCreateUrl =
    "https://github.com/settings/tokens/new?scopes=repo,workflow&description=KODA-OS-Agent";

  const targetAppUrl = protectedPreview
    ? "http://127.0.0.1:3000"
    : defaultServerUrl.trim() || origin || "http://127.0.0.1:3000";

  const shortAppCommand = useMemo(() => {
    const u = targetAppUrl;
    return `$u="${u}"; $d="$HOME\\Koda"; mkdir $d -Force >$null; $ws=New-Object -ComObject WScript.Shell; $l=$ws.CreateShortcut(([Environment]::GetFolderPath('Desktop'))+'\\KODA AI.lnk'); $b=@("$env:ProgramFiles(x86)\\Microsoft\\Edge\\Application\\msedge.exe","$env:ProgramFiles\\Microsoft\\Edge\\Application\\msedge.exe","$env:ProgramFiles\\Google\\Chrome\\Application\\chrome.exe")|?{Test-Path $_}|select -First 1; $l.TargetPath=$b; $l.Arguments="--app=$u --window-size=1360,860"; $l.Save(); Start-Process $b "--app=$u --window-size=1360,860"`;
  }, [targetAppUrl]);

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090B] px-6 py-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#222630] bg-[#0F1115] px-2.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
              <MonitorDown className="h-3 w-3 text-[#10B981]" />
              <span>GitHub & Aplicativo Windows (.exe)</span>
            </div>
            <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
              Publicar no GitHub & Abrir como App no Windows
            </h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-[#A1A1AA]">
              Como não tenho acesso à sua conta do GitHub, você pode publicar o projeto
              completo direto daqui com um token seu — já com o app desktop Electron e um
              workflow do GitHub Actions que gera{" "}
              <span className="font-mono text-[#E4E4E7]">KODA-OS-Agent-Portable.exe</span>{" "}
              e{" "}
              <span className="font-mono text-[#E4E4E7]">KODA-OS-Agent-Setup.exe</span>{" "}
              de graça para você baixar no Windows.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!protectedPreview && (
              <a
                href="/api/export/project.zip"
                download="koda-os-agent.zip"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-[12px] font-medium text-[#34D399] hover:bg-[#10B981]/15"
              >
                <MonitorDown className="h-3.5 w-3.5" />
                <span>Baixar ZIP do Projeto</span>
              </a>
            )}
            <Link
              href="/bridge"
              className="rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 text-[12px] font-medium text-[#D4D4D8] hover:text-white"
            >
              Voltar para Ponte do PC
            </Link>
          </div>
        </div>

        {protectedPreview && (
          <div className="flex items-start gap-2.5 rounded-xl border border-[#F59E0B]/35 bg-[#F59E0B]/[0.07] px-4 py-3 text-[12.5px] leading-relaxed text-[#FDE68A]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              <strong>Por que um link direto não funciona fora desta janela?</strong> Este
              servidor de prévia é protegido por um token interno da plataforma (retorna{" "}
              <span className="font-mono">HTTP 403</span> se aberto fora daqui) e muda de
              endereço ao reiniciar. Publicar no seu GitHub abaixo envia o projeto inteiro
              direto para a sua conta — depois você baixa o <span className="font-mono">.zip</span>{" "}
              ou o <span className="font-mono">.exe</span> direto do GitHub sem nenhum bloqueio.
            </span>
          </div>
        )}

        {/* 1. Publish to GitHub */}
        <section className="rounded-2xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] bg-[#12151B] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B3140] bg-[#161920]">
                <GitBranch className="h-4 w-4 text-[#10B981]" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-semibold text-[#F4F4F5]">
                  1. Publicar o KODA no seu GitHub (e gerar o .exe)
                </h2>
                <p className="text-[11.5px] text-[#71717A] font-mono tabular-nums">
                  {summary
                    ? `${summary.fileCount} arquivos (${formatBytes(summary.totalBytes)}) · .env, node_modules e .next excluídos`
                    : "Inspecionando arquivos do projeto..."}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={tokenCreateUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] hover:border-[#10B981]/50 hover:text-[#34D399]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#10B981]" />
                <span>Criar token no GitHub</span>
                <ExternalLink className="h-3 w-3 text-[#71717A]" />
              </a>
              <button
                type="button"
                onClick={() => void flashCopy("tok_url", tokenCreateUrl, "Link do token")}
                className="rounded-lg border border-[#262B36] bg-[#0F1115] p-1.5 text-[#A1A1AA] hover:text-white cursor-pointer"
                title="Copiar link para criar token"
              >
                {copiedKey === "tok_url" ? (
                  <Check className="h-3.5 w-3.5 text-[#10B981]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          <form onSubmit={handlePublish} className="p-5 space-y-4">
            <div className="rounded-xl border border-[#222630] bg-[#0B0D11] px-4 py-3 text-[12px] leading-relaxed text-[#A1A1AA]">
              <strong className="text-[#F4F4F5]">Passo rápido:</strong> abra{" "}
              <span className="font-mono text-[#34D399] break-all select-all">
                github.com/settings/tokens/new?scopes=repo,workflow
              </span>{" "}
              (ou clique em <em>Criar token no GitHub</em>), deixe marcadas as caixas{" "}
              <strong className="text-[#E4E4E7]">repo</strong> e{" "}
              <strong className="text-[#E4E4E7]">workflow</strong>, clique em{" "}
              <em>Generate token</em> e cole o código <span className="font-mono">ghp_...</span>{" "}
              abaixo.
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-[#D4D4D8]">
                  <Lock className="h-3 w-3 text-[#10B981]" />
                  <span>Token do GitHub (nunca é salvo)</span>
                </label>
                <input
                  type="password"
                  required
                  autoComplete="off"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                  className="w-full rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-2 font-mono text-[12.5px] text-white placeholder-[#52525B] outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#D4D4D8]">
                  Nome do repositório
                </label>
                <input
                  required
                  pattern="[A-Za-z0-9._-]{1,80}"
                  value={repoName}
                  onChange={(e) => setRepoName(e.target.value)}
                  placeholder="koda-os-agent"
                  className="w-full rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-2 font-mono text-[12.5px] text-white placeholder-[#52525B] outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#D4D4D8]">
                  Descrição
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-2 text-[12.5px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-[#D4D4D8]">
                  URL padrão que o App Windows (.exe) vai abrir
                </label>
                <input
                  type="url"
                  value={defaultServerUrl}
                  onChange={(e) => setDefaultServerUrl(e.target.value)}
                  placeholder="http://127.0.0.1:3000"
                  className="w-full rounded-lg border border-[#262B36] bg-[#09090B] px-3 py-2 font-mono text-[12.5px] text-white outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-[12.5px] text-[#D4D4D8]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#10B981]"
                />
                <span>Repositório privado</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={updateIfExists}
                  onChange={(e) => setUpdateIfExists(e.target.checked)}
                  className="h-4 w-4 accent-[#10B981]"
                />
                <span>Atualizar se já existir</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWorkflow}
                  onChange={(e) => setIncludeWorkflow(e.target.checked)}
                  className="h-4 w-4 accent-[#10B981]"
                />
                <span>Incluir build automático do .exe (GitHub Actions)</span>
              </label>
            </div>

            {publishError && (
              <div className="flex items-start gap-2 rounded-xl border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-3 text-[12.5px] text-[#FECACA]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                <span>{publishError}</span>
              </div>
            )}

            {result && (
              <div className="rounded-xl border border-[#10B981]/40 bg-[#10B981]/[0.08] p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#10B981]" />
                  <div>
                    <h3 className="text-[14px] font-semibold text-[#F4F4F5]">
                      Publicado com sucesso! ({result.filesUploaded} arquivos enviados)
                    </h3>
                    <p className="mt-0.5 text-[12.5px] text-[#D1FAE5]">
                      Repositório:{" "}
                      <span className="font-mono select-all">{result.repoUrl}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={result.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3.5 py-2 text-[12px] font-semibold text-[#042116] hover:bg-[#34D399]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Abrir no GitHub</span>
                  </a>
                  <a
                    href={result.actionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#10B981]/40 bg-[#09090B]/70 px-3.5 py-2 text-[12px] font-medium text-[#D1FAE5] hover:bg-[#09090B]"
                  >
                    <MonitorDown className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Abrir Actions (baixar .exe)</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => void flashCopy("res_url", result.repoUrl, "Link do repo")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#262B36] bg-[#161920] px-3 py-2 text-[12px] text-[#D4D4D8] hover:text-white cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copiar link</span>
                  </button>
                </div>

                {result.workflowSkipped && result.workflowYaml ? (
                  <div className="rounded-lg border border-[#F59E0B]/40 bg-[#1F180D]/80 p-3 space-y-2 text-[12px] text-[#FDE68A]">
                    <p>
                      <strong>Atenção:</strong> seu token não tinha a permissão{" "}
                      <span className="font-mono">workflow</span>, então enviamos todo o
                      código e o app <span className="font-mono">desktop/</span>, mas o
                      arquivo <span className="font-mono">.github/workflows/build-windows.yml</span>{" "}
                      precisa ser adicionado manualmente (leva 10 segundos):
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void flashCopy("wf_yaml", result.workflowYaml || "", "Workflow YAML")
                        }
                        className="inline-flex items-center gap-1 rounded-md bg-[#F59E0B] px-2.5 py-1 text-[11.5px] font-semibold text-[#1C1302] cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        <span>Copiar YAML</span>
                      </button>
                      <a
                        href={result.newWorkflowUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#F59E0B]/40 px-2.5 py-1 text-[11.5px] text-[#FDE68A]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Criar arquivo no GitHub</span>
                      </a>
                    </div>
                  </div>
                ) : (
                  <p className="text-[12px] text-[#A7F3D0]">
                    Agora abra a aba <strong>Actions</strong> no seu repositório, aguarde
                    o workflow <strong>Build KODA Windows App (.exe)</strong> ficar verde
                    (~3 min) e baixe <strong>KODA-OS-Agent-Windows</strong> em{" "}
                    <em>Artifacts</em> (contém o <code>.exe</code> portátil e o instalador).
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="flex items-center gap-1.5 text-[11.5px] text-[#71717A]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#10B981]" />
                Seu token é usado só nesta requisição e descartado imediatamente.
              </span>
              <button
                type="submit"
                disabled={publishing || !token.trim() || !repoName.trim()}
                className="flex items-center gap-2 rounded-lg bg-[#10B981] px-5 py-2.5 text-[13px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:bg-[#262B36] disabled:text-[#52525B] cursor-pointer disabled:cursor-not-allowed"
              >
                {publishing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Enviando arquivos para o GitHub...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-4 w-4" />
                    <span>Publicar no meu GitHub</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </section>

        {/* 2. Open as Windows App RIGHT NOW (zero download!) */}
        <section className="rounded-2xl border border-[#222630] bg-[#0F1115] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] bg-[#12151B] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2B3140] bg-[#161920]">
                <AppWindow className="h-4 w-4 text-[#3B82F6]" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-semibold text-[#F4F4F5]">
                  2. Abrir como App no Windows (PowerShell / PWA)
                </h2>
                <p className="text-[11.5px] text-[#71717A]">
                  {protectedPreview
                    ? "Aponta para http://127.0.0.1:3000 — rode depois de baixar do GitHub e iniciar INICIAR-KODA.bat."
                    : "Cria o atalho KODA AI na Área de Trabalho sem precisar baixar instalador."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleInstallPwa()}
              className="rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-1.5 text-[12px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
            >
              Instalar PWA (Edge/Chrome)
            </button>
          </div>

          <div className="p-5 space-y-5">
            {/* Option A: Instant 1-line Windows App Shortcut */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#F4F4F5]">
                  A) Só abrir em janela de App (1 linha no PowerShell)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void flashCopy("short_app", shortAppCommand, "Comando do atalho")
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#161920] border border-[#2B3140] px-3 py-1.5 text-[12px] font-medium text-[#F4F4F5] hover:border-[#10B981]/50 hover:text-[#34D399] cursor-pointer"
                >
                  {copiedKey === "short_app" ? (
                    <Check className="h-3.5 w-3.5 text-[#10B981]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>Copiar linha</span>
                </button>
              </div>
              <p className="text-[12px] text-[#A1A1AA]">
                Abre o Edge ou Chrome em modo aplicativo (janela limpa, sem abas) e cria
                o ícone <strong>KODA AI</strong> na sua Área de Trabalho:
              </p>
              <textarea
                readOnly
                rows={3}
                value={shortAppCommand}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full resize-none rounded-xl border border-[#222630] bg-[#09090B] p-3 font-mono text-[11px] text-[#93C5FD] outline-none"
              />
            </div>

            {/* Option B: Full Offline Self-Extracting Installer (App + Bridge + Roblox plugin) */}
            <div className="space-y-2 border-t border-[#222630] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[13px] font-semibold text-[#F4F4F5]">
                    B) Pacote completo 100% direto (App + Ponte Local + Roblox Plugin)
                  </span>
                  <p className="text-[12px] text-[#A1A1AA]">
                    Não faz nenhum download da internet — cola o script no PowerShell e
                    ele grava <span className="font-mono">koda_bridge.py</span>,{" "}
                    <span className="font-mono">KODA-App.bat</span>,{" "}
                    <span className="font-mono">instalar-koda.bat</span> e{" "}
                    <span className="font-mono">KodaSync.lua</span> em{" "}
                    <span className="font-mono">C:\Users\Você\Koda</span>.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={offlineLoading}
                    onClick={() => void handleCopyOfflineScript()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[12px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:opacity-60 cursor-pointer"
                  >
                    {offlineLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : copiedKey === "offline_ps1" ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>Copiar script completo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void loadOfflineScript()}
                    className="rounded-lg border border-[#262B36] bg-[#161920] px-2.5 py-1.5 text-[12px] text-[#D4D4D8] hover:text-white cursor-pointer"
                  >
                    Mostrar
                  </button>
                </div>
              </div>

              {offlinePs1 && (
                <div className="space-y-1.5">
                  <textarea
                    ref={ps1Ref}
                    readOnly
                    rows={8}
                    value={offlinePs1}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full resize-none rounded-xl border border-[#222630] bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-[#34D399] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      ps1Ref.current?.focus();
                      ps1Ref.current?.select();
                      notify("Selecionado! Aperte Ctrl+C e cole no PowerShell.", "info");
                    }}
                    className="text-[11.5px] text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    Selecionar tudo (Ctrl+C)
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 3. What is inside the GitHub repo */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4 space-y-1.5">
            <Package className="h-4 w-4 text-[#10B981]" />
            <h3 className="text-[13.5px] font-semibold text-[#F4F4F5]">
              App Web + API + Banco
            </h3>
            <p className="text-[12px] leading-relaxed text-[#A1A1AA]">
              Next.js App Router, Drizzle ORM, <span className="font-mono">docker-compose.yml</span>{" "}
              para PostgreSQL, manifesto PWA e todas as rotas de voz, Blender, Roblox e
              arquivos.
            </p>
          </div>
          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4 space-y-1.5">
            <AppWindow className="h-4 w-4 text-[#3B82F6]" />
            <h3 className="text-[13.5px] font-semibold text-[#F4F4F5]">
              App Desktop (desktop/)
            </h3>
            <p className="text-[12px] leading-relaxed text-[#A1A1AA]">
              Wrapper Electron com ícone KODA, janela escura nativa, permissão de
              microfone, downloads reais liberados e inicialização automática do{" "}
              <span className="font-mono">koda_bridge.py</span>.
            </p>
          </div>
          <div className="rounded-xl border border-[#222630] bg-[#0F1115] p-4 space-y-1.5">
            <Terminal className="h-4 w-4 text-[#F59E0B]" />
            <h3 className="text-[13.5px] font-semibold text-[#F4F4F5]">
              Build .exe no GitHub
            </h3>
            <p className="text-[12px] leading-relaxed text-[#A1A1AA]">
              <span className="font-mono">.github/workflows/build-windows.yml</span> compila{" "}
              <span className="font-mono">KODA-OS-Agent-Portable.exe</span> e{" "}
              <span className="font-mono">Setup.exe</span> direto nos servidores Windows
              do GitHub.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
