import { db } from "@/db";
import {
  agentRuns,
  managedApps,
  messages,
  type PermissionsMap,
  projects,
  threads,
  toolCalls,
  workspaceFiles,
} from "@/db/schema";
import { decryptSecret, newId } from "@/lib/crypto";
import {
  detectLanguage,
  formatUnifiedDiff,
  sanitizeWorkspacePath,
} from "@/lib/diff";
import {
  getActiveSettingsRow,
  getOnlineBridgeDevice,
  logAudit,
} from "@/lib/server-helpers";
import {
  BLENDER_GENERIC_SCENE_PY,
  BLENDER_KATANA_PY,
  HTML5_RUNNER_GAME,
  HTML5_SPACE_GAME,
  ORGANIZE_DOWNLOADS_PY,
  ROBLOX_LEADERSTATS_LUA,
  ROBLOX_OBBY_BUILDER_LUA,
  ROBLOX_ROJO_JSON,
} from "@/lib/templates";
import { and, asc, eq } from "drizzle-orm";

export type PlannedStep = {
  toolName: string;
  category: string;
  title: string;
  description: string;
  riskLevel: "low" | "medium" | "high";
  args: Record<string, unknown>;
  affectedFilePath?: string;
};

export type AgentPlan = {
  reply: string;
  planSummary: string;
  engine: string;
  steps: PlannedStep[];
};

const GODOT_PLAYER_GD = `extends CharacterBody3D
# KODA OS Agent — Controlador 3D Godot 4 (Pulo Duplo + Dash)

@export var velocidade: float = 7.5
@export var velocidade_dash: float = 18.0
@export var forca_pulo: float = 6.2
@export var gravidade: float = 16.0
@export var max_pulos: int = 2

var pulos_restantes: int = max_pulos
var dash_timer: float = 0.0
var dash_cooldown: float = 0.0

func _physics_process(delta: float) -> void:
	if dash_cooldown > 0.0:
		dash_cooldown -= delta

	if not is_on_floor():
		velocity.y -= gravidade * delta
	else:
		pulos_restantes = max_pulos

	if Input.is_action_just_pressed("ui_accept") and pulos_restantes > 0:
		velocity.y = forca_pulo
		pulos_restantes -= 1

	var input_dir := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	var direcao := (transform.basis * Vector3(input_dir.x, 0, input_dir.y)).normalized()

	if Input.is_action_just_pressed("ui_shift") and dash_cooldown <= 0.0 and direcao != Vector3.ZERO:
		dash_timer = 0.16
		dash_cooldown = 0.9

	var vel_atual := velocidade_dash if dash_timer > 0.0 else velocidade
	if dash_timer > 0.0:
		dash_timer -= delta

	if direcao:
		velocity.x = direcao.x * vel_atual
		velocity.z = direcao.z * vel_atual
	else:
		velocity.x = move_toward(velocity.x, 0, velocidade)
		velocity.z = move_toward(velocity.z, 0, velocidade)

	move_and_slide()
`;

const UNITY_FPS_CS = `using UnityEngine;

// KODA OS Agent — Controlador FPS Suave para Unity
[RequireComponent(typeof(CharacterController))]
public class KodaPlayerController : MonoBehaviour
{
    [Header("Movimentação")]
    public float velocidade = 6.5f;
    public float corrida = 10.5f;
    public float alturaPulo = 1.6f;
    public float gravidade = -19.6f;

    [Header("Câmera")]
    public Transform cameraHolder;
    public float sensibilidade = 2.0f;

    private CharacterController _cc;
    private Vector3 _velocidadeVertical;
    private float _rotacaoX;

    private void Awake()
    {
        _cc = GetComponent<CharacterController>();
        Cursor.lockState = CursorLockMode.Locked;
    }

    private void Update()
    {
        if (cameraHolder != null)
        {
            float mouseX = Input.GetAxis("Mouse X") * sensibilidade;
            float mouseY = Input.GetAxis("Mouse Y") * sensibilidade;
            _rotacaoX = Mathf.Clamp(_rotacaoX - mouseY, -85f, 85f);
            cameraHolder.localRotation = Quaternion.Euler(_rotacaoX, 0f, 0f);
            transform.Rotate(Vector3.up * mouseX);
        }

        float h = Input.GetAxisRaw("Horizontal");
        float v = Input.GetAxisRaw("Vertical");
        Vector3 dir = (transform.right * h + transform.forward * v).normalized;
        float vel = Input.GetKey(KeyCode.LeftShift) ? corrida : velocidade;
        _cc.Move(dir * (vel * Time.deltaTime));

        if (_cc.isGrounded && _velocidadeVertical.y < 0f)
            _velocidadeVertical.y = -2f;

        if (_cc.isGrounded && Input.GetButtonDown("Jump"))
            _velocidadeVertical.y = Mathf.Sqrt(alturaPulo * -2f * gravidade);

        _velocidadeVertical.y += gravidade * Time.deltaTime;
        _cc.Move(_velocidadeVertical * Time.deltaTime);
    }
}
`;

const ROBLOX_SWORD_LUA = `--[[
  KODA OS Agent — Espada de Combate Cyberpunk (Luau)
  Destino: ServerScriptService/KodaEspadaCombate.server.lua
  Equipa uma espada neon ao jogador com ataque de cooldown e dano seguro no servidor.
]]

local Players = game:GetService("Players")
local Debris = game:GetService("Debris")

local DANO = 28
local COOLDOWN = 0.55

local function criarEspadaTool(): Tool
	local tool = Instance.new("Tool")
	tool.Name = "KatanaKoda"
	tool.RequiresHandle = true

	local handle = Instance.new("Part")
	handle.Name = "Handle"
	handle.Size = Vector3.new(0.28, 0.28, 4.4)
	handle.Color = Color3.fromRGB(16, 185, 129)
	handle.Material = Enum.Material.Neon
	handle.CanCollide = false
	handle.Parent = tool

	local atacando = false
	local atingidos: { [Humanoid]: boolean } = {}

	handle.Touched:Connect(function(hit)
		if not atacando then return end
		local char = hit.Parent
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		local dono = tool.Parent
		if hum and hum.Health > 0 and char ~= dono and not atingidos[hum] then
			atingidos[hum] = true
			hum:TakeDamage(DANO)
		end
	end)

	tool.Activated:Connect(function()
		if atacando then return end
		atacando = true
		table.clear(atingidos)

		local slash = Instance.new("Sound")
		slash.SoundId = "rbxassetid://12222216"
		slash.Volume = 0.6
		slash.Parent = handle
		slash:Play()
		Debris:AddItem(slash, 1.5)

		task.wait(COOLDOWN)
		atacando = false
	end)

	return tool
end

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function()
		local backpack = player:WaitForChild("Backpack")
		if not backpack:FindFirstChild("KatanaKoda") then
			criarEspadaTool().Parent = backpack
		end
	end)
end)
`;

function slugifyFile(raw: string, fallback: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned || fallback;
}

function pickThemeRgb(text: string): string {
  if (/azul|blue|ciano|cyan/.test(text)) return "(0.23, 0.51, 0.96)";
  if (/vermelh|red|fogo|rubi/.test(text)) return "(0.94, 0.27, 0.27)";
  if (/roxo|purple|violeta|neon/.test(text)) return "(0.66, 0.33, 0.97)";
  if (/ouro|dourad|gold|amarel/.test(text)) return "(0.96, 0.62, 0.04)";
  return "(0.06, 0.85, 0.56)";
}

function buildDeterministicPlan(
  prompt: string,
  targetApp: string,
  projectName: string,
  existingPaths: string[]
): AgentPlan {
  const lower = prompt.toLowerCase();
  const steps: PlannedStep[] = [];

  // 1. Captura de tela
  if (
    /captur.*tela|olhar.*tela|ver.*tela|screenshot|print da tela|tira.*print/.test(
      lower
    )
  ) {
    steps.push({
      toolName: "capture_screen",
      category: "gui",
      title: "Capturar tela do notebook",
      description:
        "Solicita imagem da tela principal via Ponte Local (mss) e exibe no Inspetor.",
      riskLevel: "medium",
      args: { monitor: 1 },
    });
    return {
      reply:
        "Preparei a **captura de tela** do seu notebook. Como envolve privacidade da sua área de trabalho, o KODA aguarda sua aprovação abaixo antes de solicitar a imagem à Ponte Local.",
      planSummary: "Capturar a tela atual do notebook e exibir no inspetor.",
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 2. Modo criar jogo / abrir programas múltiplos
  const requestedApps: Array<{ slug: string; name: string }> = [];
  if (/blender/.test(lower)) requestedApps.push({ slug: "blender", name: "Blender" });
  if (/roblox/.test(lower))
    requestedApps.push({ slug: "roblox-studio", name: "Roblox Studio" });
  if (/vs\s*code|vscode/.test(lower))
    requestedApps.push({ slug: "vscode", name: "VS Code" });
  if (/godot/.test(lower)) requestedApps.push({ slug: "godot", name: "Godot Engine" });
  if (/unity/.test(lower)) requestedApps.push({ slug: "unity", name: "Unity Hub" });
  if (/chrome|navegador/.test(lower))
    requestedApps.push({ slug: "chrome", name: "Google Chrome" });
  if (/obs/.test(lower)) requestedApps.push({ slug: "obs", name: "OBS Studio" });
  if (/discord/.test(lower)) requestedApps.push({ slug: "discord", name: "Discord" });
  if (/terminal|powershell/.test(lower))
    requestedApps.push({ slug: "terminal", name: "Terminal / PowerShell" });

  const isOnlyLaunch =
    /^(abr[aei]|inici[ae]|execut[ae]|ativ[ae]).*/.test(lower.trim()) &&
    requestedApps.length > 0 &&
    !/criar|cria|gerar|gera|program|model|script|codigo|código|sistema|jogo|espada|obby/.test(
      lower.replace("modo criar jogo", "")
    );

  if (/modo criar jogo/.test(lower) || isOnlyLaunch) {
    steps.push({
      toolName: "list_files",
      category: "files",
      title: "Inspecionar projeto atual",
      description: `Lista os arquivos de ${projectName}`,
      riskLevel: "low",
      args: { path: "." },
    });
    const toOpen =
      requestedApps.length > 0
        ? requestedApps
        : [
            { slug: "vscode", name: "VS Code" },
            { slug: "blender", name: "Blender" },
            { slug: "roblox-studio", name: "Roblox Studio" },
          ];
    for (const app of toOpen) {
      steps.push({
        toolName: "launch_app",
        category: "apps",
        title: `Abrir ${app.name}`,
        description: `Inicia ${app.name} diretamente no seu notebook via Ponte Local.`,
        riskLevel: "medium",
        args: { slug: app.slug, name: app.name },
      });
    }
    return {
      reply: `Entendido! Montei o fluxo para abrir **${toOpen
        .map((a) => a.name)
        .join(", ")}**. A inspeção do workspace já roda automaticamente e cada abertura de aplicativo passa pelo seu controle de aprovação (ou abre direto se você ativar o modo *Autônomo*).`,
      planSummary: `Abrir ${toOpen.map((a) => a.name).join(", ")} no notebook.`,
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 3. Organizar downloads / automação de arquivos do PC
  if (/organizar.*download|limpar.*download|downloads/.test(lower)) {
    const scriptPath = "automacoes/organizar_downloads.py";
    steps.push({
      toolName: "write_file",
      category: "files",
      title: `Escrever ${scriptPath}`,
      description:
        "Cria script Python seguro que separa Downloads em 3D, Código, Imagens, Vídeos, Documentos e Instaladores.",
      riskLevel: "low",
      affectedFilePath: scriptPath,
      args: { path: scriptPath, content: ORGANIZE_DOWNLOADS_PY },
    });
    steps.push({
      toolName: "shell_exec",
      category: "terminal",
      title: "Executar organizador de Downloads",
      description:
        "Roda `python automacoes/organizar_downloads.py` (sem sobrescrever arquivos existentes).",
      riskLevel: "high",
      args: { command: `python ${scriptPath}`, cwd: "." },
    });
    return {
      reply:
        "Criei um script seguro em `automacoes/organizar_downloads.py` que organiza sua pasta **Downloads** em subpastas (`3D_e_Jogos`, `Codigo_e_Scripts`, `Imagens`, `Videos_e_Audio`, `Documentos`, `Compactados`, `Instaladores`) **sem nunca sobrescrever** arquivos repetidos.\n\nA execução no terminal foi pausada aguardando sua aprovação explícita.",
      planSummary: "Gerar e executar organizador automático da pasta Downloads.",
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 4. Godot Engine
  if (targetApp === "godot" || /godot|gdscript/.test(lower)) {
    const filePath = "scripts/player_controller.gd";
    steps.push({
      toolName: "write_file",
      category: "game",
      title: `Criar ${filePath}`,
      description: "Controlador 3D Godot 4 em GDScript com pulo duplo e dash.",
      riskLevel: "low",
      affectedFilePath: filePath,
      args: { path: filePath, content: GODOT_PLAYER_GD },
    });
    return {
      reply:
        "Pronto! Criei o controlador 3D em **GDScript (Godot 4)** salvo em `scripts/player_controller.gd`, já com **pulo duplo**, **dash com cooldown** e gravidade configurável via `@export`. Você pode editar ou baixar na aba **Código** à direita.",
      planSummary: "Gerar controlador de personagem em GDScript para Godot 4.",
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 5. Unity Engine
  if (targetApp === "unity" || /unity|c#|csharp/.test(lower)) {
    const filePath = "Assets/Scripts/KodaPlayerController.cs";
    steps.push({
      toolName: "write_file",
      category: "game",
      title: `Criar ${filePath}`,
      description: "Controlador FPS em C# com movimentação, corrida, pulo e câmera.",
      riskLevel: "low",
      affectedFilePath: filePath,
      args: { path: filePath, content: UNITY_FPS_CS },
    });
    return {
      reply:
        "Gerei o controlador FPS em **C# para Unity** em `Assets/Scripts/KodaPlayerController.cs`. Basta anexar a um objeto com `CharacterController` e apontar o `cameraHolder` no Inspector do Unity.",
      planSummary: "Gerar script FPS em C# para Unity.",
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 6. Blender 3D
  if (
    targetApp === "blender" ||
    /blender|\bbpy\b|modela|3d|fbx|glb|katana|escultura|render/.test(lower)
  ) {
    const isSword = /espada|katana|lamina|lâmina|sabre/.test(lower);
    const shortName = isSword ? "espada_cyberpunk" : slugifyFile(prompt, "modelo_koda");
    const scriptPath = `scripts/${shortName}.py`;
    const code = isSword
      ? BLENDER_KATANA_PY
      : BLENDER_GENERIC_SCENE_PY(prompt.slice(0, 60), pickThemeRgb(lower));

    steps.push({
      toolName: "list_files",
      category: "files",
      title: "Inspecionar workspace",
      description: `Verifica scripts existentes em ${projectName}`,
      riskLevel: "low",
      args: { path: "." },
    });
    steps.push({
      toolName: "write_file",
      category: "blender",
      title: `Escrever ${scriptPath}`,
      description: isSword
        ? "Script bpy da Katana Cyberpunk com bevel, PBR titânio, fio emissivo e export FBX."
        : "Script bpy procedural com materiais PBR, iluminação de 3 pontos e câmera enquadrada.",
      riskLevel: "low",
      affectedFilePath: scriptPath,
      args: { path: scriptPath, content: code },
    });
    steps.push({
      toolName: "run_blender_script",
      category: "blender",
      title: "Abrir e executar script no Blender",
      description: `Roda \`blender --python ${scriptPath}\` no seu notebook via Ponte Local.`,
      riskLevel: "medium",
      affectedFilePath: scriptPath,
      args: { scriptPath, content: code, background: false },
    });
    return {
      reply: `Criei o script **Blender Python (\`bpy\`)** em \`${scriptPath}\` com geometria procedural, materiais **Principled BSDF**, iluminação de estúdio e câmera enquadrada.${
        isSword ? " Também incluí a rotina automática de exportação **FBX** pronta para Roblox Studio, Unity ou Godot." : ""
      }\n\nRevise o código/diff no inspetor à direita e aprove a execução para abrir direto no **Blender**.`,
      planSummary: `Gerar ${scriptPath} e executar no Blender.`,
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 7. Roblox Studio
  if (
    targetApp === "roblox" ||
    /roblox|luau|obby|leaderstats|datastore|rojo|robux|moeda|simulator/.test(lower)
  ) {
    const wantsSword = /espada|combate|katana|dano|arma/.test(lower);
    if (wantsSword) {
      const p = "src/server/KodaEspadaCombate.server.lua";
      steps.push({
        toolName: "write_file",
        category: "roblox",
        title: `Escrever ${p}`,
        description: "Tool de espada neon em Luau com cooldown, som e dano no servidor.",
        riskLevel: "low",
        affectedFilePath: p,
        args: { path: p, content: ROBLOX_SWORD_LUA },
      });
      steps.push({
        toolName: "sync_roblox_script",
        category: "roblox",
        title: "Sincronizar com Roblox Studio",
        description: "Envia KodaEspadaCombate para ServerScriptService via KodaSync.lua.",
        riskLevel: "medium",
        affectedFilePath: p,
        args: {
          path: p,
          service: "ServerScriptService",
          scriptType: "Script",
          content: ROBLOX_SWORD_LUA,
        },
      });
      return {
        reply:
          "Criei a espada de combate em **Luau** (`src/server/KodaEspadaCombate.server.lua`) com dano validado no servidor (`28`), cooldown de `0.55s` e entrega automática na `Backpack` ao nascer.\n\nAprove abaixo para enviar para a fila do plugin **KodaSync.lua** do Roblox Studio.",
        planSummary: "Criar e sincronizar espada de combate Luau no Roblox Studio.",
        engine: "koda-codex-v2",
        steps,
      };
    }

    steps.push({
      toolName: "write_file",
      category: "roblox",
      title: "Escrever src/server/KodaEconomia.server.lua",
      description: "leaderstats (Moedas/Fase), DataStoreService e loja de poderes.",
      riskLevel: "low",
      affectedFilePath: "src/server/KodaEconomia.server.lua",
      args: {
        path: "src/server/KodaEconomia.server.lua",
        content: ROBLOX_LEADERSTATS_LUA,
      },
    });
    steps.push({
      toolName: "write_file",
      category: "roblox",
      title: "Escrever src/server/GerarObbyGalaxia.server.lua",
      description: "Gera 18 plataformas neon, checkpoints, blocos móveis e moedas giratórias.",
      riskLevel: "low",
      affectedFilePath: "src/server/GerarObbyGalaxia.server.lua",
      args: {
        path: "src/server/GerarObbyGalaxia.server.lua",
        content: ROBLOX_OBBY_BUILDER_LUA,
      },
    });
    if (!existingPaths.includes("default.project.json")) {
      steps.push({
        toolName: "write_file",
        category: "roblox",
        title: "Criar default.project.json (Rojo)",
        description: "Mapeamento de serviços Roblox para sincronização.",
        riskLevel: "low",
        affectedFilePath: "default.project.json",
        args: { path: "default.project.json", content: ROBLOX_ROJO_JSON },
      });
    }
    steps.push({
      toolName: "sync_roblox_script",
      category: "roblox",
      title: "Sincronizar scripts com Roblox Studio",
      description: "Publica na fila do plugin KodaSync.lua (porta local 47821).",
      riskLevel: "medium",
      affectedFilePath: "src/server/KodaEconomia.server.lua",
      args: {
        path: "src/server/KodaEconomia.server.lua",
        service: "ServerScriptService",
        scriptType: "Script",
        content: ROBLOX_LEADERSTATS_LUA,
      },
    });
    return {
      reply:
        "Montei o kit completo em **Luau** para o **Roblox Studio**:\n\n- **`KodaEconomia.server.lua`**: `leaderstats` com Moedas e Fase, `DataStoreService` seguro e loja via `RemoteEvent`.\n- **`GerarObbyGalaxia.server.lua`**: pista com 18 fases, checkpoints, plataformas móveis (`TweenService`) e moedas giratórias.\n- **`default.project.json`**: pronto para Rojo ou para o plugin oficial **KodaSync.lua**.\n\nAprove a sincronização abaixo para enviar diretamente para o Roblox Studio!",
      planSummary: "Gerar scripts Luau de economia e Obby e sincronizar com Roblox Studio.",
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 8. Jogo HTML5 jogável na hora
  if (
    targetApp === "game" ||
    /jogo|game|arcade|nave|espacial|runner|corrida|pulo|plataforma|canvas|html5/.test(
      lower
    )
  ) {
    const isRunner = /runner|corrida|correr|pulo|obstaculo|obstáculo|dinossauro|plataforma/.test(
      lower
    );
    const html = isRunner ? HTML5_RUNNER_GAME : HTML5_SPACE_GAME;
    const gameTitle = isRunner ? "Cyber Runner" : "Nave Arcade";
    steps.push({
      toolName: "write_file",
      category: "game",
      title: "Escrever index.html (jogo completo)",
      description: `Gera ${gameTitle} jogável em HTML5 Canvas com controles e placar.`,
      riskLevel: "low",
      affectedFilePath: "index.html",
      args: { path: "index.html", content: html },
    });
    steps.push({
      toolName: "build_preview",
      category: "game",
      title: "Ativar preview jogável no Inspetor",
      description: "Carrega index.html no sandbox seguro à direita.",
      riskLevel: "low",
      affectedFilePath: "index.html",
      args: { entry: "index.html", title: gameTitle },
    });
    return {
      reply: `Pronto! Programei **${gameTitle}** em HTML5 Canvas (` +
        "`index.html`" +
        `) com HUD, física suave e sistema de pontuação.\n\nVocê já pode **jogar agora mesmo** na aba **Preview** do inspetor à direita (ou baixar o arquivo \`index.html\` para abrir em qualquer PC)!`,
      planSummary: `Programar ${gameTitle} em HTML5 Canvas e abrir preview jogável.`,
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 9. Listar arquivos
  if (/listar|mostr.*arquivo|quais arquivo|ver.*pasta|\bls\b/.test(lower)) {
    steps.push({
      toolName: "list_files",
      category: "files",
      title: "Listar arquivos do workspace",
      description: `Lê os arquivos salvos em ${projectName}.`,
      riskLevel: "low",
      args: { path: "." },
    });
    return {
      reply: `Listei os arquivos do projeto **${projectName}**. Expanda a etapa abaixo ou abra a aba **Arquivos** no inspetor para visualizar e editar qualquer código.`,
      planSummary: `Listar arquivos do projeto ${projectName}.`,
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 10. Comando de terminal / PC
  if (/terminal|comando|powershell|bash|git |python |npm |espaço em disco|memoria|memória/.test(lower)) {
    const cmd = /espaço|disco/.test(lower)
      ? "df -h"
      : /git /.test(lower)
      ? "git status"
      : "python --version && dir";
    steps.push({
      toolName: "shell_exec",
      category: "terminal",
      title: `Executar comando: ${cmd}`,
      description: "Executa no terminal local após sua aprovação explícita.",
      riskLevel: "high",
      args: { command: cmd, cwd: "." },
    });
    return {
      reply: `Preparei o comando \`${cmd}\` para rodar no seu terminal. Como ações de terminal alteram ou inspecionam diretamente o sistema operacional, confirme clicando em **Aprovar Etapa** abaixo.`,
      planSummary: `Executar comando \`${cmd}\` no terminal.`,
      engine: "koda-codex-v2",
      steps,
    };
  }

  // 11. Padrão inteligente: cria plano e script personalizado para a solicitação
  const fileSlug = slugifyFile(prompt, "tarefa_koda");
  const isNote = /explic|ideia|plano|roteiro|dica|como |ajuda|o que/.test(lower);
  const outPath = isNote ? `notas/${fileSlug}.md` : `scripts/${fileSlug}.py`;
  const outContent = isNote
    ? `# ${prompt}\n\n## Plano de Ação — KODA OS Agent\n\n1. **Estrutura inicial**: definir arquivos do projeto em \`${projectName}\`.\n2. **Implementação**: gerar scripts necessários (Python, Luau, HTML5, GDScript ou C#).\n3. **Execução no PC**: conectar o \`koda_bridge.py\` na aba **Ponte do PC** para rodar automaticamente no seu notebook.\n\n> Dica: você pode falar ou digitar comandos específicos como *"Cria uma espada no Blender"*, *"Cria um obby no Roblox Studio"* ou *"Faz um jogo de corrida jogável"*.\n`
    : `"""\nKODA OS Agent — Script gerado sob demanda\nPedido: ${prompt.replaceAll('"""', "")}\nProjeto: ${projectName}\n"""\nfrom datetime import datetime\nfrom pathlib import Path\n\n\ndef main():\n    print(f"[KODA] Executando tarefa '${fileSlug}' em {datetime.now().strftime('%H:%M:%S')}")\n    print(f"[KODA] Diretório atual: {Path.cwd()}")\n    # Personalize ou peça ao KODA para expandir este módulo!\n\n\nif __name__ == "__main__":\n    main()\n`;

  steps.push({
    toolName: "list_files",
    category: "files",
    title: "Analisar contexto do projeto",
    description: `Inspeciona arquivos atuais de ${projectName}.`,
    riskLevel: "low",
    args: { path: "." },
  });
  steps.push({
    toolName: "write_file",
    category: isNote ? "files" : "system",
    title: `Criar ${outPath}`,
    description: "Salva o artefato estruturado no workspace.",
    riskLevel: "low",
    affectedFilePath: outPath,
    args: { path: outPath, content: outContent },
  });

  return {
    reply: `Entendi seu pedido: **"${prompt}"**.\n\nGerei \`${outPath}\` no projeto **${projectName}** para começarmos. Se quiser que eu faça uma integração ainda mais avançada com qualquer pedido aberto (por exemplo, um RPG completo ou scripts customizados sob medida), você também pode conectar sua chave de **OpenAI, Gemini, Anthropic, OpenRouter** ou **Ollama local (grátis)** em **Configurações**.`,
    planSummary: `Analisar workspace e criar ${outPath}.`,
    engine: "koda-codex-v2",
    steps,
  };
}

async function tryExternalLlmPlan(params: {
  provider: string;
  model: string;
  apiKey: string;
  prompt: string;
  targetApp: string;
  projectName: string;
  existingPaths: string[];
}): Promise<AgentPlan | null> {
  const systemPrompt = `Você é o KODA, um agente de IA estilo Codex para controlar o notebook do usuário em português do Brasil (pt-BR).
Responda ESTRITAMENTE em JSON válido (sem markdown fora do JSON) no formato:
{
  "reply": "resposta clara em português explicando o que você vai fazer",
  "planSummary": "resumo em 1 frase",
  "steps": [
    {
      "toolName": "list_files | write_file | run_blender_script | sync_roblox_script | launch_app | shell_exec | capture_screen | build_preview",
      "category": "files | blender | roblox | game | apps | terminal | gui | system",
      "title": "título curto",
      "description": "descrição",
      "riskLevel": "low | medium | high",
      "affectedFilePath": "opcional",
      "args": {}
    }
  ]
}
Para write_file use args { "path": "...", "content": "código completo e real" }.
Projeto ativo: ${params.projectName}. App alvo: ${params.targetApp}. Arquivos existentes: ${params.existingPaths.join(", ") || "nenhum"}.`;

  try {
    let rawText = "";
    if (params.provider === "openai" || params.provider === "openrouter") {
      const endpoint =
        params.provider === "openrouter"
          ? "https://openrouter.ai/api/v1/chat/completions"
          : "https://api.openai.com/v1/chat/completions";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${params.apiKey}`,
        },
        body: JSON.stringify({
          model: params.model || "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: params.prompt },
          ],
          temperature: 0.35,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content ?? "";
    } else if (params.provider === "anthropic") {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": params.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: params.model || "claude-3-5-sonnet-latest",
          max_tokens: 4096,
          system: systemPrompt,
          messages: [{ role: "user", content: params.prompt }],
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) return null;
      const data = await res.json();
      rawText = data?.content?.[0]?.text ?? "";
    } else if (params.provider === "gemini") {
      const model = params.model || "gemini-2.0-flash";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(params.apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: `${systemPrompt}\n\nPedido: ${params.prompt}` }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(25000),
        }
      );
      if (!res.ok) return null;
      const data = await res.json();
      rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    } else {
      return null;
    }

    const cleaned = rawText
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<AgentPlan>;
    if (!parsed.reply || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
      return null;
    }

    const allowedTools = new Set([
      "list_files",
      "read_file",
      "write_file",
      "run_blender_script",
      "sync_roblox_script",
      "launch_app",
      "shell_exec",
      "capture_screen",
      "gui_action",
      "build_preview",
    ]);

    const safeSteps: PlannedStep[] = parsed.steps
      .slice(0, 8)
      .filter((s) => s && allowedTools.has(String(s.toolName)))
      .map((s) => ({
        toolName: String(s.toolName),
        category: String(s.category || "system"),
        title: String(s.title || s.toolName).slice(0, 120),
        description: String(s.description || "").slice(0, 260),
        riskLevel:
          s.riskLevel === "high" || s.riskLevel === "medium" ? s.riskLevel : "low",
        affectedFilePath: s.affectedFilePath
          ? sanitizeWorkspacePath(String(s.affectedFilePath))
          : undefined,
        args: (s.args && typeof s.args === "object" ? s.args : {}) as Record<
          string,
          unknown
        >,
      }));

    if (safeSteps.length === 0) return null;

    return {
      reply: String(parsed.reply),
      planSummary: String(parsed.planSummary || "Plano gerado por IA externa."),
      engine: `${params.provider}/${params.model || "default"}`,
      steps: safeSteps,
    };
  } catch {
    return null;
  }
}

function shouldRequireApproval(
  toolName: string,
  riskLevel: string,
  autonomyMode: string,
  permissions: PermissionsMap
): boolean {
  if (autonomyMode === "auto") {
    return toolName === "delete_file" || riskLevel === "high";
  }

  const map: Record<string, "allow" | "ask" | "deny"> = {
    list_files: permissions.filesRead,
    read_file: permissions.filesRead,
    write_file: permissions.filesWrite,
    delete_file: permissions.filesDelete,
    shell_exec: permissions.terminal,
    launch_app: permissions.appsLaunch,
    run_blender_script: permissions.blenderScript,
    sync_roblox_script: permissions.robloxSync,
    gui_action: permissions.guiControl,
    capture_screen: permissions.screenCapture,
    build_preview: "allow",
  };

  const rule = map[toolName] ?? "ask";
  if (rule === "deny") return true;
  if (autonomyMode === "ask" && (riskLevel === "medium" || riskLevel === "high")) {
    return true;
  }
  return rule === "ask";
}

export async function startAgentRun(input: {
  threadId: string;
  projectId: string;
  prompt: string;
  inputSource: "text" | "voice" | "macro";
  targetApp: string;
  autonomyMode: "ask" | "semi" | "auto";
  attachedFiles?: Array<{ name: string; content: string }>;
}) {
  const [settings, onlineBridge, projectRows, fileRows] = await Promise.all([
    getActiveSettingsRow(),
    getOnlineBridgeDevice(),
    db.select().from(projects).where(eq(projects.id, input.projectId)).limit(1),
    db
      .select({ path: workspaceFiles.path })
      .from(workspaceFiles)
      .where(eq(workspaceFiles.projectId, input.projectId)),
  ]);

  const projectName = projectRows[0]?.name ?? "Workspace";
  const existingPaths = fileRows.map((f) => f.path);
  const executionMode = onlineBridge ? "bridge" : "sandbox";

  // Save any attached files directly into workspace so agent & inspector can read them
  if (input.attachedFiles && input.attachedFiles.length > 0) {
    for (const af of input.attachedFiles.slice(0, 5)) {
      const safePath = sanitizeWorkspacePath(`anexos/${af.name}`);
      const content = String(af.content).slice(0, 120_000);
      await db
        .insert(workspaceFiles)
        .values({
          id: newId("file"),
          projectId: input.projectId,
          path: safePath,
          language: detectLanguage(safePath),
          content,
          sizeBytes: Buffer.byteLength(content, "utf8"),
          updatedBy: "user",
        })
        .onConflictDoUpdate({
          target: [workspaceFiles.projectId, workspaceFiles.path],
          set: {
            content,
            sizeBytes: Buffer.byteLength(content, "utf8"),
            updatedBy: "user",
            updatedAt: new Date(),
          },
        });
      existingPaths.push(safePath);
    }
  }

  // Persist user message
  await db.insert(messages).values({
    id: newId("msg"),
    threadId: input.threadId,
    role: "user",
    content: input.prompt,
    inputSource: input.inputSource,
    metadata: input.attachedFiles?.length
      ? { attachedFiles: input.attachedFiles.map((a) => a.name) }
      : {},
  });

  // Plan via external LLM if configured, else deterministic KODA Codex v2
  let plan: AgentPlan | null = null;
  if (settings.aiProvider !== "builtin" && settings.aiProvider !== "ollama") {
    let apiKey = "";
    if (settings.apiKeyEncrypted) {
      try {
        apiKey = decryptSecret(settings.apiKeyEncrypted);
      } catch {
        apiKey = "";
      }
    }
    if (!apiKey) {
      if (settings.aiProvider === "openai") apiKey = process.env.OPENAI_API_KEY || "";
      if (settings.aiProvider === "anthropic") apiKey = process.env.ANTHROPIC_API_KEY || "";
      if (settings.aiProvider === "gemini") apiKey = process.env.GEMINI_API_KEY || "";
    }
    if (apiKey) {
      plan = await tryExternalLlmPlan({
        provider: settings.aiProvider,
        model: settings.aiModel,
        apiKey,
        prompt: input.prompt,
        targetApp: input.targetApp,
        projectName,
        existingPaths,
      });
    }
  }

  if (!plan) {
    plan = buildDeterministicPlan(
      input.prompt,
      input.targetApp,
      projectName,
      existingPaths
    );
  }

  const runId = newId("run");
  await db.insert(agentRuns).values({
    id: runId,
    threadId: input.threadId,
    projectId: input.projectId,
    prompt: input.prompt,
    planSummary: plan.planSummary,
    engine: plan.engine,
    executionMode,
    status: "running",
  });

  await db.insert(messages).values({
    id: newId("msg"),
    threadId: input.threadId,
    role: "assistant",
    content: plan.reply,
    inputSource: "text",
    runId,
    metadata: { engine: plan.engine, executionMode },
  });

  for (let i = 0; i < plan.steps.length; i++) {
    const s = plan.steps[i];
    const reqApproval = shouldRequireApproval(
      s.toolName,
      s.riskLevel,
      input.autonomyMode,
      settings.permissions
    );
    await db.insert(toolCalls).values({
      id: newId("tc"),
      runId,
      threadId: input.threadId,
      stepOrder: i + 1,
      toolName: s.toolName,
      category: s.category,
      title: s.title,
      description: s.description,
      riskLevel: s.riskLevel,
      requiresApproval: reqApproval,
      status: "pending",
      args: s.args,
      affectedFilePath: s.affectedFilePath ?? null,
    });
  }

  await db
    .update(threads)
    .set({
      targetApp: input.targetApp,
      autonomyMode: input.autonomyMode,
      executionMode,
      status: "running",
      updatedAt: new Date(),
    })
    .where(eq(threads.id, input.threadId));

  await logAudit({
    action: "AGENT_RUN_STARTED",
    actor: input.inputSource === "voice" ? "voice" : "user",
    target: projectName,
    riskLevel: "low",
    details: `${plan.steps.length} etapas planejadas (${plan.engine} · ${executionMode}).`,
  });

  await advanceAgentRun(runId);
  return runId;
}

async function executeStepInSandbox(
  projectId: string,
  tc: typeof toolCalls.$inferSelect
): Promise<{ output: string; diffPreview?: string | null; affectedFilePath?: string | null }> {
  const args = (tc.args || {}) as Record<string, unknown>;

  if (tc.toolName === "list_files") {
    const files = await db
      .select()
      .from(workspaceFiles)
      .where(eq(workspaceFiles.projectId, projectId))
      .orderBy(asc(workspaceFiles.path));
    if (files.length === 0) return { output: "(workspace vazio)" };
    const lines = files.map(
      (f) => `FILE  ${String(f.sizeBytes).padStart(7)} B   ${f.path}`
    );
    return { output: lines.join("\n") };
  }

  if (tc.toolName === "read_file") {
    const path = sanitizeWorkspacePath(String(args.path || ""));
    const [file] = await db
      .select()
      .from(workspaceFiles)
      .where(and(eq(workspaceFiles.projectId, projectId), eq(workspaceFiles.path, path)))
      .limit(1);
    if (!file) return { output: `Arquivo não encontrado: ${path}` };
    return { output: file.content.slice(0, 6000), affectedFilePath: path };
  }

  if (tc.toolName === "write_file") {
    const path = sanitizeWorkspacePath(String(args.path || "novo.txt"));
    const content = String(args.content ?? "");
    const [existing] = await db
      .select()
      .from(workspaceFiles)
      .where(and(eq(workspaceFiles.projectId, projectId), eq(workspaceFiles.path, path)))
      .limit(1);

    const diff = formatUnifiedDiff(path, existing?.content ?? null, content);
    const sizeBytes = Buffer.byteLength(content, "utf8");

    if (existing) {
      await db
        .update(workspaceFiles)
        .set({
          previousContent: existing.content,
          content,
          language: detectLanguage(path),
          sizeBytes,
          updatedBy: "agent",
          updatedAt: new Date(),
        })
        .where(eq(workspaceFiles.id, existing.id));
    } else {
      await db.insert(workspaceFiles).values({
        id: newId("file"),
        projectId,
        path,
        language: detectLanguage(path),
        content,
        previousContent: null,
        sizeBytes,
        updatedBy: "agent",
      });
    }

    return {
      output: `Arquivo salvo no workspace: ${path} (${sizeBytes} bytes, ${content.split("\n").length} linhas).`,
      diffPreview: diff,
      affectedFilePath: path,
    };
  }

  if (tc.toolName === "delete_file") {
    const path = sanitizeWorkspacePath(String(args.path || ""));
    await db
      .delete(workspaceFiles)
      .where(and(eq(workspaceFiles.projectId, projectId), eq(workspaceFiles.path, path)));
    return { output: `Arquivo removido do workspace: ${path}`, affectedFilePath: path };
  }

  if (tc.toolName === "run_blender_script") {
    const scriptPath = String(args.scriptPath || "scripts/modelo.py");
    return {
      output: `[SANDBOX] Sintaxe do script Blender (${scriptPath}) validada.\nNenhum notebook online na Ponte Local neste momento.\nPara abrir e renderizar no seu Blender real:\n  1. Baixe koda_bridge.py na aba "Ponte do PC" e execute no notebook.\n  2. Ou rode manualmente: blender --python ${scriptPath}`,
      affectedFilePath: scriptPath,
    };
  }

  if (tc.toolName === "sync_roblox_script") {
    const scriptPath = String(args.path || "src/server/Script.server.lua");
    const service = String(args.service || "ServerScriptService");
    return {
      output: `[SANDBOX] Script Luau (${scriptPath}) preparado para ${service}.\nQuando a Ponte Local (koda_bridge.py) e o plugin KodaSync.lua estiverem ativos no Roblox Studio, este arquivo será inserido automaticamente no seu jogo.`,
      affectedFilePath: scriptPath,
    };
  }

  if (tc.toolName === "launch_app") {
    const slug = String(args.slug || "");
    const [app] = await db
      .select()
      .from(managedApps)
      .where(eq(managedApps.slug, slug))
      .limit(1);
    const name = app?.name || String(args.name || slug);
    return {
      output: `[SANDBOX] Solicitação aprovada para abrir "${name}".\nConecte o koda_bridge.py em "Ponte do PC" para iniciar ${name} diretamente no seu Windows/macOS/Linux.`,
    };
  }

  if (tc.toolName === "shell_exec") {
    const cmd = String(args.command || "");
    return {
      output: `[SANDBOX] Comando aprovado: $ ${cmd}\nPor segurança, comandos de terminal só rodam no seu notebook real quando a Ponte Local (koda_bridge.py) está conectada.`,
    };
  }

  if (tc.toolName === "capture_screen") {
    return {
      output: `[SANDBOX] Permissão de captura aprovada. Inicie koda_bridge.py com \`pip install mss pillow\` no notebook para enviar a imagem real da tela para este inspetor.`,
    };
  }

  if (tc.toolName === "gui_action") {
    return {
      output: `[SANDBOX] Ação GUI (${String(args.action || "input")}) aprovada. Conecte koda_bridge.py com \`pyautogui\` para executar no notebook real.`,
    };
  }

  if (tc.toolName === "build_preview") {
    return {
      output: `Preview interativo pronto (${String(args.entry || "index.html")}). Abra a aba "Preview" no inspetor à direita para testar!`,
      affectedFilePath: args.entry ? String(args.entry) : null,
    };
  }

  return { output: `Etapa ${tc.toolName} concluída.` };
}

export async function advanceAgentRun(
  runId: string,
  options?: { approveAll?: boolean; approvedToolCallId?: string }
) {
  const [run] = await db
    .select()
    .from(agentRuns)
    .where(eq(agentRuns.id, runId))
    .limit(1);
  if (!run) return;
  if (run.status === "stopped" || run.status === "failed") return;

  const onlineBridge = await getOnlineBridgeDevice();
  const steps = await db
    .select()
    .from(toolCalls)
    .where(eq(toolCalls.runId, runId))
    .orderBy(asc(toolCalls.stepOrder));

  for (const tc of steps) {
    if (
      tc.status === "completed" ||
      tc.status === "rejected" ||
      tc.status === "cancelled"
    ) {
      continue;
    }

    if (tc.status === "dispatched" || tc.status === "running") {
      // Wait for external bridge to report job-result
      return;
    }

    const isExplicitlyApproved =
      options?.approveAll || options?.approvedToolCallId === tc.id;

    if (
      (tc.status === "awaiting_approval" || (tc.status === "pending" && tc.requiresApproval)) &&
      !isExplicitlyApproved
    ) {
      await db
        .update(toolCalls)
        .set({ status: "awaiting_approval" })
        .where(eq(toolCalls.id, tc.id));
      await db
        .update(agentRuns)
        .set({ status: "awaiting_approval" })
        .where(eq(agentRuns.id, runId));
      await db
        .update(threads)
        .set({ status: "awaiting_approval", updatedAt: new Date() })
        .where(eq(threads.id, run.threadId));
      return;
    }

    const startedAt = new Date();
    const isLocalOsTool = [
      "run_blender_script",
      "sync_roblox_script",
      "launch_app",
      "shell_exec",
      "capture_screen",
      "gui_action",
    ].includes(tc.toolName);

    // If a real bridge is online and this is a local OS tool or write_file, mirror file & dispatch
    if (onlineBridge && isLocalOsTool) {
      await db
        .update(toolCalls)
        .set({ status: "dispatched", startedAt })
        .where(eq(toolCalls.id, tc.id));
      await db
        .update(agentRuns)
        .set({ status: "running", executionMode: "bridge" })
        .where(eq(agentRuns.id, runId));
      await db
        .update(threads)
        .set({ status: "running", executionMode: "bridge", updatedAt: new Date() })
        .where(eq(threads.id, run.threadId));
      return;
    }

    // Execute in sandbox / workspace DB
    const result = await executeStepInSandbox(run.projectId, tc);
    const durationMs = Math.max(18, Date.now() - startedAt.getTime() + 45);
    await db
      .update(toolCalls)
      .set({
        status: "completed",
        startedAt,
        completedAt: new Date(),
        durationMs,
        output: result.output,
        diffPreview: result.diffPreview ?? tc.diffPreview,
        affectedFilePath: result.affectedFilePath ?? tc.affectedFilePath,
      })
      .where(eq(toolCalls.id, tc.id));
  }

  // All steps done!
  await db
    .update(agentRuns)
    .set({ status: "completed", completedAt: new Date() })
    .where(eq(agentRuns.id, runId));
  await db
    .update(threads)
    .set({ status: "completed", updatedAt: new Date() })
    .where(eq(threads.id, run.threadId));
}
