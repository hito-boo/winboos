import React from 'react';
import { WinIcon } from '../../assets/icons';
import type { AppComponentProps } from '../logon/LogonApp';

const FEATURES = [
  {
    name: 'Desktop & Janelas Win98',
    desc: 'Área de trabalho interativa com ícones, seleção múltipla, barra de tarefas e janelas arrastáveis/redimensionáveis.',
  },
  {
    name: 'Vídeo & Cursor Customizáveis',
    desc: 'Papéis de parede retrô ou enviados por você, além de cursores personalizados com presets, cores e rastros.',
  },
  {
    name: 'Salas Colaborativas em Tempo Real',
    desc: 'Ambiente compartilhado por link via WebSockets + Yjs para ver janelas, wallpaper, ícones e cursores dos amigos ao vivo.',
  },
  {
    name: 'Mini-Apps Sociais (Em breve)',
    desc: 'Bloco de Notas/Post-its, Paint compartilhado e Chat retrô estilo MSN/mIRC.',
  },
] as const;

const TECH_STACK = [
  'React',
  'TypeScript',
  'Vite',
  'Node.js',
  'WebSockets + Yjs',
  'Google Antigravity',
] as const;

const AUTHOR_LINKS = [
  { label: 'GitHub', url: 'https://github.com/hito-boo' },
  { label: 'Spotify', url: 'https://open.spotify.com/user/f0kfu4or7677obchbjl7raj1n' },
  { label: 'Steam', url: 'https://steamcommunity.com/id/vitorball/' },
] as const;

export const ProjectInfoApp: React.FC<AppComponentProps> = ({ onClose }) => {
  return (
    <div className="w98-col" style={{ height: '100%', gap: 7 }}>
      <div
        className="w98-row"
        style={{
          background: 'linear-gradient(90deg, #000080 0%, #1084d0 100%)',
          color: '#ffffff',
          padding: '7px 10px',
          gap: 10,
        }}
      >
        <WinIcon name="win-logo" size={28} />
        <div>
          <div style={{ fontSize: 14, fontWeight: 'bold' }}>Sobre o Winboos 98</div>
          <div style={{ fontSize: 11, opacity: 0.92 }}>
            Um desktop retrô virtual para interagir e passar tempo com amigos (em desenvolvimento)
          </div>
        </div>
      </div>

      <fieldset className="w98-fieldset" style={{ padding: '6px 9px 7px' }}>
        <legend>A Ideia</legend>
        <div style={{ lineHeight: 1.38 }}>
          O <strong>Winboos</strong> é um ambiente virtual interativo inspirado no Windows 98,
          criado para que pessoas possam se reunir em salas compartilhadas, personalizar o espaço
          e passar tempo juntas de forma leve e nostálgica. O projeto ainda está em desenvolvimento
          ativo e recebendo novas funcionalidades a cada versão.
        </div>
      </fieldset>

      <fieldset className="w98-fieldset" style={{ padding: '6px 9px 7px' }}>
        <legend>Funcionalidades e Aplicativos Principais</legend>
        <ul style={{ margin: 0, paddingLeft: 16, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {FEATURES.map((item) => (
            <li key={item.name} style={{ lineHeight: 1.32 }}>
              <strong>{item.name}:</strong> {item.desc}
            </li>
          ))}
        </ul>
      </fieldset>

      <fieldset className="w98-fieldset" style={{ padding: '6px 9px 7px' }}>
        <legend>Tecnologias Utilizadas</legend>
        <div className="w98-col" style={{ gap: 4 }}>
          <div className="w98-row" style={{ flexWrap: 'wrap', gap: 5 }}>
            {TECH_STACK.map((tech) => (
              <span key={tech} className="w98-tag">
                {tech}
              </span>
            ))}
          </div>
          <div style={{ fontSize: 10, color: '#333333' }}>
            Construído em monorepo TypeScript com apoio do <strong>Google Antigravity</strong>.
          </div>
        </div>
      </fieldset>

      <fieldset className="w98-fieldset" style={{ padding: '6px 9px 7px' }}>
        <legend>Autor</legend>
        <div className="w98-col" style={{ gap: 5 }}>
          <div>
            <strong>Vitor da Rocha Machado</strong>
          </div>
          <div style={{ lineHeight: 1.38 }}>
            Olá! Sou desenvolvedor, formado em Ciência da Computação pela Universidade Estadual de
            Maringá (UEM). No meu tempo livre, gosto de dar vida às minhas ideias, aproveitar umas
            músicas e imergir em certos jogos.
          </div>
          <div
            className="w98-sunken-surface"
            style={{
              padding: '4px 8px',
              background: '#ffffe1',
              color: '#000000',
              fontWeight: 'bold',
            }}
          >
            Obrigado por estar utilizando o Winboos! :)
          </div>
          <div className="w98-row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 1 }}>
            {AUTHOR_LINKS.map((link) => (
              <a
                key={link.label}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="w98-btn w98-btn-sm"
              >
                {link.label}
              </a>
            ))}
          </div>
        </div>
      </fieldset>

      <div className="w98-dialog-footer" style={{ marginTop: 'auto', paddingTop: 2 }}>
        <button type="button" className="w98-btn is-default" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
};
