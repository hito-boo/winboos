import React, { useEffect, useState } from 'react';
import type { WindowConfig } from '@winboos/shared';
import { useChatUnread } from '../apps/chat/useChatSync';
import { getAppDefinition, type AppId } from '../apps/registry';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

interface TaskbarProps {
  startMenuOpen: boolean;
  onToggleStartMenu: () => void;
  onCloseStartMenu: () => void;
}

interface TaskbarContextMenuState {
  x: number;
  y: number;
  targetWin: WindowConfig | null;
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
    focusWindow,
    minimizeWindow,
    closeWindow,
    closeAllWindows,
    closeWindowsByApp,
    minimizeAllWindows,
    restoreAllWindows,
    openApp,
  } = useOS();
  const [clock, setClock] = useState<string>(() => formatClock(new Date()));
  const [taskMenu, setTaskMenu] = useState<TaskbarContextMenuState | null>(null);
  const { unreadCount: chatUnreadCount } = useChatUnread();

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(formatClock(new Date()));
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!taskMenu) return;
    const closeMenu = (e: Event) => {
      if (e.target instanceof Element && e.target.closest('.w98-context-menu')) return;
      setTaskMenu(null);
    };
    const closeEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTaskMenu(null);
    };
    window.addEventListener('pointerdown', closeMenu);
    window.addEventListener('keydown', closeEsc);
    window.addEventListener('blur', closeMenu);
    return () => {
      window.removeEventListener('pointerdown', closeMenu);
      window.removeEventListener('keydown', closeEsc);
      window.removeEventListener('blur', closeMenu);
    };
  }, [taskMenu]);

  const openTaskContextMenu = (e: React.MouseEvent, targetWin: WindowConfig | null) => {
    if (windows.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    onCloseStartMenu();
    const menuW = 228;
    const menuH = targetWin ? 190 : 120;
    const taskbarH = window.innerWidth <= 640 ? 36 : 30;
    const x = Math.max(4, Math.min(e.clientX, window.innerWidth - menuW - 6));
    const y = Math.max(4, Math.min(e.clientY - menuH, window.innerHeight - taskbarH - menuH - 4));
    setTaskMenu({ x, y, targetWin });
  };

  const displayName = userProfile.nickname || 'Sem apelido';
  const onlineCount = remoteUsers.length + 1;
  const hasVisibleWindows = windows.some((w) => !w.minimized);
  const hasMinimizedWindows = windows.some((w) => w.minimized);

  const sameAppCount = taskMenu?.targetWin
    ? windows.filter((w) => w.appId === taskMenu.targetWin!.appId).length
    : 0;
  const targetAppTitle = taskMenu?.targetWin
    ? (getAppDefinition(taskMenu.targetWin.appId)?.title ?? taskMenu.targetWin.title)
    : '';

  const statusTooltip =
    connectionStatus === 'connected'
      ? `Conectado em tempo real à sala #${userProfile.roomCode} (${onlineCount} online)`
      : connectionStatus === 'reconnecting'
        ? `Reconectando à sala #${userProfile.roomCode}...`
        : connectionStatus === 'connecting'
          ? `Conectando à sala #${userProfile.roomCode}...`
          : 'Desconectado do servidor (modo offline)';

  return (
    <>
      <footer
        className="w98-taskbar"
        aria-label="Barra de Tarefas"
        onPointerDown={(e) => e.stopPropagation()}
        onContextMenu={(e) => openTaskContextMenu(e, null)}
      >
        <button
          type="button"
          className={`w98-btn w98-start-btn ${startMenuOpen ? 'is-pressed' : ''}`}
          onClick={() => {
            setTaskMenu(null);
            onToggleStartMenu();
          }}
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
            const showChatUnread = win.appId === 'chat' && chatUnreadCount > 0 && !isActive;
            return (
              <button
                key={win.id}
                type="button"
                role="listitem"
                className={`w98-btn w98-task-btn ${isActive ? 'is-active' : ''} ${
                  showChatUnread ? 'has-unread' : ''
                }`}
                title={`${win.title} (${win.scope === 'shared' ? 'Sala' : 'Local'}) - botão direito para mais opções`}
                onClick={() => {
                  setTaskMenu(null);
                  onCloseStartMenu();
                  toggleTaskbarWindow(win.id);
                }}
                onContextMenu={(e) => openTaskContextMenu(e, win)}
              >
                <WinIcon name={win.icon} size={14} />
                <span className="w98-task-btn-label">{win.title}</span>
                {showChatUnread && (
                  <span
                    className="w98-task-badge"
                    aria-label={`${chatUnreadCount} mensagens não lidas`}
                  >
                    {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="w98-tray">
          <button
            type="button"
            className="w98-tray-btn w98-tray-chat-btn"
            title={
              chatUnreadCount > 0
                ? `Winboos Messenger (${chatUnreadCount} não ${chatUnreadCount === 1 ? 'lida' : 'lidas'})`
                : 'Winboos Messenger (Chat & DM)'
            }
            aria-label={
              chatUnreadCount > 0
                ? `Winboos Messenger com ${chatUnreadCount} mensagens não lidas`
                : 'Winboos Messenger (Chat & DM)'
            }
            onClick={() => {
              setTaskMenu(null);
              onCloseStartMenu();
              openApp('chat');
            }}
          >
            <WinIcon name="chat" size={14} />
            {chatUnreadCount > 0 && (
              <span className="w98-tray-chat-badge">
                {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            className="w98-tray-btn"
            title="Personalizar Cursor"
            aria-label="Personalizar Cursor"
            onClick={() => {
              setTaskMenu(null);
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
              setTaskMenu(null);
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

      {taskMenu && (
        <div
          className="w98-context-menu"
          style={{ left: taskMenu.x, top: taskMenu.y }}
          role="menu"
          aria-label="Opções de janelas na Barra de Tarefas"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {taskMenu.targetWin && (
            <>
              <button
                type="button"
                className="w98-context-item"
                role="menuitem"
                onClick={() => {
                  const target = taskMenu.targetWin!;
                  if (target.minimized) {
                    focusWindow(target.id);
                  } else {
                    minimizeWindow(target.id);
                  }
                  setTaskMenu(null);
                }}
              >
                <span>{taskMenu.targetWin.minimized ? 'Restaurar' : 'Minimizar'}</span>
              </button>

              <button
                type="button"
                className="w98-context-item"
                role="menuitem"
                onClick={() => {
                  closeWindow(taskMenu.targetWin!.id);
                  setTaskMenu(null);
                }}
              >
                <span>Fechar esta janela</span>
              </button>

              {sameAppCount > 1 && (
                <button
                  type="button"
                  className="w98-context-item"
                  role="menuitem"
                  onClick={() => {
                    closeWindowsByApp(taskMenu.targetWin!.appId as AppId);
                    setTaskMenu(null);
                  }}
                >
                  <span>
                    Fechar todas: {targetAppTitle} ({sameAppCount})
                  </span>
                </button>
              )}

              <div className="w98-context-sep" />
            </>
          )}

          {hasVisibleWindows && (
            <button
              type="button"
              className="w98-context-item"
              role="menuitem"
              onClick={() => {
                minimizeAllWindows();
                setTaskMenu(null);
              }}
            >
              <span>Minimizar todas as janelas</span>
            </button>
          )}

          {hasMinimizedWindows && (
            <button
              type="button"
              className="w98-context-item"
              role="menuitem"
              onClick={() => {
                restoreAllWindows();
                setTaskMenu(null);
              }}
            >
              <span>Restaurar todas as janelas</span>
            </button>
          )}

          <div className="w98-context-sep" />

          <button
            type="button"
            className="w98-context-item"
            role="menuitem"
            style={{ fontWeight: 'bold' }}
            onClick={() => {
              closeAllWindows();
              setTaskMenu(null);
            }}
          >
            <span>Fechar todas as janelas ({windows.length})</span>
          </button>
        </div>
      )}
    </>
  );
};
