const { app, BrowserWindow, Menu, ipcMain, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const CONFIG_PATH = path.join(app.getPath("userData"), "koda-config.json");
const DEFAULT_URL = process.env.KODA_URL || "https://01a27ece-4369-7af5-ae65-6214a6acb2ce.arena.site";

let mainWindow = null;
let bridgeProc = null;
let bridgeLog = [];

function readConfig() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
      return {
        serverUrl:
          typeof parsed.serverUrl === "string" && parsed.serverUrl.trim()
            ? parsed.serverUrl.trim()
            : "",
        autoStartBridge: parsed.autoStartBridge !== false,
      };
    }
  } catch {
    // ignore corrupt config
  }
  return { serverUrl: "", autoStartBridge: true };
}

function writeConfig(cfg) {
  try {
    fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), "utf8");
  } catch {
    // ignore write error
  }
}

function findBridgeScript() {
  const candidates = [
    ...(process.env.PORTABLE_EXECUTABLE_DIR
      ? [path.join(process.env.PORTABLE_EXECUTABLE_DIR, "koda_bridge.py")]
      : []),
    path.join(path.dirname(process.execPath), "koda_bridge.py"),
    path.join(process.cwd(), "koda_bridge.py"),
    path.join(os.homedir(), "Koda", "koda_bridge.py"),
    path.join(os.homedir(), "Downloads", "koda-ponte-local", "koda_bridge.py"),
    path.join(os.homedir(), "Downloads", "koda_bridge.py"),
    path.join(os.homedir(), "Desktop", "koda_bridge.py"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function pushBridgeLog(line) {
  const clean = String(line || "").trim();
  if (!clean) return;
  bridgeLog.push(clean);
  if (bridgeLog.length > 40) bridgeLog = bridgeLog.slice(-40);
}

function startBridge() {
  if (bridgeProc && !bridgeProc.killed) {
    return { ok: true, running: true, message: "Ponte Local já está rodando." };
  }
  const script = findBridgeScript();
  if (!script) {
    return {
      ok: false,
      running: false,
      message:
        "koda_bridge.py não encontrado. Salve-o em %USERPROFILE%\\Koda\\koda_bridge.py (ou na mesma pasta do KODA .exe).",
    };
  }

  const pyCmd = process.platform === "win32" ? "python" : "python3";
  try {
    bridgeProc = spawn(pyCmd, [script], {
      cwd: path.dirname(script),
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    bridgeProc.stdout.on("data", (d) => pushBridgeLog(d.toString("utf8")));
    bridgeProc.stderr.on("data", (d) => pushBridgeLog(d.toString("utf8")));
    bridgeProc.on("exit", (code) => {
      pushBridgeLog(`Ponte encerrada (código ${code}).`);
      bridgeProc = null;
    });
    return { ok: true, running: true, script, message: `Iniciado: ${script}` };
  } catch (err) {
    bridgeProc = null;
    return { ok: false, running: false, message: String(err) };
  }
}

function stopBridge() {
  if (bridgeProc && !bridgeProc.killed) {
    try {
      bridgeProc.kill();
    } catch {
      // ignore
    }
    bridgeProc = null;
  }
}

function normalizeUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin + (parsed.pathname === "/" ? "" : parsed.pathname);
  } catch {
    return null;
  }
}

function openLauncher(errorMessage = "") {
  if (!mainWindow) return;
  const q = errorMessage ? { error: errorMessage } : undefined;
  mainWindow.loadFile(path.join(__dirname, "launcher.html"), { query: q });
}

function loadServerUrl(url) {
  if (!mainWindow) return;
  mainWindow.loadURL(url).catch((err) => {
    openLauncher(`Não foi possível conectar em ${url} (${err.message}).`);
  });
}

function buildMenu() {
  const template = [
    {
      label: "KODA",
      submenu: [
        {
          label: "Configurar Servidor / Ponte Local",
          accelerator: "CmdOrCtrl+,",
          click: () => openLauncher(),
        },
        {
          label: "Iniciar Ponte Local (koda_bridge.py)",
          click: () => startBridge(),
        },
        {
          label: "Parar Ponte Local",
          click: () => stopBridge(),
        },
        { type: "separator" },
        { label: "Recarregar", accelerator: "CmdOrCtrl+R", role: "reload" },
        { label: "Tela Cheia", accelerator: "F11", role: "togglefullscreen" },
        {
          label: "Abrir no Navegador",
          click: () => {
            const cfg = readConfig();
            shell.openExternal(cfg.serverUrl || DEFAULT_URL);
          },
        },
        { type: "separator" },
        { label: "Ferramentas de Desenvolvedor", role: "toggleDevTools" },
        { label: "Sair", accelerator: "Alt+F4", role: "quit" },
      ],
    },
    {
      label: "Editar",
      submenu: [
        { role: "undo", label: "Desfazer" },
        { role: "redo", label: "Refazer" },
        { type: "separator" },
        { role: "cut", label: "Recortar" },
        { role: "copy", label: "Copiar" },
        { role: "paste", label: "Colar" },
        { role: "selectAll", label: "Selecionar tudo" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: "KODA — Agente de IA",
    backgroundColor: "#09090B",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Grant microphone, clipboard, and notification permissions for KODA voice/UI
  mainWindow.webContents.session.setPermissionRequestHandler(
    (_wc, permission, callback) => {
      const allowed = new Set([
        "media",
        "microphone",
        "clipboard-read",
        "clipboard-sanitized-write",
        "notifications",
      ]);
      callback(allowed.has(permission));
    }
  );

  // Open external http/https links in default OS browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.webContents.on("did-fail-load", (_ev, errorCode, errorDesc, url) => {
    if (errorCode === -3 || !url || url.startsWith("file://")) return;
    openLauncher(`Falha ao carregar ${url}: ${errorDesc}`);
  });

  const cfg = readConfig();
  if (cfg.autoStartBridge) {
    startBridge();
  }

  if (cfg.serverUrl) {
    loadServerUrl(cfg.serverUrl);
  } else {
    openLauncher();
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("koda:get-config", () => {
  const cfg = readConfig();
  return {
    ...cfg,
    defaultUrl: DEFAULT_URL,
    bridgeScript: findBridgeScript(),
    bridgeRunning: Boolean(bridgeProc && !bridgeProc.killed),
    bridgeLog: bridgeLog.slice(-10),
  };
});

ipcMain.handle("koda:save-and-open", (_ev, payload) => {
  const url = normalizeUrl(payload?.serverUrl);
  if (!url) {
    return { ok: false, error: "URL inválida. Use http:// ou https://." };
  }
  const autoStartBridge = payload?.autoStartBridge !== false;
  writeConfig({ serverUrl: url, autoStartBridge });
  if (autoStartBridge) startBridge();
  loadServerUrl(url);
  return { ok: true };
});

ipcMain.handle("koda:start-bridge", () => startBridge());
ipcMain.handle("koda:stop-bridge", () => {
  stopBridge();
  return { ok: true, running: false };
});
ipcMain.handle("koda:open-external", (_ev, url) => {
  if (/^https?:\/\//i.test(String(url || ""))) shell.openExternal(url);
});

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    buildMenu();
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on("before-quit", () => stopBridge());
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
