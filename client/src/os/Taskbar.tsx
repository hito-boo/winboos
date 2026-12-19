import React, { useEffect, useState } from 'react';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

interface TaskbarProps {
  startMenuOpen: boolean;
  onToggleStartMenu: () => void;
  onCloseStartMenu: () => void;
}

function formatClock(date: Date): string {
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const Taskbar: React.FC<TaskbarProps> = ({
  startMenuOpen,
  onToggleStartMenu,
  onCloseStartMenu,
}) => {
  const {
    windows,
    activeWindowId,
    userProfile,
    connectionStatus,
    remoteUsers,
    toggleTaskbarWindow,
    openApp,
  } = useOS();
  const [clock, setClock] = useState<string>(() => formatClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const displayName = userProfile.nickname || 'Sem apelido';
  const onlineCount = remoteUsers.length + 1;
  const statusTooltip =
    connectionStatus === 'connected'
      ? `Conectado em tempo real à sala #${userProfile.roomCode} (${onlineCount} online)`
      : connectionStatus === 'reconnecting'
        ? `Reconectando à sala #${userProfile.roomCode}...`
        : connectionStatus === 'connecting'
          ? `Conectando à sala #${userProfile.roomCode}...`
          : 'Desconectado do servidor (modo offline)';

  return (
    <footer
      className="w98-taskbar"
      aria-label="Barra de Tarefas"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className={`w98-btn w98-start-btn ${startMenuOpen ? 'is-pressed' : ''}`}
        onClick={onToggleStartMenu}
        aria-expanded={startMenuOpen}
        aria-haspopup="menu"
      >
        <WinIcon name="win-logo" size={15} />
        <span>Iniciar</span>
      </button>

      <div className="w98-taskbar-divider" aria-hidden="true" />

      <div className="w98-taskbar-windows" role="list">
        {windows.map((win) => {
          const isActive = !win.minimized && win.id === activeWindowId;
          return (
            <button
              key={win.id}
              type="button"
              role="listitem"
              className={`w98-btn w98-task-btn ${isActive ? 'is-active' : ''}`}
              title={`${win.title} (${win.scope === 'shared' ? 'Sala' : 'Local'})`}
              onClick={() => {
                onCloseStartMenu();
                toggleTaskbarWindow(win.id);
              }}
            >
              <WinIcon name={win.icon} size={14} />
              <span className="w98-task-btn-label">{win.title}</span>
            </button>
          );
        })}
      </div>

      <div className="w98-tray">
        <button
          type="button"
          className="w98-tray-btn"
          title="Personalizar Cursor"
          aria-label="Personalizar Cursor"
          onClick={() => {
            onCloseStartMenu();
            openApp('cursor-settings');
          }}
        >
          <WinIcon name="mouse" size={14} />
        </button>

        <span
          className={`w98-status-led is-${connectionStatus}`}
          title={statusTooltip}
          aria-label={statusTooltip}
        />

        <button
          type="button"
          className="w98-tray-btn"
          title={`Usuário: ${displayName} | Sala: #${userProfile.roomCode} (${onlineCount} online) - clique para alterar`}
          onClick={() => {
            onCloseStartMenu();
            openApp('logon', { centered: true });
          }}
        >
          <WinIcon name="users" size={14} />
          <span className="w98-tray-room-wrap">
            <span className="w98-tray-room-name">
              {displayName} · #{userProfile.roomCode}
            </span>
            <span className="w98-tray-count">({onlineCount})</span>
          </span>
        </button>

        <span className="w98-tray-clock" aria-label="Relógio">
          {clock}
        </span>
      </div>
    </footer>
  );
};
