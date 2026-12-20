import React from 'react';
import type { AppId } from '../apps/registry';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

interface StartMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

export const StartMenu: React.FC<StartMenuProps> = ({ isOpen, onClose }) => {
  const {
    windows,
    openApp,
    closeAllWindows,
    arrangeDesktopIcons,
    resetSession,
    logoutToLoginScreen,
  } = useOS();

  if (!isOpen) return null;

  const launch = (appId: AppId, centered = false) => {
    openApp(appId, { centered });
    onClose();
  };

  return (
    <nav
      className="w98-start-menu"
      aria-label="Menu Iniciar"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="w98-start-banner" aria-hidden="true">
        <span className="w98-start-banner-text">
          Winboos <span className="w98-start-banner-num">98</span>
        </span>
      </div>

      <div className="w98-start-list" role="menu">
        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('chat')}
        >
          <WinIcon name="chat" size={20} />
          <span>Messenger</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('room-board')}
        >
          <WinIcon name="board" size={20} />
          <span>Mural da Sala</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('notepad')}
        >
          <WinIcon name="notepad" size={20} />
          <span>Bloco de Notas</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('postit')}
        >
          <WinIcon name="postit" size={20} />
          <span>Post-it (Novo)</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('paint')}
        >
          <WinIcon name="paint" size={20} />
          <span>Paint</span>
        </button>

        <div className="w98-start-sep" />

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('about')}
        >
          <WinIcon name="computer" size={20} />
          <span>Meu Winboos</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('project-info')}
        >
          <WinIcon name="info" size={20} />
          <span>Sobre o Winboos</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('display-properties')}
        >
          <WinIcon name="display" size={20} />
          <span>Propriedades de Vídeo</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('cursor-settings')}
        >
          <WinIcon name="mouse" size={20} />
          <span>Personalizar Cursor</span>
        </button>

        <div className="w98-start-sep" />

        {windows.length > 1 && (
          <button
            type="button"
            className="w98-start-item"
            role="menuitem"
            onClick={() => {
              closeAllWindows();
              onClose();
            }}
          >
            <WinIcon name="close" size={14} />
            <span>Fechar todas as janelas ({windows.length})</span>
          </button>
        )}

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => {
            arrangeDesktopIcons();
            onClose();
          }}
        >
          <WinIcon name="refresh" size={18} />
          <span>Organizar Ícones</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => launch('logon', true)}
        >
          <WinIcon name="logon" size={20} />
          <span>Sala / Logon...</span>
        </button>

        <div className="w98-start-sep" />

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => {
            resetSession();
            onClose();
          }}
        >
          <WinIcon name="info" size={18} />
          <span>Restaurar Área de Trabalho</span>
        </button>

        <button
          type="button"
          className="w98-start-item"
          role="menuitem"
          onClick={() => {
            logoutToLoginScreen();
            onClose();
          }}
        >
          <WinIcon name="logon" size={18} />
          <span>Fazer Logoff...</span>
        </button>
      </div>
    </nav>
  );
};
