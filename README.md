# Winboos 98 (`v0.3.2`)

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![WebSockets](https://img.shields.io/badge/WebSockets-000080?style=flat-square&logo=socketdotio&logoColor=white)
![Yjs](https://img.shields.io/badge/Yjs-008080?style=flat-square&logo=yjs&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3_Win98-1572B6?style=flat-square&logo=css3&logoColor=white)

Desktop retrô colaborativo no navegador inspirado no **Windows 98**, feito para criar um ambiente virtual nostálgico e interativo onde amigos podem personalizar o espaço e passar tempo juntos.

> **Status:** Em desenvolvimento ativo - versão atual **`v0.3.2`** (Winboos Messenger: Chat da Sala & DMs Privadas).

---

## O que já existe até a `v0.3.2`

- **Motor Colaborativo em Tempo Real & Segurança (WebSockets + Yjs):**
  - Servidor WebSocket + Yjs (`server/`) com isolamento por sala (`ws://<host>:3001/<roomCode>`), heartbeat de 30s contra conexões fantasma, grace period de 5 minutos, validação de `Origin` (anti-CSWSH), limites de payload/documento/conexões/rate limit e cabeçalhos HTTP defensivos.
  - Sincronização ao vivo do ambiente da sala via `Y.Doc` com validação rigorosa de schema e limites para todos os dados recebidos (plano de fundo, ícones, janelas `shared`, texto colaborativo via `Y.Text` e `Awareness`), URLs externas restritas a `https://` com `no-referrer` e códigos aleatórios de sala gerados com `crypto.getRandomValues`.
  - Presença em tempo real via `Awareness`: cursores remotos suaves com formato customizado, rastro e etiqueta retrô com apelido, indicador LED de status na bandeja, contador de participantes online, lista real de usuários em **Meu Winboos** e notificações retrô de entrada/saída.
- **Mural da Sala (`scope: 'shared'`, `singleton: true`):**
  - Quadro coletivo único da sala sincronizado ao vivo via `Y.Text` (`YDOC_KEYS.SCRATCHPAD`) para recados rápidos e rascunhos compartilhados por todos.
- **Sistema de Arquivos Virtual do Desktop (`YDOC_KEYS.FILES`):**
  - Salve e importe arquivos `.txt`, `.png` e `.gif` diretamente na Área de Trabalho compartilhada da sala (via menu de contexto do Desktop, Bloco de Notas ou Paint), com posicionamento automático em células livres, alerta/confirmação de sobrescrita, validação real por *magic bytes*, compressão adaptativa de PNG via `<canvas>` e preservação de frames em GIF animado.
  - Menu de contexto específico para arquivos (clique direito no PC ou long-press no celular): *Abrir*, *Renomear...* (com bloqueio de duplicatas), *Baixar no PC* e *Excluir* (sincronizado para toda a sala), mantendo ícones padrão do sistema protegidos.
- **Paint Retrô Colaborativo (`scope: 'shared'`):**
  - Estilo MS Paint 98 com pincel, borracha, linha, retângulo, elipse (contorno ou preenchido), **Balde de Tinta (flood fill por região de cor)** + preencher fundo, espessura ajustável, paleta de 28 cores + `WinColorPicker` livre, desfazer (`Ctrl+Z`), limpar tela, prévia do traço ao vivo via `Awareness` e commit em `Y.Array`.
  - Suporta salvar desenhos `.png` na Área de Trabalho (com confirmação de sobrescrita), importar imagens estáticas (`.png` ou `.gif` de 1 quadro), baixar `.png` no PC ou aplicar direto como papel de parede da sala.
- **Visualizador de Imagens Retrô (`scope: 'shared'`, multi-janela):**
  - Abre arquivos `.png` e `.gif` (preservando animação) diretamente do Desktop com controles de **Zoom (`-`, `+`, `Ajustar`, `100%`, até `400%` e `Ctrl + Scroll`)**, dimensões da imagem e ações rápidas: *Baixar no PC*, *Papel de Parede* (inclusive GIF animado), *Abrir no Paint* (habilitado para imagens não animadas) e *Excluir*.
- **Winboos Messenger (`scope: 'shared'`, Chat da Sala + DMs privadas):**
  - Mensagens em tempo real via `Y.Array` (poda automática nas últimas 300), canal `# Chat da Sala` + conversas **DM privadas** entre usuários da sala (com filtro de privacidade, badge de não lidas por conversa e indicador *"digitando..."* por canal via `Awareness`), lista ao vivo de participantes online (recolhível no mobile), 10 emoticons pixel-art em SVG com seletor clicável, comandos `/me` e `/ajuda`, **Chamar Atenção (tremida MSN)** com cooldown de 10s e opção local *Tremida ON/OFF*, anti-flood e **badge de mensagens não lidas** na Barra de Tarefas e na bandeja.
- **Bloco de Notas Colaborativo (`scope: 'shared'`, multi-janela):**
  - Suporta múltiplas janelas abertas simultaneamente sem misturar documentos: cada nova janela sem título tem seu próprio rascunho independente e cada arquivo `.txt` abre em sua própria janela sincronizada via `Y.Text` com preservação de cursor, barra de menu (*Arquivo*, *Editar*, *Exibir*), quebra de linha automática, 3 tamanhos de fonte, download `.txt`, barra de status e atalho para fixar texto como Post-it.
- **Post-its Colaborativos no Desktop (`Post-it` app):**
  - Aplicativo próprio na Área de Trabalho e no Menu Iniciar (abrir já cria e foca o novo bilhete), com 5 cores pastéis retrô + seletor de cor livre (`WinColorPicker`), arraste via Pointer Events (mouse e toque), edição sincronizada, exclusão e atalhos pelo menu de contexto do Desktop e Bloco de Notas.

- **Tela Preta de Login & Link da Sala (`?room=...`):**
  - Tela inicial de boot/logon para escolher **Apelido** e **Nome da Sala** antes de ligar o sistema.
  - Pop-up automático ao entrar na área de trabalho para copiar o link de convite, além do app **Sala / Logon** e persistência local no navegador.
- **Desktop Win98 Interativo (`100vw x 100vh`):**
  - Fundo clássico `#008080`, ícones com clique simples, duplo clique, arraste individual/em grupo e **seleção múltipla por caixa de arraste** (marquee).
  - Menu de contexto (clique direito) com *Organizar Ícones*, *Atualizar*, *Personalizar Cursor...*, *Sala / Logon...*, *Sobre o Winboos...* e *Propriedades...*.
- **Barra de Tarefas & Menu Iniciar:**
  - Botão **Iniciar** com menu clássico (faixa vertical azul **"Winboos 98"**), lista de janelas abertas (minimizar/restaurar) e bandeja com atalho de cursor, usuário/sala e relógio ao vivo.
- **Gerenciador de Janelas (`WindowManager`):**
  - Arraste pela barra de título, redimensionamento por todas as bordas e cantos (com cursor de redimensionamento dedicado), minimizar, maximizar/restaurar, fechar, foco (`z-index`), barra ativa azul vs. inativa cinza, proteção anti-spam de abertura rápida (até 6 novas janelas compartilhadas a cada 8s + teto de 20 na sala), menu de contexto na Barra de Tarefas (*Fechar todas de um app*, *Minimizar/Restaurar todas*, *Fechar todas as janelas*) e separação arquitetural de escopo (`shared` vs. `local`).
- **Propriedades de Vídeo:**
  - Pré-visualização ao vivo em mini-monitor CRT, paleta clássica Win98 + cor livre, presets leves em SVG/CSS (*Nuvens*, *Ladrilho Geométrico*, *Grade Retrô*, *Noite Estrelada*), upload ou URL de imagem e modos (*Centralizar*, *Lado a lado*, *Estender*, *Ajustar*).
- **Propriedades de Cursor:**
  - Ponteiro de baixa latência, seta clássica Win98 por padrão, 6 presets SVG + imagem customizada (upload/URL), cor, borda, espessura, tamanho, rastros limitados (*Clássico Win98*, *Brilhos / Pixels*, *Fita / Linha* + intensidade) e caixa de teste ao vivo.
- **Meu Winboos & Sobre o Winboos:**
  - Resumo da sessão com status da conexão, lista ao vivo de usuários online na sala (com mini-preview do cursor de cada participante) e janela de leitura apresentando a ideia, stack e autor do projeto.

---

## Roadmap de Versões

- [x] **`v0.1.0` - Fundação, SO Win98 e Personalização:** Monorepo, área de trabalho, gerenciador de janelas, tela preta de login, vídeo/wallpaper, cursor customizável com rastros, seleção múltipla e janelas do sistema.
- [x] **`v0.2.0` - Motor Colaborativo em Tempo Real:** Servidor WebSocket + Yjs, sincronização ao vivo do ambiente da sala (wallpaper, janelas colaborativas, ícones e Mural da Sala) e presença multiusuário (cursores customizados, rastros, notificações e lista de participantes online).
- [x] **`v0.2.1` - Hardening de Segurança:** Limites de payload/conexões/rate limit e proteção anti-CSWSH no servidor, validação de schema Yjs/Awareness, sanitização de URLs (`https://` + `no-referrer`), compressão adaptativa de imagens até 15 MB e códigos de sala com entropia criptográfica.
- [x] **`v0.2.2` - Padronização de UI & Suporte a GIF Animado:** Nomenclatura e rodapés padronizados entre *Propriedades de Vídeo* e *Propriedades de Cursor* (`Upload...`, `Imagem Personalizada`, `Restaurar Padrão`) e preservação completa de frames de GIF animado em uploads e URLs `https://`.
- [x] **`v0.2.3` - Adaptação Mobile & Touch:** Layout `100dvh` com `safe-area-inset-bottom` garantindo a Barra de Tarefas visível no celular, janelas e diálogos responsivos (`<= 640px`), gestos unificados via Pointer Events (arraste, redimensionamento, seleção múltipla, toque duplo/selecionado e menu de contexto por long-press).
- [x] **`v0.2.3.1` - Seleção Múltipla & Marquee Compartilhados:** Visualização em tempo real do quadrado de seleção (*marquee*) e dos ícones selecionados pelos demais participantes da sala via `Awareness`, com etiqueta retrô do autor.
- [x] **`v0.3.0` - Base Modular, Arquivos no Desktop, Bloco de Notas & Post-its:** Contratos divididos por domínio (`os.ts`, `apps.ts`, `sanitizers.ts`), store desacoplado, sistema de arquivos virtual `.txt` no Desktop, Bloco de Notas Win98 colaborativo e Post-its coloridos sobre a Área de Trabalho.
- [x] **`v0.3.1` - Paint Retrô Colaborativo, Visualizador `.png`/`.gif` & Importação de Arquivos:** Mini-app de desenho compartilhado estilo MS Paint 98 (`Awareness` + `Y.Array`), salvamento `.png` no Desktop, Visualizador de Imagens `.png`/`.gif` e importação segura de `.txt`/`.png`/`.gif` no Desktop, Bloco de Notas e Paint.
- [x] **`v0.3.2` - Winboos Messenger (Chat da Sala & DMs):** Mensagens em tempo real com canal `# Chat da Sala` e DMs privadas entre participantes, lista online, 10 emoticons pixel-art, `/me`, indicador "digitando...", *Chamar Atenção* (tremida MSN com cooldown e silenciar), badge de não lidas na Barra de Tarefas/bandeja e reflow automático dos ícones no zoom do navegador.
- [ ] **`v0.4.0` - Winboos Pet:** Mascote coletivo pixel-art compartilhado na sala com interações em grupo (alimentar, brincar, carinho com o cursor e reações a eventos do ambiente).
- [ ] **`v0.5.0` - Tier List Colaborativa:** Ranking interativo em tempo real aproveitando imagens `.png`/`.gif` do Desktop e cards criados na hora pela sala.
- [ ] **`v0.6.0` - Prompt de Comando Social (`C:\WINBOOS>`):** Terminal MS-DOS retrô com comandos divertidos e *easter eggs* interativos para a sala.
- [ ] **`v0.7.0` - Efeitos Sonoros Retrô & Winboos Jukebox:** Sons clássicos Win98 opcionais com controle na bandeja, seguidos por uma caixinha retrô (abrível/minimizável) com fila compartilhada de áudio/vídeo.
- [ ] **`v0.8.0` - Interações Orgânicas do Ambiente:** Interações espontâneas fora de aplicativos, diretamente no Desktop e entre cursores (captura de cursor pela caixa de seleção múltipla, emotes rápidos e mais).

---

## Estrutura do Monorepo

```text
winboos/
├── client/   # Front-end React + TypeScript + Vite (SO Win98, sync Yjs e mini-apps)
├── server/   # Back-end Node.js + TypeScript (WebSockets + Yjs multi-sala)
└── shared/   # Contratos e tipos compartilhados entre client e server
```

---

## Tecnologias Utilizadas

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![WebSockets](https://img.shields.io/badge/WebSockets-000080?style=flat-square&logo=socketdotio&logoColor=white)
![Yjs](https://img.shields.io/badge/Yjs-008080?style=flat-square&logo=yjs&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3_Win98-1572B6?style=flat-square&logo=css3&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=flat-square&logo=vercel&logoColor=white)
![Render](https://img.shields.io/badge/Render-46E3B7?style=flat-square&logo=render&logoColor=black)

- **Front-end:** React 18, TypeScript, Vite, Yjs (`y-websocket`), CSS retrô Win98 + SVG
- **Back-end & Tempo Real:** Node.js, TypeScript, WebSockets (`ws`), Yjs (`y-protocols`, `lib0`)
- **Deploy & Ferramentas:** Vercel, Render, npm workspaces, desenvolvido com apoio do **Google Antigravity**

---

## Como Executar Localmente

**Pré-requisitos:** Node.js 20+ e npm 10+.

```bash
# 1. Instalar dependências do monorepo
npm install

# 2. Compilar pacotes compartilhados e projetos (opcional para checagem)
npm run build

# 3. Iniciar servidor WebSocket/Yjs (:3001) e cliente Vite (:5173) juntos
npm run dev
```

Depois, abra `http://localhost:5173/` em duas abas (usando o mesmo link `?room=...`) para testar a colaboração em tempo real.

---

## Autor

**Vitor da Rocha Machado** - Desenvolvedor formado em Ciência da Computação pela Universidade Estadual de Maringá (UEM).

- GitHub: [github.com/hito-boo](https://github.com/hito-boo)
- Spotify: [Perfil no Spotify](https://open.spotify.com/user/f0kfu4or7677obchbjl7raj1n)
- Steam: [steamcommunity.com/id/vitorball](https://steamcommunity.com/id/vitorball/)

Obrigado por visitar e testar o **Winboos**! :)
