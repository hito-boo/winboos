import React from 'react';
import { WinIcon } from '../../assets/icons';
import { CursorGraphic } from '../../os/cursors';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../logon/LogonApp';

const STATUS_LABELS = {
  connected: 'Conectado em tempo real',
  connecting: 'Conectando ao servidor...',
  reconnecting: 'Reconectando à sala...',
  offline: 'Desconectado (offline)',
} as const;

export const AboutApp: React.FC<AppComponentProps> = ({ onClose }) => {
  const { userProfile, windows, remoteUsers, connectionStatus, openApp } = useOS();

  const currentUserName = userProfile.nickname || 'Visitante98';
  const participants = [
    {
      key: 'local-user',
      nickname: currentUserName,
      cursor: userProfile.cursor,
      isLocal: true,
    },
    ...remoteUsers.map((remote) => ({
      key: `remote-${remote.clientId}`,
      nickname: remote.nickname,
      cursor: remote.cursor,
      isLocal: false,
    })),
  ];

  return (
    <div className="w98-col" style={{ height: '100%', gap: 10 }}>
      <div
        className="w98-row"
        style={{
          background: 'linear-gradient(90deg, #000080 0%, #1084d0 100%)',
          color: '#ffffff',
          padding: '10px 12px',
          gap: 12,
        }}
      >
        <WinIcon name="win-logo" size={32} />
        <div>
          <div style={{ fontSize: 15, fontWeight: 'bold' }}>Winboos 98</div>
          <div style={{ fontSize: 11, opacity: 0.92 }}>
            Desktop Retrô Colaborativo - v0.3.1 (Paint, Visualizador .png/.gif &amp; Importação)
          </div>
        </div>
      </div>

      <fieldset className="w98-fieldset">
        <legend>Informações da Sessão</legend>
        <div className="w98-col" style={{ gap: 4 }}>
          <div>
            <strong>Usuário:</strong> {currentUserName}
          </div>
          <div>
            <strong>Sala atual:</strong> #{userProfile.roomCode}
          </div>
          <div className="w98-row" style={{ gap: 6 }}>
            <strong>Conexão:</strong>
            <span className={`w98-status-led is-${connectionStatus}`} aria-hidden="true" />
            <span>{STATUS_LABELS[connectionStatus]}</span>
          </div>
          <div>
            <strong>Janelas abertas:</strong> {windows.length} (
            {windows.filter((w) => w.scope === 'shared').length} compartilhadas,{' '}
            {windows.filter((w) => w.scope === 'local').length} locais)
          </div>
        </div>
      </fieldset>

      <fieldset className="w98-fieldset" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <legend>Usuários na Sala ({participants.length} online)</legend>
        <div className="w98-col" style={{ gap: 6, flex: 1 }}>
          <div
            className="w98-list-box"
            style={{ minHeight: 84, flex: 1 }}
            role="list"
            aria-label="Usuários presentes na sala"
          >
            {participants.map((person) => (
              <div
                key={person.key}
                className={`w98-list-item ${person.isLocal ? 'is-selected' : ''}`}
                role="listitem"
              >
                <span
                  style={{
                    width: 18,
                    height: 18,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <CursorGraphic config={person.cursor} sizeOverride={15} />
                </span>
                <span>
                  {person.nickname}
                  {person.isLocal ? ' (Você)' : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      </fieldset>

      <div className="w98-row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('room-board')}
        >
          Mural da Sala
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('notepad')}
        >
          Bloco de Notas
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('postit')}
        >
          Novo Post-it
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('paint')}
        >
          Paint
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('display-properties')}
        >
          Propriedades de Vídeo
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('cursor-settings')}
        >
          Personalizar Cursor
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('logon', { centered: true })}
        >
          Sala / Logon
        </button>
        <button
          type="button"
          className="w98-btn"
          onClick={() => openApp('project-info')}
        >
          Sobre o Winboos
        </button>
      </div>

      <div className="w98-dialog-footer" style={{ marginTop: 'auto' }}>
        <button type="button" className="w98-btn is-default" onClick={onClose}>
          OK
        </button>
      </div>
    </div>
  );
};
