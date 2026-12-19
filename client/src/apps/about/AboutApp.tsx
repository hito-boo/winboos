import React from 'react';
import { WinIcon } from '../../assets/icons';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../logon/LogonApp';

export const AboutApp: React.FC<AppComponentProps> = ({ onClose }) => {
  const { userProfile, windows, openApp } = useOS();

  const currentUserName = userProfile.nickname || 'Visitante98';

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
            Desktop Retrô Colaborativo - Marco 1 (Fundação &amp; Personalização)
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
          <div>
            <strong>Janelas abertas:</strong> {windows.length} (
            {windows.filter((w) => w.scope === 'shared').length} compartilhadas,{' '}
            {windows.filter((w) => w.scope === 'local').length} locais)
          </div>
          <div>
            <strong>Escopo desta janela:</strong> Local
          </div>
        </div>
      </fieldset>

      <fieldset className="w98-fieldset">
        <legend>Usuários na Sala (1 online)</legend>
        <div className="w98-col" style={{ gap: 6 }}>
          <div
            className="w98-list-box"
            style={{ height: 76 }}
            role="list"
            aria-label="Usuários presentes na sala"
          >
            <div className="w98-list-item is-selected" role="listitem">
              <WinIcon name="users" size={14} />
              <span>{currentUserName} (Você)</span>
            </div>
          </div>
          <span style={{ color: '#404040', fontSize: 10 }}>
            Lista em tempo real com todos os participantes online será conectada no Marco 2.
          </span>
        </div>
      </fieldset>

      <div className="w98-row" style={{ flexWrap: 'wrap' }}>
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
