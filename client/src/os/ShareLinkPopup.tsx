import React, { useMemo, useState } from 'react';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

export const ShareLinkPopup: React.FC = () => {
  const { userProfile, showSharePopup, dismissSharePopup } = useOS();
  const [copied, setCopied] = useState(false);

  const shareUrl = useMemo(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('room', userProfile.roomCode);
      return url.toString();
    } catch {
      return `?room=${userProfile.roomCode}`;
    }
  }, [userProfile.roomCode]);

  if (!showSharePopup) return null;

  const handleCopy = async () => {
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

  return (
    <div
      className="winboos-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Compartilhar link da sala"
    >
      <section
        className="w98-window is-active"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 430,
        }}
      >
        <div className="w98-titlebar">
          <div className="w98-titlebar-left">
            <WinIcon name="logon" size={14} />
            <span className="w98-titlebar-title">Compartilhar Link da Sala</span>
          </div>
          <div className="w98-titlebar-controls">
            <button
              type="button"
              className="w98-win-btn"
              title="Fechar"
              aria-label="Fechar"
              onClick={dismissSharePopup}
            >
              <WinIcon name="close" size={10} />
            </button>
          </div>
        </div>

        <div className="w98-window-body" style={{ padding: 12 }}>
          <div className="w98-col" style={{ gap: 10 }}>
            <div className="w98-row" style={{ alignItems: 'flex-start', gap: 10 }}>
              <WinIcon name="info" size={28} />
              <div className="w98-col" style={{ gap: 3, flex: 1 }}>
                <strong>
                  Bem-vindo, {userProfile.nickname || 'Visitante98'}!
                </strong>
                <span>
                  Você entrou na sala <strong>#{userProfile.roomCode}</strong>. Copie o link abaixo
                  para convidar outras pessoas:
                </span>
              </div>
            </div>

            <div className="w98-row">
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
                onClick={handleCopy}
              >
                {copied ? 'Copiado!' : 'Copiar Link'}
              </button>
            </div>

            <div className="w98-dialog-footer" style={{ marginTop: 2 }}>
              <button
                type="button"
                className="w98-btn is-default"
                onClick={dismissSharePopup}
              >
                Começar
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
