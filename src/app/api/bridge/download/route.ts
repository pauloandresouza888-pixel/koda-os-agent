import { db } from "@/db";
import { bridgeDevices } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import {
  generatePythonBridge,
  generateReadmeTxt,
  generateRequirementsTxt,
  generateRobloxPluginLua,
  generateUnixInstallerSh,
  generateWindowsAppLauncherBat,
  generateWindowsInstallerBat,
} from "@/lib/bridge-scripts";
import { decryptSecret } from "@/lib/crypto";
import { createZipArchive } from "@/lib/zip";
import { asc, eq } from "drizzle-orm";
import zlib from "node:zlib";

export const dynamic = "force-dynamic";

function isProtectedPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return h.endsWith(".e2b.app") || h.endsWith(".e2b.dev");
}

function resolveServerUrl(
  req: Request,
  url: URL
): { serverUrl: string; isProtectedPreview: boolean } {
  const originParam = url.searchParams.get("origin")?.trim();
  if (originParam) {
    try {
      const parsed = new URL(originParam);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        const protectedHost = isProtectedPreviewHost(parsed.hostname);
        return {
          serverUrl: protectedHost ? "http://127.0.0.1:3000" : parsed.origin,
          isProtectedPreview: protectedHost,
        };
      }
    } catch {
      // ignore invalid origin
    }
  }
  const rawProto =
    req.headers.get("x-forwarded-proto") ||
    url.protocol.replace(":", "") ||
    "https";
  const rawHost =
    req.headers.get("x-forwarded-host") ||
    req.headers.get("host") ||
    url.host;
  const proto = rawProto.split(",")[0].trim() || "https";
  const host = rawHost.split(",")[0].trim() || "127.0.0.1:3000";
  const hostnameOnly = host.split(":")[0];
  const protectedHost = isProtectedPreviewHost(hostnameOnly);
  return {
    serverUrl: protectedHost ? "http://127.0.0.1:3000" : `${proto}://${host}`,
    isProtectedPreview: protectedHost,
  };
}

function buildOfflinePowerShellInstaller(
  entries: Array<{ filename: string; content: string }>,
  serverUrl: string
): string {
  const payload: Record<string, string> = {};
  for (const e of entries) {
    payload[e.filename] = e.content;
  }
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(payload), "utf8"), {
    level: 9,
  });
  const b64 = gz.toString("base64");
  const wrapped = b64.match(/.{1,96}/g)?.join("\r\n") ?? b64;

  const lines = [
    "# KODA OS Agent - Instalador Windows 100% Direto (sem download no navegador)",
    "$dir = Join-Path $HOME 'Koda'",
    "New-Item -ItemType Directory -Force -Path $dir | Out-Null",
    "$b64 = @'",
    wrapped,
    "'@ -replace '\\s',''",
    "$bytes = [Convert]::FromBase64String($b64)",
    "$ms = New-Object IO.MemoryStream(,$bytes)",
    "$gz = New-Object IO.Compression.GZipStream($ms, [IO.Compression.CompressionMode]::Decompress)",
    "$sr = New-Object IO.StreamReader($gz, [Text.Encoding]::UTF8)",
    "$json = $sr.ReadToEnd() | ConvertFrom-Json",
    "$utf8 = New-Object Text.UTF8Encoding($false)",
    "foreach ($p in $json.PSObject.Properties) {",
    "  [IO.File]::WriteAllText((Join-Path $dir $p.Name), [string]$p.Value, $utf8)",
    "}",
    "try {",
    "  $ws = New-Object -ComObject WScript.Shell",
    "  $lnk = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'KODA AI.lnk'))",
    "  $lnk.TargetPath = Join-Path $dir 'KODA-App.bat'",
    "  $lnk.WorkingDirectory = $dir",
    `  $lnk.Description = 'Abrir KODA OS Agent (${serverUrl.replaceAll("'", "")})'`,
    "  $lnk.Save()",
    "  Write-Host '[OK] Atalho KODA AI criado na Area de Trabalho!' -ForegroundColor Green",
    "} catch {}",
    "Write-Host \"[OK] Arquivos criados em: $dir\" -ForegroundColor Green",
    "Start-Process -FilePath (Join-Path $dir 'KODA-App.bat') -WorkingDirectory $dir",
  ];
  return lines.join("\r\n") + "\r\n";
}

export async function GET(req: Request) {
  try {
    await ensureSeeded();
    const url = new URL(req.url);
    const file = (url.searchParams.get("file") || "python").toLowerCase();
    const deviceId = url.searchParams.get("deviceId");
    const isInline = url.searchParams.get("inline") === "1";

    let device = null;
    if (deviceId) {
      const [found] = await db
        .select()
        .from(bridgeDevices)
        .where(eq(bridgeDevices.id, deviceId))
        .limit(1);
      if (found && !found.isRevoked) device = found;
    }
    if (!device) {
      const [first] = await db
        .select()
        .from(bridgeDevices)
        .where(eq(bridgeDevices.isRevoked, false))
        .orderBy(asc(bridgeDevices.createdAt))
        .limit(1);
      device = first ?? null;
    }

    const { serverUrl, isProtectedPreview } = resolveServerUrl(req, url);
    let pairToken = "SEU_TOKEN_AQUI";
    if (device) {
      try {
        pairToken = decryptSecret(device.tokenEncrypted);
      } catch {
        pairToken = "ROTACIONE_O_TOKEN_NO_PAINEL";
      }
    }
    const deviceName = device?.name || "Meu Notebook";

    const bundle = {
      python: {
        key: "python",
        filename: "koda_bridge.py",
        language: "python",
        description: "Agente principal Python (já vem com URL e token configurados)",
        content: generatePythonBridge({ serverUrl, pairToken, deviceName }),
      },
      app: {
        key: "app",
        filename: "KODA-App.bat",
        language: "batch",
        description: "Abre o KODA como janela de app no Windows (Edge/Chrome --app) + Ponte",
        content: generateWindowsAppLauncherBat(serverUrl),
      },
      win: {
        key: "win",
        filename: "instalar-koda.bat",
        language: "batch",
        description: "Instalador automático Windows (instala dependências Python + Roblox plugin)",
        content: generateWindowsInstallerBat(),
      },
      unix: {
        key: "unix",
        filename: "instalar-koda.sh",
        language: "bash",
        description: "Instalador automático macOS e Linux",
        content: generateUnixInstallerSh(),
      },
      roblox: {
        key: "roblox",
        filename: "KodaSync.lua",
        language: "lua",
        description: "Plugin oficial para sincronizar scripts no Roblox Studio",
        content: generateRobloxPluginLua(),
      },
      requirements: {
        key: "requirements",
        filename: "requirements.txt",
        language: "text",
        description: "Lista de dependências Python opcionais",
        content: generateRequirementsTxt(),
      },
      readme: {
        key: "readme",
        filename: "LEIA-ME.txt",
        language: "text",
        description: "Guia rápido de instalação",
        content: generateReadmeTxt(serverUrl),
      },
    } as const;

    const offlinePs1 = buildOfflinePowerShellInstaller(
      [
        bundle.python,
        bundle.app,
        bundle.win,
        bundle.roblox,
        bundle.requirements,
        bundle.readme,
      ],
      serverUrl
    );

    if (file === "all") {
      return Response.json(
        {
          serverUrl,
          isProtectedPreview,
          deviceId: device?.id ?? null,
          deviceName,
          files: Object.values(bundle),
          offlinePs1,
        },
        {
          headers: {
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }

    if (file === "offline-ps1") {
      return new Response(offlinePs1, {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": isInline
            ? 'inline; filename="instalar-koda-offline.ps1"'
            : 'attachment; filename="instalar-koda-offline.ps1"',
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    if (file === "zip") {
      const zipBytes = createZipArchive([
        { name: "koda-ponte-local/koda_bridge.py", content: bundle.python.content },
        { name: "koda-ponte-local/KODA-App.bat", content: bundle.app.content },
        { name: "koda-ponte-local/instalar-koda.bat", content: bundle.win.content },
        { name: "koda-ponte-local/instalar-koda.sh", content: bundle.unix.content },
        { name: "koda-ponte-local/KodaSync.lua", content: bundle.roblox.content },
        { name: "koda-ponte-local/requirements.txt", content: bundle.requirements.content },
        { name: "koda-ponte-local/LEIA-ME.txt", content: bundle.readme.content },
      ]);
      return new Response(Buffer.from(zipBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": 'attachment; filename="koda-ponte-local.zip"',
          "Content-Length": String(zipBytes.byteLength),
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const entry = bundle[file as keyof typeof bundle];
    if (!entry) {
      return Response.json({ error: "Arquivo desconhecido." }, { status: 400 });
    }

    const disposition = isInline
      ? `inline; filename="${entry.filename}"`
      : `attachment; filename="${entry.filename}"`;

    return new Response(entry.content, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": disposition,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    console.error("[GET /api/bridge/download]", err);
    return Response.json(
      { error: "Erro ao gerar arquivo da Ponte Local." },
      { status: 500 }
    );
  }
}
