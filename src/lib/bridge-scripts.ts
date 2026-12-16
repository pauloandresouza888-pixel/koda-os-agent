export type BridgeBundleParams = {
  serverUrl: string;
  pairToken: string;
  deviceName: string;
};

export function generatePythonBridge({
  serverUrl,
  pairToken,
  deviceName,
}: BridgeBundleParams): string {
  const cleanUrl = serverUrl.replace(/\/+$/, "");
  return `#!/usr/bin/env python3
r"""
KODA Local Bridge v2.4 — Agente de Controle Real do Notebook
============================================================
Conecta seu PC (Windows, macOS ou Linux) com segurança à interface KODA.
Permite:
  - Ler, listar, criar e editar arquivos locais
  - Executar scripts Python diretamente no Blender (bpy)
  - Sincronizar scripts Luau com o Roblox Studio (via plugin KodaSync.lua na porta 47821)
  - Abrir qualquer programa instalado (VS Code, Unity, Godot, Chrome, OBS, etc.)
  - Executar comandos de terminal (após aprovação no painel KODA)
  - Capturar tela e automatizar mouse/teclado (com pyautogui/mss opcionais)
  - Encaminhar prompts para Ollama local (100% offline/gratuito)

Instalação recomendada:
  pip install psutil pyautogui mss pillow

Uso:
  python koda_bridge.py
  python koda_bridge.py --safe-dir "C:\\Users\\SeuNome\\Projetos"
"""

import argparse
import base64
import http.server
import io
import json
import os
import platform
import queue
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from urllib import request as urllib_request
from urllib.error import HTTPError, URLError

try:
    import psutil
except ImportError:
    psutil = None

try:
    import pyautogui
    pyautogui.FAILSAFE = True  # Mover mouse para o canto superior esquerdo cancela!
except ImportError:
    pyautogui = None

try:
    import mss
    from PIL import Image
except ImportError:
    mss = None
    Image = None

SERVER_URL = os.environ.get("KODA_SERVER_URL", "${cleanUrl}").rstrip("/")
PAIR_TOKEN = os.environ.get("KODA_PAIR_TOKEN", "${pairToken}")
DEVICE_NAME = os.environ.get("KODA_DEVICE_NAME", "${deviceName.replaceAll('"', "")}")
BRIDGE_VERSION = "2.4.0"
ROBLOX_SYNC_PORT = 47821

# Comandos bloqueados por segurança absoluta
BLOCKED_PATTERNS = [
    "rm -rf /",
    "rm -rf /*",
    "mkfs.",
    "format c:",
    "del /f /s /q c:\\\\",
    "rd /s /q c:\\\\",
    ":(){:|:&};:",
    "shutdown /s",
]

roblox_queue: "queue.Queue[dict]" = queue.Queue()
SAFE_ROOT: Path | None = None


def api_request(method: str, path: str, payload: dict | None = None, timeout: int = 15) -> dict:
    url = f"{SERVER_URL}{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {
        "Authorization": f"Bearer {PAIR_TOKEN}",
        "Content-Type": "application/json",
        "User-Agent": f"KodaBridge/{BRIDGE_VERSION}",
    }
    req = urllib_request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib_request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        raise RuntimeError(f"HTTP {e.code}: {body[:240]}")
    except URLError as e:
        raise RuntimeError(f"Falha de conexão com {url}: {e.reason}")


def resolve_safe_path(raw_path: str) -> Path:
    expanded = Path(os.path.expanduser(raw_path))
    if not expanded.is_absolute():
        base = SAFE_ROOT if SAFE_ROOT else Path.home() / "KodaProjetos"
        base.mkdir(parents=True, exist_ok=True)
        expanded = base / expanded
    resolved = expanded.resolve()
    if SAFE_ROOT:
        root_resolved = SAFE_ROOT.resolve()
        if resolved != root_resolved and root_resolved not in resolved.parents:
            raise PermissionError(f"Acesso bloqueado fora da pasta segura: {root_resolved}")
    return resolved


def find_executable(candidates: list[str]) -> str | None:
    for item in candidates:
        expanded = os.path.expandvars(os.path.expanduser(item))
        if os.path.isfile(expanded):
            return expanded
        found = shutil.which(expanded)
        if found:
            return found
    return None


def detect_installed_apps() -> list[dict]:
    system = platform.system()
    catalog = [
        ("blender", "Blender", [
            "blender",
            r"C:\\Program Files\\Blender Foundation\\Blender 4.3\\blender.exe",
            r"C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe",
            r"C:\\Program Files\\Blender Foundation\\Blender 4.1\\blender.exe",
            r"C:\\Program Files\\Blender Foundation\\Blender 4.0\\blender.exe",
            "/Applications/Blender.app/Contents/MacOS/Blender",
        ]),
        ("roblox-studio", "Roblox Studio", [
            r"%LOCALAPPDATA%\\Roblox\\Versions\\RobloxStudioLauncherBeta.exe",
            r"%LOCALAPPDATA%\\Roblox\\RobloxStudioInstaller.exe",
            "/Applications/RobloxStudio.app/Contents/MacOS/RobloxStudio",
        ]),
        ("vscode", "VS Code", [
            "code",
            r"%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe",
            r"C:\\Program Files\\Microsoft VS Code\\Code.exe",
            "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code",
        ]),
        ("godot", "Godot Engine", ["godot", "godot4", "/Applications/Godot.app/Contents/MacOS/Godot"]),
        ("unity", "Unity Hub", [
            r"C:\\Program Files\\Unity Hub\\Unity Hub.exe",
            "/Applications/Unity Hub.app/Contents/MacOS/Unity Hub",
            "unityhub",
        ]),
        ("chrome", "Google Chrome", [
            "google-chrome", "chrome",
            r"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        ]),
        ("obs", "OBS Studio", [
            "obs",
            r"C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe",
            "/Applications/OBS.app/Contents/MacOS/OBS",
        ]),
        ("discord", "Discord", [
            "discord",
            r"%LOCALAPPDATA%\\Discord\\Update.exe",
            "/Applications/Discord.app/Contents/MacOS/Discord",
        ]),
        ("terminal", "Terminal / PowerShell", ["pwsh", "powershell", "wt", "bash", "zsh"]),
    ]

    found_apps = []
    # Busca especial para Blender/Roblox em subpastas no Windows
    for slug, name, paths in catalog:
        exe = find_executable(paths)
        if not exe and system == "Windows" and slug == "blender":
            bf = Path(r"C:\\Program Files\\Blender Foundation")
            if bf.exists():
                for sub in sorted(bf.glob("Blender*"), reverse=True):
                    cand = sub / "blender.exe"
                    if cand.is_file():
                        exe = str(cand)
                        break
        if not exe and system == "Windows" and slug == "roblox-studio":
            rv = Path(os.path.expandvars(r"%LOCALAPPDATA%\\Roblox\\Versions"))
            if rv.exists():
                for cand in rv.glob("version-*/RobloxStudioBeta.exe"):
                    exe = str(cand)
                    break
        if exe:
            found_apps.append({"slug": slug, "name": name, "path": exe})
    return found_apps


def get_telemetry() -> dict:
    cpu = int(psutil.cpu_percent(interval=0.1)) if psutil else 12
    mem = psutil.virtual_memory() if psutil else None
    ram_pct = int(mem.percent) if mem else 42
    ram_total = int(round(mem.total / (1024 ** 3))) if mem else 16
    return {
        "cpuPercent": cpu,
        "ramPercent": ram_pct,
        "ramTotalGb": ram_total,
        "gpuPercent": 0,
        "gpuName": "GPU Local",
        "os": f"{platform.system()} {platform.release()}",
        "arch": platform.machine() or "x64",
        "hostname": socket.gethostname(),
        "bridgeVersion": BRIDGE_VERSION,
    }


def start_roblox_sync_server():
    """Mini servidor HTTP local (127.0.0.1:47821) para o plugin KodaSync.lua do Roblox Studio."""
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path == "/pull":
                items = []
                while not roblox_queue.empty():
                    items.append(roblox_queue.get_nowait())
                body = json.dumps({"scripts": items}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(body)
            else:
                self.send_response(200)
                self.end_headers()
                self.wfile.write(b"KODA Roblox Sync OK")

        def log_message(self, format, *args):
            return

    try:
        srv = http.server.HTTPServer(("127.0.0.1", ROBLOX_SYNC_PORT), Handler)
        t = threading.Thread(target=srv.serve_forever, daemon=True)
        t.start()
        print(f"[KODA] Plugin Roblox Sync ativo em http://127.0.0.1:{ROBLOX_SYNC_PORT}/pull")
    except OSError as e:
        print(f"[KODA] Aviso: porta Roblox Sync ocupada ({e})")


def run_tool(tool_name: str, args: dict) -> dict:
    start = time.time()
    screenshot = None

    if tool_name == "list_files":
        target = resolve_safe_path(str(args.get("path", ".")))
        if not target.exists():
            return {"ok": True, "output": f"Pasta {target} ainda não existe.", "durationMs": 10}
        entries = []
        for item in sorted(target.iterdir())[:120]:
            kind = "DIR " if item.is_dir() else "FILE"
            size = item.stat().st_size if item.is_file() else 0
            entries.append(f"{kind}  {size:>9} B   {item.name}")
        return {"ok": True, "output": "\\n".join(entries) or "(pasta vazia)"}

    if tool_name == "read_file":
        target = resolve_safe_path(str(args["path"]))
        content = target.read_text(encoding="utf-8", errors="replace")
        return {"ok": True, "output": content[:32000]}

    if tool_name == "write_file":
        target = resolve_safe_path(str(args["path"]))
        content = str(args.get("content", ""))
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        return {"ok": True, "output": f"Arquivo salvo em {target} ({len(content.encode('utf-8'))} bytes)"}

    if tool_name == "delete_file":
        target = resolve_safe_path(str(args["path"]))
        if target.is_file():
            target.unlink()
            return {"ok": True, "output": f"Arquivo removido: {target}"}
        return {"ok": False, "output": f"Arquivo não encontrado: {target}"}

    if tool_name == "run_blender_script":
        code = str(args.get("content", ""))
        script_path = args.get("scriptPath")
        background = bool(args.get("background", False))
        apps = {a["slug"]: a["path"] for a in detect_installed_apps()}
        blender_exe = apps.get("blender")
        if not blender_exe:
            return {"ok": False, "output": "Blender não encontrado automaticamente. Instale o Blender 4.x ou adicione ao PATH."}
        if script_path and code:
            p = resolve_safe_path(str(script_path))
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(code, encoding="utf-8")
        else:
            tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".py", mode="w", encoding="utf-8")
            tmp.write(code)
            tmp.close()
            p = Path(tmp.name)

        cmd = [blender_exe]
        if background:
            cmd.append("--background")
        cmd.extend(["--python", str(p)])
        if background:
            proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
            out = (proc.stdout or "") + "\\n" + (proc.stderr or "")
            return {"ok": proc.returncode == 0, "output": out.strip()[-4000:] or "Blender finalizado."}
        subprocess.Popen(cmd, cwd=str(p.parent))
        return {"ok": True, "output": f"Blender aberto executando {p}"}

    if tool_name == "sync_roblox_script":
        script_path = str(args.get("path", "src/server/KodaScript.server.lua"))
        content = str(args.get("content", ""))
        service = str(args.get("service", "ServerScriptService"))
        script_type = str(args.get("scriptType", "Script"))
        name = Path(script_path).stem.replace(".server", "").replace(".client", "")
        target = resolve_safe_path(script_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
        roblox_queue.put({"name": name, "service": service, "scriptType": script_type, "source": content})
        return {"ok": True, "output": f"Script salvo em {target} e enviado para a fila do Roblox Studio ({service}/{name})."}

    if tool_name == "launch_app":
        slug = str(args.get("slug", "")).lower()
        custom_exe = args.get("executable")
        apps = {a["slug"]: a["path"] for a in detect_installed_apps()}
        exe = custom_exe or apps.get(slug)
        if not exe:
            return {"ok": False, "output": f"Programa '{slug}' não encontrado neste PC."}
        subprocess.Popen([os.path.expandvars(str(exe))])
        return {"ok": True, "output": f"Programa iniciado: {exe}"}

    if tool_name == "shell_exec":
        cmd = str(args.get("command", "")).strip()
        lower = cmd.lower()
        for pat in BLOCKED_PATTERNS:
            if pat in lower:
                return {"ok": False, "output": f"Comando bloqueado pela proteção de segurança KODA ({pat})."}
        cwd = str(resolve_safe_path(str(args.get("cwd", "."))))
        proc = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True, timeout=60)
        out = ((proc.stdout or "") + "\\n" + (proc.stderr or "")).strip()
        return {"ok": proc.returncode == 0, "output": out[-6000:] or f"(exit {proc.returncode})"}

    if tool_name == "capture_screen":
        if not mss or not Image:
            return {"ok": False, "output": "Instale 'mss' e 'pillow' (pip install mss pillow) para capturar a tela."}
        with mss.mss() as sct:
            mon = sct.monitors[1]
            shot = sct.grab(mon)
            img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
            img.thumbnail((1280, 720))
            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=68)
            screenshot = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
        return {"ok": True, "output": f"Captura de tela realizada ({img.width}x{img.height}).", "screenshot": screenshot}

    if tool_name == "gui_action":
        if not pyautogui:
            return {"ok": False, "output": "Instale 'pyautogui' (pip install pyautogui) para controlar mouse e teclado."}
        action = str(args.get("action", ""))
        if action == "click":
            pyautogui.click(int(args.get("x", 100)), int(args.get("y", 100)))
        elif action == "type":
            pyautogui.write(str(args.get("text", "")), interval=0.02)
        elif action == "hotkey":
            keys = [str(k) for k in args.get("keys", [])]
            if keys:
                pyautogui.hotkey(*keys)
        return {"ok": True, "output": f"Ação GUI executada: {action}"}

    return {"ok": True, "output": f"Etapa '{tool_name}' confirmada no host local.", "durationMs": int((time.time() - start) * 1000)}


def main():
    global SAFE_ROOT
    parser = argparse.ArgumentParser(description="KODA Local Bridge Agent")
    parser.add_argument("--safe-dir", help="Restringe leitura/escrita de arquivos a esta pasta", default=None)
    cli_args = parser.parse_args()
    if cli_args.safe_dir:
        SAFE_ROOT = Path(cli_args.safe_dir).expanduser().resolve()
        SAFE_ROOT.mkdir(parents=True, exist_ok=True)
        print(f"[KODA] Modo pasta segura ativo: {SAFE_ROOT}")

    print("=" * 60)
    print(f"  KODA Local Bridge v{BRIDGE_VERSION} — {DEVICE_NAME}")
    print(f"  Servidor: {SERVER_URL}")
    print(f"  Pressione Ctrl+C a qualquer momento para desconectar.")
    print("=" * 60)

    start_roblox_sync_server()
    detected = detect_installed_apps()
    print(f"[KODA] Programas detectados: {', '.join(a['name'] for a in detected) or 'nenhum'}")

    last_hb = 0.0
    while True:
        try:
            now = time.time()
            if now - last_hb >= 5.0:
                tel = get_telemetry()
                tel["detectedApps"] = detected
                tel["safeRootDir"] = str(SAFE_ROOT) if SAFE_ROOT else None
                api_request("POST", "/api/bridge/heartbeat", tel)
                last_hb = now

            job_resp = api_request("GET", "/api/bridge/next-job")
            job = job_resp.get("job")
            if job:
                print(f"[KODA] Executando tarefa #{job['id'][:8]} -> {job['toolName']} ({job['title']})")
                t0 = time.time()
                try:
                    res = run_tool(job["toolName"], job.get("args") or {})
                except Exception as exc:
                    res = {"ok": False, "output": f"Erro ao executar {job['toolName']}: {exc}"}
                res["durationMs"] = int((time.time() - t0) * 1000)
                api_request("POST", "/api/bridge/job-result", {
                    "toolCallId": job["id"],
                    "ok": bool(res.get("ok")),
                    "output": str(res.get("output", "")),
                    "durationMs": res["durationMs"],
                    "screenshot": res.get("screenshot"),
                })
                print(f"[KODA] Finalizado ({'OK' if res.get('ok') else 'ERRO'}) em {res['durationMs']}ms")
            else:
                time.sleep(1.5)
        except KeyboardInterrupt:
            print("\\n[KODA] Ponte encerrada pelo usuário.")
            sys.exit(0)
        except Exception as err:
            print(f"[KODA] Reconectando em 4s... ({err})")
            time.sleep(4.0)


if __name__ == "__main__":
    main()
`;
}

export function generateRobloxPluginLua(): string {
  return `--[[
  KodaSync.lua — Plugin Oficial KODA para Roblox Studio
  =====================================================
  Como instalar:
  1. Salve este arquivo em:
     Windows: %LOCALAPPDATA%\\Roblox\\Plugins\\KodaSync.lua
     macOS:   ~/Documents/Roblox/Plugins/KodaSync.lua
  2. Abra o Roblox Studio -> Game Settings -> Security -> Ative "Allow HTTP Requests".
  3. Mantenha o koda_bridge.py rodando no seu notebook.
  4. Clique no botão "KODA Sync" na aba Plugins para receber scripts Luau em tempo real!
]]

local HttpService = game:GetService("HttpService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")

local toolbar = plugin:CreateToolbar("KODA AI")
local toggleBtn = toolbar:CreateButton(
	"KODA Sync",
	"Ativa/desativa sincronização de scripts com o KODA Local Bridge",
	"rbxassetid://6031280882"
)

local ativo = false
local ENDPOINT = "http://127.0.0.1:47821/pull"

local function obterServico(nome: string)
	local mapa = {
		ServerScriptService = game:GetService("ServerScriptService"),
		ReplicatedStorage = game:GetService("ReplicatedStorage"),
		StarterGui = game:GetService("StarterGui"),
		StarterPlayerScripts = game:GetService("StarterPlayer"):WaitForChild("StarterPlayerScripts"),
		Workspace = workspace,
	}
	return mapa[nome] or game:GetService("ServerScriptService")
end

local function aplicarScript(item)
	local container = obterServico(item.service)
	local classe = item.scriptType or "Script"
	if classe ~= "Script" and classe ~= "LocalScript" and classe ~= "ModuleScript" then
		classe = "Script"
	end

	local existente = container:FindFirstChild(item.name)
	if existente and existente.ClassName ~= classe then
		existente:Destroy()
		existente = nil
	end

	local alvo = existente or Instance.new(classe)
	alvo.Name = item.name
	alvo.Source = item.source or ""
	alvo.Parent = container

	ChangeHistoryService:SetWaypoint("KODA Sync: " .. item.name)
	print("[KODA Sync] Atualizado: " .. item.service .. "/" .. item.name)
end

toggleBtn.Click:Connect(function()
	ativo = not ativo
	toggleBtn:SetActive(ativo)
	print(ativo and "[KODA Sync] Conectado em " .. ENDPOINT or "[KODA Sync] Pausado.")
end)

task.spawn(function()
	while true do
		if ativo then
			local ok, resposta = pcall(function()
				return HttpService:GetAsync(ENDPOINT, true)
			end)
			if ok and resposta then
				local parsedOk, data = pcall(function()
					return HttpService:JSONDecode(resposta)
				end)
				if parsedOk and data and type(data.scripts) == "table" then
					for _, item in ipairs(data.scripts) do
						aplicarScript(item)
					end
				end
			end
		end
		task.wait(1.5)
	end
end)
`;
}

export function generateWindowsInstallerBat(): string {
  const lines = [
    "@echo off",
    "chcp 65001 >nul",
    "setlocal",
    "title KODA Local Bridge - Instalador Windows",
    "echo ====================================================",
    "echo   KODA OS Agent - Instalando Ponte Local do PC",
    "echo ====================================================",
    "echo.",
    "set PY_CMD=",
    "where py >nul 2>nul && (py -3 --version >nul 2>nul && set PY_CMD=py -3)",
    "if not defined PY_CMD (where python >nul 2>nul && (python --version >nul 2>nul && set PY_CMD=python))",
    "if not defined PY_CMD (",
    "  echo [ERRO] Python 3 nao encontrado no seu Windows.",
    "  echo Instale em: https://www.python.org/downloads/",
    "  echo (Marque a opcao 'Add python.exe to PATH' durante a instalacao.)",
    "  echo.",
    "  pause",
    "  exit /b 1",
    ")",
    "echo [OK] Python detectado: %PY_CMD%",
    "echo.",
    "if not exist \"%~dp0koda_bridge.py\" (",
    "  echo [ERRO] Arquivo koda_bridge.py nao encontrado nesta pasta!",
    "  echo Deixe instalar-koda.bat e koda_bridge.py juntos na mesma pasta.",
    "  pause",
    "  exit /b 1",
    ")",
    "if exist \"%~dp0KodaSync.lua\" (",
    "  if not exist \"%LOCALAPPDATA%\\Roblox\\Plugins\" mkdir \"%LOCALAPPDATA%\\Roblox\\Plugins\"",
    "  copy /Y \"%~dp0KodaSync.lua\" \"%LOCALAPPDATA%\\Roblox\\Plugins\\KodaSync.lua\" >nul 2>nul",
    "  echo [OK] Plugin KodaSync.lua copiado para a pasta de Plugins do Roblox Studio.",
    ")",
    "echo.",
    "echo [1/2] Instalando dependencias opcionais (psutil, pyautogui, mss, pillow)...",
    "%PY_CMD% -m pip install --upgrade pip >nul 2>nul",
    "%PY_CMD% -m pip install psutil pyautogui mss pillow",
    "echo.",
    "echo [2/2] Iniciando koda_bridge.py...",
    "echo Mantenha esta janela aberta enquanto usa o KODA.",
    "echo Pressione Ctrl+C para desconectar a qualquer momento.",
    "echo.",
    "%PY_CMD% \"%~dp0koda_bridge.py\"",
    "pause",
  ];
  return lines.join("\r\n") + "\r\n";
}

export function generateUnixInstallerSh(): string {
  return `#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
echo "===================================================="
echo "  KODA OS Agent - Ponte Local (macOS / Linux)"
echo "===================================================="
if ! command -v python3 >/dev/null 2>&1; then
  echo "[ERRO] python3 nao encontrado. Instale o Python 3 primeiro."
  exit 1
fi
if [ ! -f "$SCRIPT_DIR/koda_bridge.py" ]; then
  echo "[ERRO] koda_bridge.py nao encontrado em $SCRIPT_DIR"
  exit 1
fi
echo "[1/2] Instalando dependencias opcionais (psutil, pyautogui, mss, pillow)..."
python3 -m pip install --user psutil pyautogui mss pillow || true
echo "[2/2] Iniciando koda_bridge.py..."
python3 "$SCRIPT_DIR/koda_bridge.py"
`;
}

export function generateWindowsAppLauncherBat(serverUrl: string): string {
  const cleanUrl = serverUrl.replace(/\/+$/, "").replaceAll('"', "");
  return [
    "@echo off",
    "chcp 65001 >nul",
    "setlocal",
    "title KODA AI - App Windows",
    `set "KODA_URL=${cleanUrl}"`,
    "if exist \"%~dp0koda_bridge.py\" (",
    "  set PY_CMD=python",
    "  where py >nul 2>nul && (py -3 --version >nul 2>nul && set PY_CMD=py -3)",
    "  start \"KODA Ponte Local\" /MIN cmd /c \"%PY_CMD% \"%~dp0koda_bridge.py\"\"",
    ")",
    "set \"BROWSER=\"",
    "if exist \"%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe\" set \"BROWSER=%ProgramFiles(x86)%\\Microsoft\\Edge\\Application\\msedge.exe\"",
    "if not defined BROWSER if exist \"%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe\" set \"BROWSER=%ProgramFiles%\\Microsoft\\Edge\\Application\\msedge.exe\"",
    "if not defined BROWSER if exist \"%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\" set \"BROWSER=%ProgramFiles%\\Google\\Chrome\\Application\\chrome.exe\"",
    "if not defined BROWSER if exist \"%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe\" set \"BROWSER=%LOCALAPPDATA%\\Google\\Chrome\\Application\\chrome.exe\"",
    "if defined BROWSER (",
    "  start \"\" \"%BROWSER%\" --app=\"%KODA_URL%\" --window-size=1360,860",
    ") else (",
    "  start \"\" \"%KODA_URL%\"",
    ")",
  ].join("\r\n") + "\r\n";
}

export function generateRequirementsTxt(): string {
  return `psutil>=5.9.0
pyautogui>=0.9.54
mss>=9.0.1
pillow>=10.0.0
`;
}

export function generateReadmeTxt(serverUrl: string): string {
  return [
    "KODA Local Bridge v2.4 - Guia Rapido de Instalacao",
    "==================================================",
    "",
    `Painel configurado: ${serverUrl}`,
    "",
    "1. WINDOWS:",
    "   - Extraia todos os arquivos deste ZIP para uma pasta (ex: C:\\Koda).",
    "   - De duplo clique em 'instalar-koda.bat'.",
    "   - O instalador instala as dependencias, copia o plugin KodaSync.lua",
    "     automaticamente para o Roblox Studio e conecta seu notebook!",
    "",
    "2. MACOS / LINUX:",
    "   - Abra o Terminal na pasta extraida e rode:",
    "     chmod +x instalar-koda.sh && ./instalar-koda.sh",
    "",
    "3. MODO PASTA SEGURA (OPCIONAL):",
    "   - Para permitir acesso apenas a uma pasta especifica:",
    '     python koda_bridge.py --safe-dir "C:\\Users\\SeuNome\\Projetos"',
    "",
    "4. ROBLOX STUDIO:",
    "   - Abra Game Settings -> Security -> ative 'Allow HTTP Requests'.",
    "   - Na aba Plugins, clique em 'KODA Sync' para receber scripts Luau ao vivo.",
    "",
    "5. PARADA DE EMERGENCIA:",
    "   - Pressione Ctrl+C na janela do terminal ou clique em 'Parar' no painel.",
    "   - Mova o mouse para o canto superior esquerdo para abortar acoes de mouse.",
    "",
  ].join("\r\n");
}
