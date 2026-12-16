import { db } from "@/db";
import {
  agentRuns,
  appSettings,
  auditLogs,
  bridgeDevices,
  DEFAULT_PERMISSIONS,
  macros,
  managedApps,
  messages,
  projects,
  threads,
  toolCalls,
  workspaceFiles,
} from "@/db/schema";
import { generateBridgeToken } from "@/lib/crypto";
import { formatUnifiedDiff } from "@/lib/diff";
import {
  BLENDER_KATANA_PY,
  HTML5_SPACE_GAME,
  ORGANIZE_DOWNLOADS_PY,
  ROBLOX_LEADERSTATS_LUA,
  ROBLOX_OBBY_BUILDER_LUA,
  ROBLOX_ROJO_JSON,
} from "@/lib/templates";
import { count } from "drizzle-orm";

const globalForSeed = globalThis as typeof globalThis & {
  __kodaSeedPromise?: Promise<void>;
  __kodaSeeded?: boolean;
};

async function runSeedInternal() {
  const existingProjects = await db.select({ value: count() }).from(projects);
  if ((existingProjects[0]?.value ?? 0) > 0) {
    globalForSeed.__kodaSeeded = true;
    return;
  }

  // 1. Projetos iniciais
  await db
    .insert(projects)
    .values([
      {
        id: "proj_blender_katana",
        name: "EspadaCyberpunk-3D",
        slug: "espada-cyberpunk-3d",
        description:
          "Modelagem procedural em Blender (bpy) com materiais PBR emissivos e exportação FBX para jogos.",
        category: "blender",
        localPath: "C:\\Users\\MeuPC\\KodaProjetos\\EspadaCyberpunk-3D",
        isActive: true,
      },
      {
        id: "proj_roblox_obby",
        name: "ObbyGalaxia-Roblox",
        slug: "obby-galaxia-roblox",
        description:
          "Experiência Roblox Studio em Luau com gerador de 18 fases, moedas, DataStore e loja de poderes.",
        category: "roblox",
        localPath: "C:\\Users\\MeuPC\\KodaProjetos\\ObbyGalaxia-Roblox",
        isActive: false,
      },
      {
        id: "proj_nave_arcade",
        name: "NaveArcade-HTML5",
        slug: "nave-arcade-html5",
        description:
          "Jogo arcade espacial jogável direto no navegador em HTML5 Canvas com ondas e partículas.",
        category: "game",
        localPath: "C:\\Users\\MeuPC\\KodaProjetos\\NaveArcade-HTML5",
        isActive: false,
      },
      {
        id: "proj_meu_notebook",
        name: "Meu-Notebook",
        slug: "meu-notebook",
        description:
          "Workspace central de automação do PC, scripts de organização de arquivos e controle de aplicativos.",
        category: "system",
        localPath: "C:\\Users\\MeuPC\\KodaProjetos\\Meu-Notebook",
        isActive: false,
      },
    ])
    .onConflictDoNothing();

  // 2. Arquivos de workspace
  const katanaReadme = `# EspadaCyberpunk-3D\n\nProjeto Blender gerado pelo **KODA OS Agent**.\n\n## Como executar no seu Blender\n1. Conecte a **Ponte Local** na aba *Ponte do PC*.\n2. Ou rode localmente:\n\`\`\`bash\nblender --python scripts/espada_cyberpunk.py\n\`\`\`\n\nO script gera a lâmina chanfrada, fio emissivo esmeralda, guarda octogonal, empunhadura de carbono, iluminação de estúdio e exporta \`exports/espada_cyberpunk.fbx\`.\n`;

  const initialFiles = [
    {
      id: "file_katana_py",
      projectId: "proj_blender_katana",
      path: "scripts/espada_cyberpunk.py",
      language: "python",
      content: BLENDER_KATANA_PY,
      previousContent: "# Script inicial Blender vazio\nimport bpy\n",
      updatedBy: "agent",
    },
    {
      id: "file_katana_readme",
      projectId: "proj_blender_katana",
      path: "README.md",
      language: "markdown",
      content: katanaReadme,
      previousContent: null,
      updatedBy: "agent",
    },
    {
      id: "file_roblox_econ",
      projectId: "proj_roblox_obby",
      path: "src/server/KodaEconomia.server.lua",
      language: "lua",
      content: ROBLOX_LEADERSTATS_LUA,
      previousContent: null,
      updatedBy: "agent",
    },
    {
      id: "file_roblox_obby",
      projectId: "proj_roblox_obby",
      path: "src/server/GerarObbyGalaxia.server.lua",
      language: "lua",
      content: ROBLOX_OBBY_BUILDER_LUA,
      previousContent: null,
      updatedBy: "agent",
    },
    {
      id: "file_roblox_rojo",
      projectId: "proj_roblox_obby",
      path: "default.project.json",
      language: "json",
      content: ROBLOX_ROJO_JSON,
      previousContent: null,
      updatedBy: "agent",
    },
    {
      id: "file_game_index",
      projectId: "proj_nave_arcade",
      path: "index.html",
      language: "html",
      content: HTML5_SPACE_GAME,
      previousContent: null,
      updatedBy: "agent",
    },
    {
      id: "file_pc_organize",
      projectId: "proj_meu_notebook",
      path: "automacoes/organizar_downloads.py",
      language: "python",
      content: ORGANIZE_DOWNLOADS_PY,
      previousContent: null,
      updatedBy: "agent",
    },
  ].map((f) => ({
    ...f,
    sizeBytes: Buffer.byteLength(f.content, "utf8"),
  }));

  await db.insert(workspaceFiles).values(initialFiles).onConflictDoNothing();

  // 3. Programas gerenciados
  await db
    .insert(managedApps)
    .values([
      {
        id: "app_blender",
        slug: "blender",
        name: "Blender",
        category: "3d",
        description:
          "Modelagem 3D, escultura, materiais PBR, animação e renderização via scripts Python (bpy) nativos.",
        executableWindows: "C:\\Program Files\\Blender Foundation\\Blender 4.2\\blender.exe",
        executableMac: "/Applications/Blender.app/Contents/MacOS/Blender",
        executableLinux: "/usr/bin/blender",
        bridgeCapability: "Execução Python bpy + export FBX/GLB",
        accentColor: "#EA7600",
        iconKey: "box",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Modelar uma espada cyberpunk com lâmina emissiva e exportar em FBX",
          "Criar um carro esportivo low-poly para jogo com 4 rodas separadas",
          "Montar um cenário de ilha flutuante estilizada com iluminação de estúdio",
        ],
      },
      {
        id: "app_roblox",
        slug: "roblox-studio",
        name: "Roblox Studio",
        category: "gamedev",
        description:
          "Criação de jogos Roblox em Luau com sincronização instantânea de Scripts, LocalScripts e Modules via KodaSync.lua.",
        executableWindows: "%LOCALAPPDATA%\\Roblox\\Versions\\RobloxStudioLauncherBeta.exe",
        executableMac: "/Applications/RobloxStudio.app",
        executableLinux: null,
        bridgeCapability: "Sync Luau ao vivo via Plugin / Rojo",
        accentColor: "#00A2FF",
        iconKey: "gamepad",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Criar sistema de moedas, leaderstats e loja de poderes em Luau",
          "Gerar um Obby com 18 fases, plataformas móveis e checkpoints",
          "Programar uma espada de combate em Luau com animação e dano",
        ],
      },
      {
        id: "app_vscode",
        slug: "vscode",
        name: "VS Code",
        category: "code",
        description:
          "Editor de código principal para abrir projetos, revisar diffs, depurar e programar em qualquer linguagem.",
        executableWindows: "%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe",
        executableMac: "/Applications/Visual Studio Code.app",
        executableLinux: "/usr/bin/code",
        bridgeCapability: "Abrir pasta/arquivo + CLI",
        accentColor: "#007ACC",
        iconKey: "code",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Abrir o projeto atual no VS Code e criar estrutura de pastas",
          "Revisar e refatorar o código principal corrigindo possíveis bugs",
        ],
      },
      {
        id: "app_godot",
        slug: "godot",
        name: "Godot Engine",
        category: "gamedev",
        description:
          "Engine open-source 2D/3D leve. KODA gera GDScript, cenas, controladores e sistemas de inventário.",
        executableWindows: "godot4.exe",
        executableMac: "/Applications/Godot.app",
        executableLinux: "/usr/bin/godot4",
        bridgeCapability: "Geração GDScript + CLI",
        accentColor: "#478CBF",
        iconKey: "cpu",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Criar script de personagem 3D em GDScript com pulo duplo e dash",
          "Programar máquina de estados para inimigo patrulheiro no Godot",
        ],
      },
      {
        id: "app_unity",
        slug: "unity",
        name: "Unity Hub",
        category: "gamedev",
        description:
          "Desenvolvimento de jogos 3D/2D em C# com MonoBehaviours, física, UI e importação de modelos do Blender.",
        executableWindows: "C:\\Program Files\\Unity Hub\\Unity Hub.exe",
        executableMac: "/Applications/Unity Hub.app",
        executableLinux: "/usr/bin/unityhub",
        bridgeCapability: "Geração C# Scripts + CLI",
        accentColor: "#E4E4E7",
        iconKey: "layers",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Criar controlador FPS em C# com movimentação suave e câmera",
          "Gerar sistema de inventário com ScriptableObject para Unity",
        ],
      },
      {
        id: "app_terminal",
        slug: "terminal",
        name: "Terminal / PowerShell",
        category: "system",
        description:
          "Execução de comandos do sistema, Git, Python, Node.js e automações com aprovação de segurança.",
        executableWindows: "powershell.exe",
        executableMac: "/System/Applications/Utilities/Terminal.app",
        executableLinux: "/usr/bin/bash",
        bridgeCapability: "Shell seguro com aprovação",
        accentColor: "#10B981",
        iconKey: "terminal",
        isInstalled: false,
        isPinned: true,
        quickPrompts: [
          "Organizar minha pasta Downloads por tipo de arquivo",
          "Verificar espaço em disco e processos consumindo mais memória",
        ],
      },
      {
        id: "app_chrome",
        slug: "chrome",
        name: "Google Chrome",
        category: "browser",
        description:
          "Abertura rápida de documentações, prévias locais de jogos web e portais de desenvolvimento.",
        executableWindows: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        executableMac: "/Applications/Google Chrome.app",
        executableLinux: "/usr/bin/google-chrome",
        bridgeCapability: "Abrir URLs + GUI",
        accentColor: "#F59E0B",
        iconKey: "globe",
        isInstalled: false,
        isPinned: false,
        quickPrompts: [
          "Abrir o Chrome na documentação do Blender Python API",
          "Abrir o jogo HTML5 atual no navegador",
        ],
      },
      {
        id: "app_obs",
        slug: "obs",
        name: "OBS Studio",
        category: "media",
        description:
          "Iniciar gravação de gameplay, devlogs de criação de jogos e capturas de tela em alta qualidade.",
        executableWindows: "C:\\Program Files\\obs-studio\\bin\\64bit\\obs64.exe",
        executableMac: "/Applications/OBS.app",
        executableLinux: "/usr/bin/obs",
        bridgeCapability: "Abertura + atalhos GUI",
        accentColor: "#A855F7",
        iconKey: "video",
        isInstalled: false,
        isPinned: false,
        quickPrompts: [
          "Abrir o OBS Studio pronto para gravar meu devlog",
        ],
      },
      {
        id: "app_discord",
        slug: "discord",
        name: "Discord",
        category: "media",
        description: "Abrir Discord para conversar com equipe do jogo ou comunidade.",
        executableWindows: "%LOCALAPPDATA%\\Discord\\Update.exe",
        executableMac: "/Applications/Discord.app",
        executableLinux: "/usr/bin/discord",
        bridgeCapability: "Abertura rápida",
        accentColor: "#5865F2",
        iconKey: "message",
        isInstalled: false,
        isPinned: false,
        quickPrompts: ["Abrir o Discord"],
      },
    ])
    .onConflictDoNothing();

  // 4. Macros de voz
  await db
    .insert(macros)
    .values([
      {
        id: "macro_modo_jogo",
        name: "Modo Criar Jogo",
        voiceTrigger: "modo criar jogo",
        description:
          "Prepara seu ambiente abrindo Blender, Roblox Studio e VS Code e listando os arquivos do projeto atual.",
        category: "gamedev",
        promptTemplate:
          "Ative o modo criar jogo: liste os arquivos do projeto atual, abra o VS Code, o Blender e o Roblox Studio.",
        targetApp: "system",
        stepsPreview: [
          "Listar workspace atual",
          "Abrir VS Code",
          "Abrir Blender",
          "Abrir Roblox Studio",
        ],
        isFavorite: true,
        runCount: 4,
      },
      {
        id: "macro_blender_roblox",
        name: "Katana Blender → FBX",
        voiceTrigger: "criar espada no blender",
        description:
          "Gera o script procedural bpy de uma katana cyberpunk emissiva e prepara a exportação FBX para Roblox Studio.",
        category: "3d",
        promptTemplate:
          "Crie uma espada cyberpunk no Blender com lâmina emissiva esmeralda e exporte em FBX para o Roblox Studio.",
        targetApp: "blender",
        stepsPreview: [
          "Escrever scripts/espada_cyberpunk.py",
          "Validar geometria e materiais PBR",
          "Executar no Blender e exportar FBX",
        ],
        isFavorite: true,
        runCount: 7,
      },
      {
        id: "macro_obby_completo",
        name: "Kit Obby Completo (Roblox)",
        voiceTrigger: "criar obby no roblox",
        description:
          "Gera economia com moedas, DataStore, loja de poderes e pista Obby com 18 fases em Luau.",
        category: "roblox",
        promptTemplate:
          "Crie um kit Obby completo no Roblox Studio com sistema de moedas, leaderstats, loja e pista de 18 fases.",
        targetApp: "roblox",
        stepsPreview: [
          "Escrever KodaEconomia.server.lua",
          "Escrever GerarObbyGalaxia.server.lua",
          "Sincronizar com Roblox Studio via KodaSync",
        ],
        isFavorite: true,
        runCount: 3,
      },
      {
        id: "macro_jogo_nave",
        name: "Gerar Jogo Arcade Jogável",
        voiceTrigger: "criar jogo de nave",
        description:
          "Programa um jogo espacial completo em HTML5 Canvas pronto para jogar instantaneamente no inspetor.",
        category: "gamedev",
        promptTemplate:
          "Programe um jogo arcade espacial jogável em HTML5 Canvas com placar, ondas de inimigos e partículas.",
        targetApp: "game",
        stepsPreview: [
          "Criar index.html jogável",
          "Compilar preview ao vivo",
        ],
        isFavorite: true,
        runCount: 5,
      },
      {
        id: "macro_organizar_pc",
        name: "Organizar Downloads",
        voiceTrigger: "organizar meus downloads",
        description:
          "Gera e executa script seguro que separa arquivos da pasta Downloads em 3D, Código, Imagens, Vídeos e Documentos.",
        category: "sistema",
        promptTemplate:
          "Organize minha pasta Downloads por categoria de arquivo sem sobrescrever nada.",
        targetApp: "system",
        stepsPreview: [
          "Escrever organizar_downloads.py",
          "Pedir aprovação do terminal",
          "Executar organização segura",
        ],
        isFavorite: false,
        runCount: 2,
      },
      {
        id: "macro_captura_tela",
        name: "Ver Tela do Notebook",
        voiceTrigger: "olhar minha tela",
        description:
          "Solicita uma captura instantânea da tela principal do seu notebook via Ponte Local para o inspetor.",
        category: "sistema",
        promptTemplate:
          "Capture a tela atual do meu notebook para revisarmos juntos no inspetor.",
        targetApp: "system",
        stepsPreview: ["Pedir aprovação de captura", "Capturar tela via Ponte Local"],
        isFavorite: false,
        runCount: 1,
      },
    ])
    .onConflictDoNothing();

  // 5. Dispositivo Ponte Local inicial (aguardando pareamento)
  const pair = generateBridgeToken();
  await db
    .insert(bridgeDevices)
    .values({
      id: "dev_notebook_principal",
      name: "Meu Notebook Principal",
      hostname: "aguardando-conexao",
      os: "Windows / macOS / Linux",
      arch: "x64",
      bridgeVersion: "2.4.0",
      tokenHash: pair.hash,
      tokenEncrypted: pair.encrypted,
      tokenPrefix: pair.prefix,
      isRevoked: false,
      cpuPercent: 0,
      ramPercent: 0,
      ramTotalGb: 16,
      gpuPercent: 0,
      gpuName: "Aguardando Ponte Local",
      detectedApps: [],
      lastSeenAt: null,
    })
    .onConflictDoNothing();

  // 6. Configurações globais
  await db
    .insert(appSettings)
    .values({
      id: "default",
      aiProvider: "builtin",
      aiModel: "koda-codex-v2",
      ollamaUrl: "http://127.0.0.1:11434",
      defaultAutonomy: "ask",
      voiceEnabled: true,
      voiceAutoSend: false,
      voiceTtsReply: false,
      voiceWakeWord: "ei koda",
      voiceLanguage: "pt-BR",
      permissions: DEFAULT_PERMISSIONS,
    })
    .onConflictDoNothing();

  // 7. Thread de exemplo com plano de execução + aprovação pendente
  const sampleDiff = formatUnifiedDiff(
    "scripts/espada_cyberpunk.py",
    "# Script inicial Blender vazio\nimport bpy\n",
    BLENDER_KATANA_PY
  );

  await db
    .insert(threads)
    .values([
      {
        id: "thr_demo_katana",
        projectId: "proj_blender_katana",
        title: "Modelar katana cyberpunk no Blender",
        status: "awaiting_approval",
        targetApp: "blender",
        autonomyMode: "ask",
        executionMode: "sandbox",
      },
      {
        id: "thr_demo_roblox",
        projectId: "proj_roblox_obby",
        title: "Sistema de moedas e Obby no Roblox Studio",
        status: "completed",
        targetApp: "roblox",
        autonomyMode: "ask",
        executionMode: "sandbox",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(agentRuns)
    .values([
      {
        id: "run_demo_katana",
        threadId: "thr_demo_katana",
        projectId: "proj_blender_katana",
        prompt:
          "Cria uma espada cyberpunk no Blender com lâmina emissiva esmeralda e exporta em FBX",
        planSummary:
          "Inspecionar workspace, gerar script Python bpy procedural com materiais PBR e executar exportação no Blender após sua aprovação.",
        engine: "koda-codex-v2",
        executionMode: "sandbox",
        status: "awaiting_approval",
      },
      {
        id: "run_demo_roblox",
        threadId: "thr_demo_roblox",
        projectId: "proj_roblox_obby",
        prompt:
          "Cria sistema de moedas com leaderstats e uma pista Obby de 18 fases no Roblox Studio",
        planSummary:
          "Gerar KodaEconomia.server.lua, GerarObbyGalaxia.server.lua e configuração Rojo pronta para sincronizar com o Roblox Studio.",
        engine: "koda-codex-v2",
        executionMode: "sandbox",
        status: "completed",
        completedAt: new Date(),
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(messages)
    .values([
      {
        id: "msg_demo_k1",
        threadId: "thr_demo_katana",
        role: "user",
        content:
          "Cria uma espada cyberpunk no Blender com lâmina emissiva esmeralda e exporta em FBX",
        inputSource: "voice",
      },
      {
        id: "msg_demo_k2",
        threadId: "thr_demo_katana",
        role: "assistant",
        content:
          "Perfeito! Montei o script procedural completo em **Blender Python (`bpy`)** com:\n\n- **Lâmina chanfrada** em titânio escovado com modificador `BEVEL`\n- **Fio de energia emissivo** esmeralda (`Emission Strength: 9.5`)\n- **Guarda octogonal (Tsuba)**, empunhadura em fibra de carbono e 3 anéis de LED\n- **Iluminação de estúdio**, câmera enquadrada e exportação automática para `exports/espada_cyberpunk.fbx`\n\nJá salvei o código em `scripts/espada_cyberpunk.py` (você pode revisar o diff no inspetor à direita). Aguardando apenas sua aprovação para executar no **Blender**.",
        inputSource: "text",
        runId: "run_demo_katana",
      },
      {
        id: "msg_demo_r1",
        threadId: "thr_demo_roblox",
        role: "user",
        content:
          "Cria sistema de moedas com leaderstats e uma pista Obby de 18 fases no Roblox Studio",
        inputSource: "text",
      },
      {
        id: "msg_demo_r2",
        threadId: "thr_demo_roblox",
        role: "assistant",
        content:
          "Tudo pronto para o **Roblox Studio**! Criei e validei os scripts em **Luau**:\n\n- `src/server/KodaEconomia.server.lua` — `leaderstats` (Moedas e Fase), `DataStoreService` com fallback seguro e loja de upgrades (`VelocidadeTurbo`, `SuperPulo`, `TrilhaEsmeralda`).\n- `src/server/GerarObbyGalaxia.server.lua` — gera 18 plataformas estilizadas com bordas neon, checkpoints, blocos móveis com `TweenService` e moedas giratórias coletáveis.\n- `default.project.json` — compatível com Rojo e com o plugin `KodaSync.lua`.",
        inputSource: "text",
        runId: "run_demo_roblox",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(toolCalls)
    .values([
      {
        id: "tc_demo_k1",
        runId: "run_demo_katana",
        threadId: "thr_demo_katana",
        stepOrder: 1,
        toolName: "list_files",
        category: "files",
        title: "Inspecionar arquivos do projeto",
        description: "Verifica estrutura de pastas de EspadaCyberpunk-3D",
        riskLevel: "low",
        requiresApproval: false,
        status: "completed",
        args: { path: "." },
        output: "FILE       42 B   scripts/espada_cyberpunk.py\nFILE      318 B   README.md",
        durationMs: 28,
        completedAt: new Date(),
      },
      {
        id: "tc_demo_k2",
        runId: "run_demo_katana",
        threadId: "thr_demo_katana",
        stepOrder: 2,
        toolName: "write_file",
        category: "blender",
        title: "Escrever scripts/espada_cyberpunk.py",
        description: "Gera malha da katana, materiais PBR e exportador FBX em bpy",
        riskLevel: "low",
        requiresApproval: false,
        status: "completed",
        args: { path: "scripts/espada_cyberpunk.py" },
        output: `Arquivo salvo: scripts/espada_cyberpunk.py (${Buffer.byteLength(BLENDER_KATANA_PY, "utf8")} bytes)`,
        diffPreview: sampleDiff,
        affectedFilePath: "scripts/espada_cyberpunk.py",
        durationMs: 142,
        completedAt: new Date(),
      },
      {
        id: "tc_demo_k3",
        runId: "run_demo_katana",
        threadId: "thr_demo_katana",
        stepOrder: 3,
        toolName: "run_blender_script",
        category: "blender",
        title: "Executar script no Blender & exportar FBX",
        description: "Abre o Blender executando scripts/espada_cyberpunk.py e salva exports/espada_cyberpunk.fbx",
        riskLevel: "medium",
        requiresApproval: true,
        status: "awaiting_approval",
        args: {
          scriptPath: "scripts/espada_cyberpunk.py",
          background: false,
          content: BLENDER_KATANA_PY,
        },
        affectedFilePath: "scripts/espada_cyberpunk.py",
      },
      {
        id: "tc_demo_r1",
        runId: "run_demo_roblox",
        threadId: "thr_demo_roblox",
        stepOrder: 1,
        toolName: "write_file",
        category: "roblox",
        title: "Escrever src/server/KodaEconomia.server.lua",
        description: "Sistema de moedas, DataStore e loja via RemoteEvent",
        riskLevel: "low",
        requiresApproval: false,
        status: "completed",
        args: { path: "src/server/KodaEconomia.server.lua" },
        output: "Script Luau salvo com sucesso.",
        affectedFilePath: "src/server/KodaEconomia.server.lua",
        durationMs: 96,
        completedAt: new Date(),
      },
      {
        id: "tc_demo_r2",
        runId: "run_demo_roblox",
        threadId: "thr_demo_roblox",
        stepOrder: 2,
        toolName: "sync_roblox_script",
        category: "roblox",
        title: "Preparar sync de GerarObbyGalaxia.server.lua",
        description: "Gerador de 18 fases com TweenService e moedas coletáveis",
        riskLevel: "low",
        requiresApproval: false,
        status: "completed",
        args: {
          path: "src/server/GerarObbyGalaxia.server.lua",
          service: "ServerScriptService",
          scriptType: "Script",
        },
        output: "[SANDBOX] Script pronto para envio via KodaSync.lua quando a Ponte Local estiver conectada.",
        affectedFilePath: "src/server/GerarObbyGalaxia.server.lua",
        durationMs: 118,
        completedAt: new Date(),
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(auditLogs)
    .values([
      {
        id: "aud_init_1",
        action: "WORKSPACE_INICIALIZADO",
        actor: "system",
        target: "KODA OS Agent v2.4",
        riskLevel: "low",
        status: "ok",
        details: "Projetos iniciais, catálogo de programas e macros de voz carregados.",
      },
      {
        id: "aud_init_2",
        action: "BRIDGE_TOKEN_GERADO",
        actor: "system",
        target: "Meu Notebook Principal",
        riskLevel: "medium",
        status: "ok",
        details: `Token ${pair.prefix} gerado e armazenado criptografado com AES-256-GCM.`,
      },
    ])
    .onConflictDoNothing();

  globalForSeed.__kodaSeeded = true;
}

export async function ensureSeeded(): Promise<void> {
  if (globalForSeed.__kodaSeeded) return;
  if (!globalForSeed.__kodaSeedPromise) {
    globalForSeed.__kodaSeedPromise = runSeedInternal().catch((err) => {
      globalForSeed.__kodaSeedPromise = undefined;
      throw err;
    });
  }
  return globalForSeed.__kodaSeedPromise;
}
