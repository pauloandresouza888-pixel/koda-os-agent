# KODA OS Agent — Agente de IA para seu Notebook

O **KODA** é uma IA estilo Codex em português (pt-BR) por **voz e texto** para programar jogos, controlar **Blender 3D (`bpy`)**, sincronizar scripts no **Roblox Studio (`Luau`)**, gerenciar arquivos e abrir programas do seu notebook com aprovação de segurança.

---

## Como abrir como App no Windows

Você tem **3 formas** de usar o KODA como aplicativo no Windows:

### 1. Executável nativo (`.exe`) gerado automaticamente pelo GitHub Actions
1. Neste repositório, clique na aba **Actions**.
2. Selecione **Build KODA Windows App (.exe)** e clique em **Run workflow** (ou abra a execução automática mais recente).
3. Ao terminar, baixe o arquivo **`KODA-OS-Agent-Windows`** em **Artifacts**.
4. Extraia e abra **`KODA-OS-Agent-Portable.exe`** (ou instale com **`KODA-OS-Agent-Setup.exe`**).

### 2. Instalar como App PWA pelo Edge ou Chrome
Abra a URL do KODA no Microsoft Edge ou Google Chrome e clique no ícone **Instalar aplicativo** na barra de endereços. Ele cria um atalho no Menu Iniciar e abre em janela própria, sem abas de navegador.

### 3. Atalho instantâneo (`desktop/KODA-Abrir-App.bat`)
Execute `desktop\KODA-Abrir-App.bat` (ou passe a URL como argumento):
```bat
desktop\KODA-Abrir-App.bat http://127.0.0.1:3000
```

---

## Como rodar o KODA localmente no seu notebook (100% offline/próprio)

### Pré-requisitos
- [Node.js 20+](https://nodejs.org/)
- [Python 3.10+](https://www.python.org/downloads/) (para a Ponte Local de controle do PC)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) ou PostgreSQL local

### Jeito mais fácil no Windows (1 clique)
Extraia o repositório e dê duplo clique em **`INICIAR-KODA.bat`** na pasta raiz. Ele cria o `.env`, sobe o PostgreSQL (se o Docker Desktop estiver aberto), instala as dependências, cria as tabelas, inicia o servidor em `http://127.0.0.1:3000` e abre o KODA em modo aplicativo (Edge/Chrome).

### Passo a passo manual
```bash
# 1. Copiar variáveis de ambiente
copy .env.example .env

# 2. Subir o banco PostgreSQL (via Docker)
docker compose up -d

# 3. Instalar dependências
npm install

# 4. Criar tabelas no banco
npx drizzle-kit push

# 5. Iniciar o KODA
npm run dev
```

Depois abra `http://127.0.0.1:3000` (ou use o app Windows `.exe` apontando para `http://127.0.0.1:3000`).

---

## Como ativar o controle real do PC (Ponte Local)

1. No painel do KODA, abra **Ponte do PC**.
2. Baixe `koda-ponte-local.zip` (ou copie o comando de 1 linha para PowerShell).
3. Extraia e dê duplo clique em **`instalar-koda.bat`**.
4. **(Opcional — Roblox Studio)** O instalador já copia `KodaSync.lua` para `%LOCALAPPDATA%\Roblox\Plugins\`. No Roblox Studio, ative *Game Settings → Security → Allow HTTP Requests* e clique em **KODA Sync** na aba Plugins.
