export const BLENDER_KATANA_PY = `"""
KODA OS Agent — Gerador Procedural Blender (bpy)
Modelo: Katana Cyberpunk com lâmina emissiva e empunhadura metálica PBR
Uso: blender --python scripts/espada_cyberpunk.py
"""
import bpy
import math
import os


def limpar_cena():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)


def criar_material_pbr(nome, cor_base, metallic=0.85, roughness=0.22, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*cor_base, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def criar_katana():
    limpar_cena()
    colecao = bpy.data.collections.new("KatanaCyberpunk")
    bpy.context.scene.collection.children.link(colecao)

    mat_titanio = criar_material_pbr("TitanioEscovado", (0.11, 0.13, 0.16), metallic=0.95, roughness=0.20)
    mat_carbono = criar_material_pbr("FibraCarbono", (0.04, 0.04, 0.05), metallic=0.25, roughness=0.48)
    mat_esmeralda = criar_material_pbr(
        "NeonEsmeralda", (0.06, 0.72, 0.50),
        metallic=0.1, roughness=0.1,
        emission=(0.06, 0.95, 0.62), emission_strength=9.5
    )

    # 1. Lâmina principal
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.05))
    lamina = bpy.context.active_object
    lamina.name = "Katana_Lamina"
    lamina.scale = (0.018, 0.065, 0.92)
    bpy.ops.object.transform_apply(scale=True)
    lamina.data.materials.append(mat_titanio)

    bevel = lamina.modifiers.new(name="FioBevel", type='BEVEL')
    bevel.width = 0.004
    bevel.segments = 3

    # 2. Fio de energia emissivo
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.036, 1.05))
    fio = bpy.context.active_object
    fio.name = "Katana_FioNeon"
    fio.scale = (0.008, 0.008, 0.90)
    bpy.ops.object.transform_apply(scale=True)
    fio.data.materials.append(mat_esmeralda)

    # 3. Guarda (Tsuba) octogonal
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.075, depth=0.022, location=(0, 0, 0.12))
    tsuba = bpy.context.active_object
    tsuba.name = "Katana_Tsuba"
    tsuba.data.materials.append(mat_titanio)

    # 4. Empunhadura (Tsuka)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.028, depth=0.38, location=(0, 0, -0.08))
    cabo = bpy.context.active_object
    cabo.name = "Katana_Empunhadura"
    cabo.scale = (0.78, 1.05, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    cabo.data.materials.append(mat_carbono)

    # 5. Anéis de LED na empunhadura
    for idx, z in enumerate([-0.18, -0.08, 0.02]):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.029, minor_radius=0.0035, location=(0, 0, z)
        )
        anel = bpy.context.active_object
        anel.name = f"Katana_AnelLED_{idx + 1}"
        anel.data.materials.append(mat_esmeralda)

    # 6. Iluminação de estúdio
    bpy.ops.object.light_add(type='AREA', location=(1.8, -1.6, 2.2))
    luz = bpy.context.active_object
    luz.data.energy = 240
    luz.data.size = 1.5
    luz.rotation_euler = (math.radians(52), 0, math.radians(48))

    # 7. Câmera enquadrada
    bpy.ops.object.camera_add(location=(2.1, -2.0, 1.15))
    cam = bpy.context.active_object
    cam.rotation_euler = (math.radians(78), 0, math.radians(46))
    bpy.context.scene.camera = cam

    bpy.context.scene.render.engine = 'BLENDER_EEVEE_NEXT'
    bpy.ops.object.select_all(action='SELECT')
    print("[KODA] Katana Cyberpunk criada com sucesso: 7 objetos, 3 materiais PBR.")


def exportar_fbx(caminho="exports/espada_cyberpunk.fbx"):
    os.makedirs(os.path.dirname(caminho), exist_ok=True)
    bpy.ops.export_scene.fbx(
        filepath=caminho,
        use_selection=False,
        object_types={'MESH'},
        apply_unit_scale=True,
        bake_space_transform=True,
        path_mode='COPY',
        embed_textures=True,
    )
    print(f"[KODA] Exportado FBX pronto para Roblox Studio / Unity / Godot: {caminho}")


if __name__ == "__main__":
    criar_katana()
    exportar_fbx()
`;

export const BLENDER_GENERIC_SCENE_PY = (titulo: string, temaCor = "(0.06, 0.85, 0.56)") => `"""
KODA OS Agent — Script Procedural Blender (bpy)
Projeto: ${titulo}
Gerado automaticamente para Blender 4.x
"""
import bpy
import math


def preparar_cena():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

    # Fundo escuro de estúdio
    world = bpy.context.scene.world
    if world and world.use_nodes:
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.02, 0.025, 0.032, 1.0)
            bg.inputs[1].default_value = 0.6


def novo_material(nome, base, metallic=0.4, roughness=0.3, emissive=False):
    mat = bpy.data.materials.new(nome)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emissive and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*base, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 6.5
    return mat


def construir_modelo():
    preparar_cena()
    mat_corpo = novo_material("Koda_MetalEscuro", (0.14, 0.16, 0.21), metallic=0.88, roughness=0.24)
    mat_acento = novo_material("Koda_Acento", ${temaCor}, metallic=0.1, roughness=0.15, emissive=True)
    mat_base = novo_material("Koda_Chao", (0.06, 0.07, 0.09), metallic=0.15, roughness=0.6)

    # Base de apresentação
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=2.4, depth=0.12, location=(0, 0, -0.06))
    base = bpy.context.active_object
    base.name = "Plataforma_Base"
    base.data.materials.append(mat_base)

    # Estrutura principal estilizada
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.95, location=(0, 0, 1.15))
    nucleo = bpy.context.active_object
    nucleo.name = "Objeto_Principal"
    nucleo.data.materials.append(mat_corpo)
    bpy.ops.object.shade_smooth()

    # Anéis orbitais de detalhe
    for i, ang in enumerate([25, -35]):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=1.35 + i * 0.22,
            minor_radius=0.045,
            location=(0, 0, 1.15),
            rotation=(math.radians(ang), math.radians(20 * (i + 1)), 0),
        )
        anel = bpy.context.active_object
        anel.name = f"Detalhe_Anel_{i + 1}"
        anel.data.materials.append(mat_acento)
        bpy.ops.object.shade_smooth()

    # Luzes 3 pontos
    bpy.ops.object.light_add(type='AREA', location=(3.2, -3.0, 3.8))
    key = bpy.context.active_object
    key.data.energy = 380
    key.rotation_euler = (math.radians(52), 0, math.radians(45))

    bpy.ops.object.light_add(type='AREA', location=(-3.0, 2.6, 2.4))
    rim = bpy.context.active_object
    rim.data.energy = 210
    rim.data.color = ${temaCor}
    rim.rotation_euler = (math.radians(60), 0, math.radians(-135))

    # Câmera
    bpy.ops.object.camera_add(location=(4.2, -4.2, 2.5))
    cam = bpy.context.active_object
    cam.rotation_euler = (math.radians(68), 0, math.radians(45))
    bpy.context.scene.camera = cam

    print("[KODA] Cena Blender '${titulo}' gerada com sucesso!")


if __name__ == "__main__":
    construir_modelo()
`;

export const ROBLOX_LEADERSTATS_LUA = `--[[
  KODA OS Agent — Roblox Studio (Luau)
  Destino: ServerScriptService/KodaEconomia.server.lua
  Funcionalidades: leaderstats (Moedas & Fase), coleta segura no servidor e loja simples
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local DataStoreService = game:GetService("DataStoreService")

local economyStore = nil
pcall(function()
	economyStore = DataStoreService:GetDataStore("KodaObbyEconomia_v1")
end)

-- RemoteEvents para loja
local eventos = ReplicatedStorage:FindFirstChild("KodaEventos") or Instance.new("Folder")
eventos.Name = "KodaEventos"
eventos.Parent = ReplicatedStorage

local comprarItemEvent = eventos:FindFirstChild("ComprarItem") or Instance.new("RemoteEvent")
comprarItemEvent.Name = "ComprarItem"
comprarItemEvent.Parent = eventos

local CATALOGO = {
	VelocidadeTurbo = { preco = 50, walkSpeed = 28 },
	SuperPulo = { preco = 80, jumpPower = 78 },
	TrilhaEsmeralda = { preco = 120, cor = Color3.fromRGB(16, 185, 129) },
}

local function carregarDados(player: Player)
	if not economyStore then
		return { moedas = 25, fase = 1 }
	end
	local ok, data = pcall(function()
		return economyStore:GetAsync("u_" .. player.UserId)
	end)
	if ok and type(data) == "table" then
		return {
			moedas = tonumber(data.moedas) or 25,
			fase = tonumber(data.fase) or 1,
		}
	end
	return { moedas = 25, fase = 1 }
end

local function salvarDados(player: Player)
	if not economyStore then return end
	local stats = player:FindFirstChild("leaderstats")
	if not stats then return end
	local moedas = stats:FindFirstChild("Moedas")
	local fase = stats:FindFirstChild("Fase")
	pcall(function()
		economyStore:SetAsync("u_" .. player.UserId, {
			moedas = moedas and moedas.Value or 0,
			fase = fase and fase.Value or 1,
		})
	end)
end

Players.PlayerAdded:Connect(function(player)
	local dados = carregarDados(player)

	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local moedas = Instance.new("IntValue")
	moedas.Name = "Moedas"
	moedas.Value = dados.moedas
	moedas.Parent = leaderstats

	local fase = Instance.new("IntValue")
	fase.Name = "Fase"
	fase.Value = dados.fase
	fase.Parent = leaderstats

	print(string.format("[KODA] Jogador %s carregado (%d moedas, fase %d)", player.Name, moedas.Value, fase.Value))
end)

Players.PlayerRemoving:Connect(salvarDados)

comprarItemEvent.OnServerEvent:Connect(function(player, itemId: string)
	local item = CATALOGO[itemId]
	if not item then return end

	local stats = player:FindFirstChild("leaderstats")
	local moedas = stats and stats:FindFirstChild("Moedas")
	if not moedas or moedas.Value < item.preco then
		comprarItemEvent:FireClient(player, false, "Moedas insuficientes!")
		return
	end

	moedas.Value -= item.preco
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")

	if hum and item.walkSpeed then
		hum.WalkSpeed = item.walkSpeed
	elseif hum and item.jumpPower then
		hum.UseJumpPower = true
		hum.JumpPower = item.jumpPower
	elseif char and item.cor then
		local root = char:FindFirstChild("HumanoidRootPart")
		if root then
			local a0 = Instance.new("Attachment", root)
			local a1 = Instance.new("Attachment", root)
			a0.Position = Vector3.new(0, 1.5, 0)
			a1.Position = Vector3.new(0, -1.5, 0)
			local trail = Instance.new("Trail")
			trail.Attachment0 = a0
			trail.Attachment1 = a1
			trail.Color = ColorSequence.new(item.cor)
			trail.Lifetime = 0.65
			trail.Parent = root
		end
	end

	comprarItemEvent:FireClient(player, true, "Item equipado: " .. itemId)
end)
`;

export const ROBLOX_OBBY_BUILDER_LUA = `--[[
  KODA OS Agent — Gerador de Pista Obby Galáxia (Luau)
  Destino: ServerScriptService/GerarObbyGalaxia.server.lua
  Cria automaticamente plataformas neon, checkpoints e moedas giratórias no Workspace.
]]

local TweenService = game:GetService("TweenService")
local Players = game:GetService("Players")

local pasta = workspace:FindFirstChild("KodaObbyGalaxia") or Instance.new("Folder")
pasta.Name = "KodaObbyGalaxia"
pasta:ClearAllChildren()
pasta.Parent = workspace

local CORES = {
	Color3.fromRGB(16, 185, 129),
	Color3.fromRGB(59, 130, 246),
	Color3.fromRGB(245, 158, 11),
}

local function criarMoeda(posicao: Vector3)
	local moeda = Instance.new("Part")
	moeda.Name = "MoedaOuro"
	moeda.Shape = Enum.PartType.Cylinder
	moeda.Size = Vector3.new(0.45, 2.2, 2.2)
	moeda.Color = Color3.fromRGB(250, 204, 21)
	moeda.Material = Enum.Material.Neon
	moeda.Anchored = true
	moeda.CanCollide = false
	moeda.CFrame = CFrame.new(posicao) * CFrame.Angles(0, 0, math.rad(90))
	moeda.Parent = pasta

	-- Rotação contínua
	task.spawn(function()
		while moeda.Parent do
			moeda.CFrame *= CFrame.Angles(0, math.rad(4), 0)
			task.wait(0.03)
		end
	end)

	local cooldown = false
	moeda.Touched:Connect(function(hit)
		if cooldown then return end
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if not player then return end
		cooldown = true
		local stats = player:FindFirstChild("leaderstats")
		local moedas = stats and stats:FindFirstChild("Moedas")
		if moedas then moedas.Value += 10 end
		moeda.Transparency = 1
		task.wait(8)
		moeda.Transparency = 0
		cooldown = false
	end)
end

local totalFases = 18
for i = 1, totalFases do
	local isCheckpoint = (i == 1 or i % 6 == 0)
	local plataforma = Instance.new(isCheckpoint and "SpawnLocation" or "Part")
	plataforma.Name = isCheckpoint and ("Checkpoint_" .. i) or ("Plataforma_" .. i)
	plataforma.Anchored = true
	plataforma.Material = isCheckpoint and Enum.Material.Neon or Enum.Material.SmoothPlastic
	plataforma.Color = isCheckpoint and CORES[1] or Color3.fromRGB(24, 28, 38)
	plataforma.Size = isCheckpoint and Vector3.new(12, 1.5, 12) or Vector3.new(6.5, 1.2, 6.5)

	local x = math.sin(i * 0.7) * 8
	local y = 8 + i * 2.2
	local z = -i * 12
	plataforma.Position = Vector3.new(x, y, z)
	plataforma.Parent = pasta

	-- Borda iluminada
	local sel = Instance.new("SelectionBox")
	sel.Adornee = plataforma
	sel.Color3 = CORES[((i - 1) % #CORES) + 1]
	sel.LineThickness = 0.08
	sel.Parent = plataforma

	-- Plataforma móvel a cada 4 fases
	if not isCheckpoint and i % 4 == 0 then
		local tween = TweenService:Create(
			plataforma,
			TweenInfo.new(2.2, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true),
			{ Position = plataforma.Position + Vector3.new(7, 0, 0) }
		)
		tween:Play()
	end

	if i % 2 == 0 then
		criarMoeda(plataforma.Position + Vector3.new(0, 3.6, 0))
	end
end

print("[KODA] Obby Galáxia gerado com " .. totalFases .. " plataformas e moedas!")
`;

export const ROBLOX_ROJO_JSON = `{
  "name": "ObbyGalaxia-Roblox",
  "tree": {
    "$className": "DataModel",
    "ServerScriptService": {
      "$path": "src/server"
    },
    "StarterPlayer": {
      "StarterPlayerScripts": {
        "$path": "src/client"
      }
    },
    "ReplicatedStorage": {
      "$path": "src/shared"
    }
  }
}
`;

export const HTML5_SPACE_GAME = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>KODA — Nave Arcade</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: #07090e; color: #f4f4f5;
      font-family: Inter, system-ui, -apple-system, sans-serif;
      display: flex; flex-direction: column;
    }
    .hud {
      height: 38px; padding: 0 14px;
      display: flex; align-items: center; justify-content: space-between;
      background: rgba(15, 17, 21, 0.92);
      border-bottom: 1px solid #222630;
      font-size: 12px; font-weight: 600; letter-spacing: 0.02em;
    }
    .hud .accent { color: #10b981; font-family: ui-monospace, monospace; }
    .hud .warn { color: #f59e0b; font-family: ui-monospace, monospace; }
    canvas { flex: 1; width: 100%; height: calc(100% - 38px); display: block; cursor: crosshair; }
    .overlay {
      position: fixed; inset: 38px 0 0 0;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      gap: 12px; background: rgba(7, 9, 14, 0.78); backdrop-filter: blur(4px);
    }
    .overlay h1 { font-size: 22px; letter-spacing: -0.02em; }
    .overlay p { font-size: 12px; color: #a1a1aa; text-align: center; max-width: 260px; line-height: 1.5; }
    .btn {
      margin-top: 6px; padding: 9px 18px; border-radius: 10px;
      border: 1px solid #10b981; background: #10b981; color: #052e16;
      font-size: 12px; font-weight: 700; cursor: pointer; transition: transform .12s;
    }
    .btn:hover { transform: scale(1.03); background: #34d399; }
  </style>
</head>
<body>
  <div class="hud">
    <span>PONTOS <span id="score" class="accent">0000</span></span>
    <span>ONDA <span id="wave" class="warn">1</span></span>
    <span>VIDAS <span id="lives" class="accent">♥♥♥</span></span>
  </div>
  <canvas id="game"></canvas>
  <div id="overlay" class="overlay">
    <h1>KODA // NAVE ARCADE</h1>
    <p>Mova com o mouse, setas ou WASD. Atire com Espaço ou clique. Criado pelo motor KODA.</p>
    <button id="startBtn" class="btn">JOGAR AGORA</button>
  </div>
  <script>
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const overlay = document.getElementById('overlay');
    const startBtn = document.getElementById('startBtn');
    const scoreEl = document.getElementById('score');
    const waveEl = document.getElementById('wave');
    const livesEl = document.getElementById('lives');

    let W = 0, H = 0, running = false, score = 0, wave = 1, lives = 3, tick = 0;
    const keys = {};
    let pointerX = null, firing = false;
    const player = { x: 200, y: 300, r: 14, cooldown: 0 };
    const bullets = [], enemies = [], particles = [], stars = [];

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      player.y = H - 48;
      if (!running) player.x = W / 2;
      if (stars.length === 0) {
        for (let i = 0; i < 65; i++) {
          stars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + 0.4, v: Math.random() * 0.9 + 0.3 });
        }
      }
    }
    window.addEventListener('resize', resize);
    resize();

    window.addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Space') e.preventDefault(); });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); pointerX = e.clientX - r.left; });
    canvas.addEventListener('mousedown', () => firing = true);
    window.addEventListener('mouseup', () => firing = false);

    function spawnParticles(x, y, color, count = 12) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = Math.random() * 3.4 + 0.8;
        particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 26, color });
      }
    }

    function updateHud() {
      scoreEl.textContent = String(score).padStart(4, '0');
      waveEl.textContent = String(wave);
      livesEl.textContent = '♥'.repeat(Math.max(0, lives)) || '—';
    }

    function start() {
      score = 0; wave = 1; lives = 3; tick = 0;
      bullets.length = 0; enemies.length = 0; particles.length = 0;
      player.x = W / 2; player.cooldown = 0;
      running = true; overlay.style.display = 'none';
      updateHud();
    }
    startBtn.addEventListener('click', start);

    function loop() {
      ctx.fillStyle = '#07090e';
      ctx.fillRect(0, 0, W, H);

      for (const st of stars) {
        st.y += st.v * (running ? 1.8 : 0.6);
        if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
        ctx.fillStyle = 'rgba(228,228,231,0.45)';
        ctx.fillRect(st.x, st.y, st.s, st.s);
      }

      if (running) {
        tick++;
        wave = 1 + Math.floor(score / 250);
        const speed = 5.4;
        if (keys['ArrowLeft'] || keys['KeyA']) { player.x -= speed; pointerX = null; }
        if (keys['ArrowRight'] || keys['KeyD']) { player.x += speed; pointerX = null; }
        if (pointerX !== null) player.x += (pointerX - player.x) * 0.22;
        player.x = Math.max(20, Math.min(W - 20, player.x));

        if (player.cooldown > 0) player.cooldown--;
        if ((keys['Space'] || firing) && player.cooldown === 0) {
          bullets.push({ x: player.x, y: player.y - 16, vy: -8.5 });
          player.cooldown = 9;
        }

        const spawnEvery = Math.max(18, 52 - wave * 4);
        if (tick % spawnEvery === 0) {
          enemies.push({
            x: 24 + Math.random() * (W - 48), y: -20,
            r: 12 + Math.random() * 8,
            vy: 1.7 + Math.random() * 1.4 + wave * 0.25,
            hp: Math.random() > 0.78 ? 2 : 1,
          });
        }

        // Nave
        ctx.save();
        ctx.translate(player.x, player.y);
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.moveTo(0, -17); ctx.lineTo(14, 13); ctx.lineTo(0, 7); ctx.lineTo(-14, 13);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(-2, -6, 4, 8);
        ctx.restore();

        // Tiros
        ctx.fillStyle = '#34d399';
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i]; b.y += b.vy;
          ctx.fillRect(b.x - 1.5, b.y - 8, 3, 12);
          if (b.y < -20) bullets.splice(i, 1);
        }

        // Inimigos
        for (let i = enemies.length - 1; i >= 0; i--) {
          const en = enemies[i]; en.y += en.vy;
          ctx.strokeStyle = en.hp > 1 ? '#f59e0b' : '#3b82f6';
          ctx.lineWidth = 2;
          ctx.fillStyle = 'rgba(15,23,42,0.85)';
          ctx.beginPath(); ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

          let hit = false;
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (Math.hypot(en.x - b.x, en.y - b.y) < en.r + 4) {
              bullets.splice(j, 1); en.hp--;
              if (en.hp <= 0) {
                score += 25; updateHud();
                spawnParticles(en.x, en.y, '#10b981', 14);
                enemies.splice(i, 1); hit = true; break;
              } else {
                spawnParticles(en.x, en.y, '#f59e0b', 6);
              }
            }
          }
          if (hit) continue;

          if (Math.hypot(en.x - player.x, en.y - player.y) < en.r + player.r || en.y > H + 24) {
            spawnParticles(en.x, Math.min(en.y, H - 10), '#ef4444', 18);
            enemies.splice(i, 1);
            lives--; updateHud();
            if (lives <= 0) {
              running = false;
              overlay.innerHTML = '<h1>FIM DE JOGO</h1><p>Pontuação final: <strong style="color:#10b981">' + score + '</strong> · Onda ' + wave + '</p><button id="retryBtn" class="btn">JOGAR NOVAMENTE</button>';
              overlay.style.display = 'flex';
              document.getElementById('retryBtn').addEventListener('click', start);
            }
          }
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i]; p.x += p.vx; p.y += p.vy; p.life--;
        ctx.globalAlpha = Math.max(0, p.life / 26);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, 3, 3);
        ctx.globalAlpha = 1;
        if (p.life <= 0) particles.splice(i, 1);
      }

      requestAnimationFrame(loop);
    }
    loop();
  </script>
</body>
</html>
`;

export const HTML5_RUNNER_GAME = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>KODA — Cyber Runner</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #09090b; color: #f4f4f5; font-family: Inter, system-ui, sans-serif; display: flex; flex-direction: column; }
    .hud { height: 38px; padding: 0 14px; display: flex; justify-content: space-between; align-items: center; background: #0f1115; border-bottom: 1px solid #222630; font-size: 12px; font-weight: 600; }
    .val { color: #10b981; font-family: ui-monospace, monospace; }
    canvas { flex: 1; width: 100%; height: calc(100% - 38px); display: block; }
  </style>
</head>
<body>
  <div class="hud">
    <span>CYBER RUNNER</span>
    <span>DISTÂNCIA <span id="dist" class="val">0m</span></span>
    <span>RECORDE <span id="best" class="val">0m</span></span>
  </div>
  <canvas id="c"></canvas>
  <script>
    const c = document.getElementById('c'), ctx = c.getContext('2d');
    const distEl = document.getElementById('dist'), bestEl = document.getElementById('best');
    let W = 0, H = 0, groundY = 0, speed = 5.2, dist = 0, best = 0, alive = true, timer = 0;
    const p = { x: 74, y: 0, vy: 0, w: 24, h: 32, onGround: true };
    const obs = [];
    function resize() {
      const d = Math.min(devicePixelRatio || 1, 2);
      W = c.clientWidth; H = c.clientHeight;
      c.width = W * d; c.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      groundY = H - 64;
      if (p.onGround) p.y = groundY - p.h;
    }
    addEventListener('resize', resize); resize();
    function jump() {
      if (!alive) { alive = true; dist = 0; speed = 5.2; obs.length = 0; p.y = groundY - p.h; p.vy = 0; return; }
      if (p.onGround) { p.vy = -12.6; p.onGround = false; }
    }
    addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); jump(); } });
    c.addEventListener('pointerdown', jump);
    function frame() {
      ctx.fillStyle = '#09090b'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#222630'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, groundY); ctx.lineTo(W, groundY); ctx.stroke();
      if (alive) {
        timer++; dist += speed * 0.08; speed = Math.min(11.5, 5.2 + dist * 0.004);
        distEl.textContent = Math.floor(dist) + 'm';
        p.vy += 0.65; p.y += p.vy;
        if (p.y >= groundY - p.h) { p.y = groundY - p.h; p.vy = 0; p.onGround = true; }
        if (timer % Math.max(46, Math.floor(96 - speed * 4)) === 0) {
          obs.push({ x: W + 20, w: 18 + Math.random() * 14, h: 24 + Math.random() * 22 });
        }
        for (let i = obs.length - 1; i >= 0; i--) {
          const o = obs[i]; o.x -= speed;
          ctx.fillStyle = '#ef4444'; ctx.fillRect(o.x, groundY - o.h, o.w, o.h);
          if (p.x < o.x + o.w && p.x + p.w > o.x && p.y + p.h > groundY - o.h) {
            alive = false; best = Math.max(best, Math.floor(dist)); bestEl.textContent = best + 'm';
          }
          if (o.x + o.w < 0) obs.splice(i, 1);
        }
      } else {
        ctx.fillStyle = '#f4f4f5'; ctx.font = '600 16px Inter, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('CLIQUE OU APERTE ESPAÇO PARA REINICIAR', W / 2, H / 2 - 12);
      }
      ctx.fillStyle = '#10b981'; ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#ecfdf5'; ctx.fillRect(p.x + 15, p.y + 6, 5, 5);
      requestAnimationFrame(frame);
    }
    frame();
  </script>
</body>
</html>
`;

export const ORGANIZE_DOWNLOADS_PY = `"""
KODA OS Agent — Organizador Automático de Downloads
Classifica arquivos em pastas por extensão sem sobrescrever nada.
"""
import os
import shutil
from pathlib import Path

CATEGORIAS = {
    "3D_e_Jogos": {".blend", ".fbx", ".obj", ".glb", ".gltf", ".rbxl", ".rbxm", ".unitypackage"},
    "Codigo_e_Scripts": {".py", ".lua", ".js", ".ts", ".html", ".css", ".cs", ".gd", ".json"},
    "Imagens": {".png", ".jpg", ".jpeg", ".webp", ".svg", ".psd", ".gif"},
    "Videos_e_Audio": {".mp4", ".mkv", ".mov", ".mp3", ".wav", ".ogg"},
    "Documentos": {".pdf", ".docx", ".xlsx", ".pptx", ".txt", ".md"},
    "Compactados": {".zip", ".rar", ".7z", ".tar", ".gz"},
    "Instaladores": {".exe", ".msi", ".dmg", ".deb", ".AppImage"},
}


def organizar_downloads(dry_run: bool = False):
    pasta = Path.home() / "Downloads"
    if not pasta.exists():
        print(f"[KODA] Pasta não encontrada: {pasta}")
        return

    movidos = 0
    for item in pasta.iterdir():
        if not item.is_file() or item.name.startswith("."):
            continue
        ext = item.suffix.lower()
        destino_nome = "Outros"
        for cat, exts in CATEGORIAS.items():
            if ext in exts:
                destino_nome = cat
                break

        destino_dir = pasta / destino_nome
        destino = destino_dir / item.name
        if destino.exists():
            destino = destino_dir / f"{item.stem}_copia{item.suffix}"

        if dry_run:
            print(f"[SIMULAÇÃO] {item.name} -> {destino_nome}/")
        else:
            destino_dir.mkdir(exist_ok=True)
            shutil.move(str(item), str(destino))
            print(f"[MOVIDO] {item.name} -> {destino_nome}/")
        movidos += 1

    print(f"[KODA] Concluído! {movidos} arquivo(s) processado(s).")


if __name__ == "__main__":
    organizar_downloads(dry_run=False)
`;
