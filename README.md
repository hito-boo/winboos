# Winboos 98 (`v0.1.0`)

Desktop retrô colaborativo no navegador inspirado no **Windows 98**, feito para criar um ambiente virtual nostálgico e interativo onde amigos podem personalizar o espaço e passar tempo juntos.

> **Status:** Em desenvolvimento ativo - versão atual **`v0.1.0`** (Fundação, SO Win98 e Personalização).

---

## O que já existe na `v0.1.0`

- **Tela Preta de Login & Link da Sala (`?room=...`):**
  - Tela inicial de boot/logon para escolher **Apelido** e **Nome da Sala** antes de ligar o sistema.
  - Pop-up automático ao entrar na área de trabalho para copiar o link de convite, além do app **Sala / Logon** e persistência local no navegador.
- **Desktop Win98 Interativo (`100vw x 100vh`):**
  - Fundo clássico `#008080`, ícones com clique simples, duplo clique, arraste individual/em grupo e **seleção múltipla por caixa de arraste** (marquee).
  - Menu de contexto (clique direito) com *Organizar Ícones*, *Atualizar*, *Personalizar Cursor...*, *Sala / Logon...*, *Sobre o Winboos...* e *Propriedades...*.
- **Barra de Tarefas & Menu Iniciar:**
  - Botão **Iniciar** com menu clássico (faixa vertical azul **"Winboos 98"**), lista de janelas abertas (minimizar/restaurar) e bandeja com atalho de cursor, usuário/sala e relógio ao vivo.
- **Gerenciador de Janelas (`WindowManager`):**
  - Arraste pela barra de título, redimensionamento por todas as bordas e cantos (com cursor de redimensionamento dedicado), minimizar, maximizar/restaurar, fechar, foco (`z-index`), barra ativa azul vs. inativa cinza e separação arquitetural de escopo (`shared` vs. `local`).
- **Propriedades de Vídeo:**
  - Pré-visualização ao vivo em mini-monitor CRT, paleta clássica Win98 + cor livre, presets leves em SVG/CSS (*Nuvens*, *Ladrilho Geométrico*, *Grade Retrô*, *Noite Estrelada*), upload ou URL de imagem e modos (*Centralizar*, *Lado a lado*, *Estender*, *Ajustar*).
- **Propriedades de Cursor:**
  - Ponteiro de baixa latência, seta clássica Win98 por padrão, 6 presets SVG + imagem customizada (upload/URL), cor, borda, espessura, tamanho, rastros limitados (*Clássico Win98*, *Brilhos / Pixels*, *Fita / Linha* + intensidade) e caixa de teste ao vivo.
- **Meu Winboos & Sobre o Winboos:**
  - Resumo da sessão, espaço reservado para a lista de usuários online na sala (conectada na `v0.2.0`) e janela de leitura apresentando a ideia, stack e autor do projeto.

---

## Roadmap de Versões

- [x] **`v0.1.0` - Fundação, SO Win98 e Personalização:** Monorepo, área de trabalho, gerenciador de janelas, tela preta de login, vídeo/wallpaper, cursor customizável com rastros, seleção múltipla e janelas do sistema.
- [ ] **`v0.2.0` - Motor Colaborativo em Tempo Real:** Servidor WebSocket + Yjs, sincronização ao vivo do ambiente da sala (wallpaper, janelas colaborativas e ícones) e presença multiusuário (cursores customizados, rastros e lista de participantes online).
- [ ] **`v0.3.0` - Mini-Apps Colaborativos:** Bloco de Notas / Post-its no Desktop, Paint compartilhado e Chat retrô estilo MSN/mIRC.
- [ ] **`v1.0.0` - Polimento, Sons & Deploy:** Efeitos sonoros retrô, interações extras (incluindo expansão criativa da caixa de seleção múltipla do Desktop) e publicação online.

---

## Estrutura do Monorepo

```text
winboos/
├── client/   # Front-end React + TypeScript + Vite (SO Win98 e mini-apps)
├── server/   # Back-end Node.js + TypeScript (base pronta para WebSockets/Yjs)
└── shared/   # Contratos e tipos compartilhados entre client e server
```

---

## Tecnologias Utilizadas

- **Front-end:** React 18, TypeScript, Vite, CSS retrô Win98 + SVG
- **Back-end & Tempo Real:** Node.js, TypeScript *(WebSockets + Yjs na `v0.2.0`)*
- **Ferramentas:** npm workspaces, desenvolvido com apoio do **Google Antigravity**

---

## Como Executar Localmente

**Pré-requisitos:** Node.js 20+ e npm 10+.

```bash
# 1. Instalar dependências do monorepo
npm install

# 2. Compilar pacotes compartilhados e projetos (opcional para checagem)
npm run build

# 3. Iniciar o cliente em modo desenvolvimento
npm run dev
```

Depois, abra `http://localhost:5173/` no navegador.

---

## Autor

**Vitor da Rocha Machado** - Desenvolvedor formado em Ciência da Computação pela Universidade Estadual de Maringá (UEM).

- GitHub: [github.com/hito-boo](https://github.com/hito-boo)
- Spotify: [Perfil no Spotify](https://open.spotify.com/user/f0kfu4or7677obchbjl7raj1n)
- Steam: [steamcommunity.com/id/vitorball](https://steamcommunity.com/id/vitorball/)

Obrigado por visitar e testar o **Winboos**! :)
