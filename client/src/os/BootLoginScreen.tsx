import React, { useState } from 'react';
import { generateRoomCode } from '@winboos/shared';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

export const BootLoginScreen: React.FC = () => {
  const { userProfile, invitedRoom, updateSession } = useOS();
  const [nickname, setNickname] = useState(userProfile.nickname || '');
  const [roomCode, setRoomCode] = useState(invitedRoom || userProfile.roomCode);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSession(nickname, roomCode, { openSharePopup: true });
  };

  return (
    <div className="winboos-boot-screen" aria-label="Tela de Login Winboos 98">
      <section
        className="w98-window is-active"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 420,
        }}
      >
        <div className="w98-titlebar">
          <div className="w98-titlebar-left">
            <WinIcon name="win-logo" size={14} />
            <span className="w98-titlebar-title">Bem-vindo ao Winboos 98 - Logon</span>
          </div>
        </div>

        <div className="w98-window-body" style={{ padding: 12 }}>
          <form className="w98-col" style={{ gap: 10 }} onSubmit={handleSubmit}>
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
                <WinIcon name="logon" size={38} />
              </div>

              <div className="w98-col" style={{ gap: 4, flex: 1 }}>
                <strong>Iniciar Sessão no Winboos 98</strong>
                <span>
                  {invitedRoom
                    ? `Você acessou o convite da sala #${invitedRoom}. Digite seu apelido para entrar.`
                    : 'Digite seu apelido e escolha o nome da sala para ligar a área de trabalho.'}
                </span>
              </div>
            </div>

            <fieldset className="w98-fieldset">
              <legend>Dados de Acesso</legend>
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
              </div>
            </fieldset>

            <div className="w98-dialog-footer" style={{ marginTop: 4 }}>
              <button type="submit" className="w98-btn is-default">
                OK - Entrar
              </button>
            </div>
          </form>
        </div>
      </section>

      <div className="winboos-boot-footer">
        Winboos 98 - Desktop Retrô Colaborativo
      </div>
    </div>
  );
};
