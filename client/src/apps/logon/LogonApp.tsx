import React, { useMemo, useState } from 'react';
import { generateRoomCode, sanitizeRoomCode } from '@winboos/shared';
import { WinIcon } from '../../assets/icons';
import { useOS } from '../../os/store';

import type { AppComponentProps } from '../registry';

export type { AppComponentProps };

export const LogonApp: React.FC<AppComponentProps> = ({ onClose }) => {
  const { userProfile, updateSession, logoutToLoginScreen } = useOS();
  const [nickname, setNickname] = useState(userProfile.nickname || '');
  const [roomCode, setRoomCode] = useState(userProfile.roomCode);
  const [copied, setCopied] = useState(false);

  const normalizedRoom = sanitizeRoomCode(roomCode) || userProfile.roomCode;

  const shareUrl = useMemo(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', normalizedRoom);
      return url.toString();
    } catch {
      return `?room=${normalizedRoom}`;
    }
  }, [normalizedRoom]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      const el = document.createElement('input');
      el.value = shareUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSession(nickname, roomCode);
    onClose();
  };

  return (
    <form className="w98-col" onSubmit={handleSubmit} style={{ height: '100%' }}>
      <div className="w98-row" style={{ alignItems: 'flex-start', gap: 12 }}>
        <div
          className="w98-raised-thin"
          style={{
            padding: 8,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <WinIcon name="logon" size={36} />
        </div>

        <div className="w98-col" style={{ gap: 4, flex: 1 }}>
          <strong>Sala e Identificação - Winboos 98</strong>
          <span>
            Altere seu apelido, troque de sala ou copie o link de convite. Esta janela é{' '}
            <strong>local</strong>: suas preferências ficam salvas neste navegador.
          </span>
        </div>
      </div>

      <fieldset className="w98-fieldset">
        <legend>Identificação e Sala</legend>
        <div className="w98-col" style={{ gap: 8 }}>
          <label className="w98-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ width: 92 }}>Apelido:</span>
            <input
              type="text"
              className="w98-input"
              style={{ flex: 1 }}
              maxLength={24}
              placeholder="Ex: Neo98"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              autoFocus
            />
          </label>

          <label className="w98-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ width: 92 }}>Nome da Sala:</span>
            <input
              type="text"
              className="w98-input"
              style={{ flex: 1 }}
              maxLength={32}
              placeholder="ex: retro-desk-98"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
            />
            <button
              type="button"
              className="w98-btn w98-btn-sm"
              onClick={() => setRoomCode(generateRoomCode())}
              title="Gerar código aleatório de sala"
            >
              Nova Sala
            </button>
          </label>

          <div className="w98-row" style={{ justifyContent: 'space-between' }}>
            <span style={{ width: 92 }}>Link da Sala:</span>
            <input
              type="text"
              className="w98-input"
              style={{ flex: 1, background: '#efefef' }}
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="w98-btn w98-btn-sm"
              onClick={handleCopyLink}
            >
              {copied ? 'Copiado!' : 'Copiar Link'}
            </button>
          </div>
        </div>
      </fieldset>

      <div
        className="w98-row"
        style={{ justifyContent: 'space-between', marginTop: 'auto', paddingTop: 4 }}
      >
        <button
          type="button"
          className="w98-btn"
          onClick={logoutToLoginScreen}
        >
          Tela de Login
        </button>

        <div className="w98-row" style={{ gap: 6 }}>
          <button type="submit" className="w98-btn is-default">
            Salvar
          </button>
          <button type="button" className="w98-btn" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </div>
    </form>
  );
};
