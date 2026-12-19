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
  const { windows, activeWindowId, userProfile, toggleTaskbarWindow, openApp } = useOS();
  const [clock, setClock] = useState<string>(() => formatClock(new Date()));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const displayName = userProfile.nickname || 'Sem apelido';

  return (
    <footer
      className="w98-taskbar"
      aria-label="Barra de Tarefas"
      onMouseDown={(e) => e.stopPropagation()}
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

        <button
          type="button"
          className="w98-tray-btn"
          title={`Usuário: ${displayName} | Sala: ${userProfile.roomCode} (clique para alterar)`}
          onClick={() => {
            onCloseStartMenu();
            openApp('logon', { centered: true });
          }}
        >
          <WinIcon name="users" size={14} />
          <span className="w98-tray-room">
            {displayName} · #{userProfile.roomCode}
          </span>
        </button>

        <span className="w98-tray-clock" aria-label="Relógio">
          {clock}
        </span>
      </div>
    </footer>
  );
};
