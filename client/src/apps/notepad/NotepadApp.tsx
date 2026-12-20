import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  MAX_DESKTOP_FILES,
  MAX_FILE_NAME_LENGTH,
  MAX_POSTITS,
  MAX_POSTIT_CHARS,
  sanitizeFileName,
} from '@winboos/shared';
import { WinIcon } from '../../assets/icons';
import { importTextFileFromPC } from '../../os/fileImport';
import { useOS } from '../../os/store';
import type { AppComponentProps } from '../registry';
import { useNotepadSync } from './useNotepadSync';
import { createPostIt } from './usePostItsSync';
import './notepad.css';

type MenuKey = 'file' | 'edit' | 'view';
type FontSizeOption = 11 | 13 | 15;

export const NotepadApp: React.FC<AppComponentProps> = ({ windowId, fileId }) => {
  const {
    ydoc,
    desktopFiles,
    remoteUsers,
    userProfile,
    connectionStatus,
    openApp,
    saveDesktopFile,
    updateDesktopFileRecordContent,
    updateWindowMeta,
  } = useOS();

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const menubarRef = useRef<HTMLDivElement | null>(null);
  const importTxtInputRef = useRef<HTMLInputElement | null>(null);

  const [openMenu, setOpenMenu] = useState<MenuKey | null>(null);
  const [wordWrap, setWordWrap] = useState<boolean>(true);
  const [fontSize, setFontSize] = useState<FontSizeOption>(13);

  const [saveModalOpen, setSaveModalOpen] = useState<boolean>(false);
  const [saveNameInput, setSaveNameInput] = useState<string>('anotacoes.txt');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [overwriteTarget, setOverwriteTarget] = useState<{ id: string; name: string } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const { content, maxChars, activeFile, setTextValue, clearText, flushMirror } = useNotepadSync({
    ydoc,
    windowId,
    fileId,
    desktopFiles,
    textareaRef,
    onMirrorFileContent: updateDesktopFileRecordContent,
  });

  // Auto-dismiss transient inline notice
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2800);
    return () => window.clearTimeout(timer);
  }, [notice]);

  // Close menu dropdowns when clicking outside or pressing Escape
  useEffect(() => {
    if (!openMenu) return;
    const handlePointerDown = (e: Event) => {
      if (e.target instanceof Node && menubarRef.current?.contains(e.target)) return;
      setOpenMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenu]);

  const lineCount = useMemo(() => {
    if (content.length === 0) return 1;
    return content.split('\n').length;
  }, [content]);

  const onlineCount = remoteUsers.length + 1;
  const documentLabel = activeFile ? activeFile.name : 'Sem título';

  const openSaveDialog = () => {
    setOpenMenu(null);
    setSaveError(null);
    setOverwriteTarget(null);
    setSaveNameInput(activeFile ? activeFile.name : 'anotacoes.txt');
    setSaveModalOpen(true);
  };

  const executeSave = (safeName: string, targetId?: string) => {
    flushMirror();
    const saved = saveDesktopFile({
      id: targetId,
      name: safeName,
      kind: 'text',
      content,
    });

    if (!saved) {
      setSaveError(`Limite atingido: máximo de ${MAX_DESKTOP_FILES} arquivos por sala.`);
      setOverwriteTarget(null);
      return;
    }

    updateWindowMeta(windowId, {
      fileId: saved.id,
      title: `${saved.name} - Bloco de Notas`,
    });
    setSaveModalOpen(false);
    setSaveError(null);
    setOverwriteTarget(null);
    setNotice(`Salvo na Área de Trabalho como ${saved.name}`);
    textareaRef.current?.focus();
  };

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveNameInput.trim();
    if (!trimmed) {
      setSaveError('Digite um nome para o arquivo .txt.');
      setOverwriteTarget(null);
      return;
    }

    const safeName = sanitizeFileName(trimmed, 'text');
    const existingWithSameName = desktopFiles.find(
      (f) => f.kind === 'text' && f.name.toLowerCase() === safeName.toLowerCase(),
    );

    // If saving over an existing file that is NOT the file currently open in this window,
    // require explicit overwrite confirmation first.
    if (
      existingWithSameName &&
      (!activeFile || existingWithSameName.id !== activeFile.id) &&
      (!overwriteTarget || overwriteTarget.id !== existingWithSameName.id)
    ) {
      setSaveError(null);
      setOverwriteTarget({ id: existingWithSameName.id, name: existingWithSameName.name });
      return;
    }

    executeSave(safeName, existingWithSameName?.id);
  };

  const handleNewWindow = () => {
    setOpenMenu(null);
    openApp('notepad');
  };

  const handleNewDocument = () => {
    setOpenMenu(null);
    flushMirror();
    if (fileId) {
      updateWindowMeta(windowId, {
        fileId: null,
        title: 'Sem título - Bloco de Notas',
      });
      setNotice('Novo documento sem título nesta janela.');
    } else {
      clearText();
    }
    textareaRef.current?.focus();
  };

  const handleDownloadTxt = () => {
    setOpenMenu(null);
    const filename = activeFile
      ? sanitizeFileName(activeFile.name, 'text')
      : sanitizeFileName(`nota-${userProfile.roomCode}`, 'text');
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice(`Download iniciado: ${filename}`);
  };

  const handleImportTxtChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const result = await importTextFileFromPC(file);
    if (!result.ok) {
      setNotice(result.error);
      return;
    }

    setTextValue(result.content);
    setNotice(
      result.truncated
        ? `Importado ${result.name} (truncado ao limite de ${maxChars} caracteres).`
        : `Texto importado de ${result.name}!`,
    );
    textareaRef.current?.focus();
  };

  const handleClear = () => {
    setOpenMenu(null);
    clearText();
    textareaRef.current?.focus();
  };

  const handlePinPostIt = () => {
    setOpenMenu(null);
    const el = textareaRef.current;
    let snippet = '';
    if (el && el.selectionEnd > el.selectionStart) {
      snippet = content.slice(el.selectionStart, el.selectionEnd).trim();
    }
    if (!snippet) {
      snippet = content.trim();
    }
    snippet = snippet.slice(0, MAX_POSTIT_CHARS);

    const created = createPostIt(ydoc, {
      text: snippet,
      author: userProfile.nickname,
    });

    if (!created) {
      setNotice(`Limite de ${MAX_POSTITS} Post-its na sala atingido.`);
      return;
    }

    setNotice('Post-it fixado na Área de Trabalho!');
  };

  const handleSelectAll = () => {
    setOpenMenu(null);
    const el = textareaRef.current;
    if (!el) return;
    el.focus();
    el.select();
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      openSaveDialog();
    }
  };

  const statusConnLabel =
    connectionStatus === 'connected'
      ? 'Ao vivo'
      : connectionStatus === 'reconnecting'
        ? 'Reconectando...'
        : connectionStatus === 'connecting'
          ? 'Conectando...'
          : 'Offline';

  return (
    <div className="w98-notepad">
      <input
        ref={importTxtInputRef}
        type="file"
        accept=".txt,text/plain"
        style={{ display: 'none' }}
        onChange={handleImportTxtChange}
      />
      <div className="w98-notepad-menubar" ref={menubarRef} role="menubar" aria-label="Menu do Bloco de Notas">
        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'file' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'file'}
            onClick={() => setOpenMenu((prev) => (prev === 'file' ? null : 'file'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'file') setOpenMenu('file');
            }}
          >
            Arquivo
          </button>

          {openMenu === 'file' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleNewWindow}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Nova janela</span>
                </span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleNewDocument}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Novo documento</span>
                </span>
              </button>

              <div className="w98-menubar-sep" />

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={openSaveDialog}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Salvar na Área de Trabalho...</span>
                </span>
                <span className="w98-menubar-shortcut">Ctrl+S</span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  importTxtInputRef.current?.click();
                }}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Importar .txt do PC...</span>
                </span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handleDownloadTxt}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Baixar .txt no PC</span>
                </span>
              </button>

              <div className="w98-menubar-sep" />

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                disabled={content.length === 0}
                onClick={handleClear}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Limpar texto</span>
                </span>
              </button>
            </div>
          )}
        </div>

        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'edit' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'edit'}
            onClick={() => setOpenMenu((prev) => (prev === 'edit' ? null : 'edit'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'edit') setOpenMenu('edit');
            }}
          >
            Editar
          </button>

          {openMenu === 'edit' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                onClick={handlePinPostIt}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Fixar seleção/texto como Post-it</span>
                </span>
              </button>

              <button
                type="button"
                className="w98-menubar-item"
                role="menuitem"
                disabled={content.length === 0}
                onClick={handleSelectAll}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check" />
                  <span>Selecionar tudo</span>
                </span>
                <span className="w98-menubar-shortcut">Ctrl+A</span>
              </button>
            </div>
          )}
        </div>

        <div className="w98-menubar-group">
          <button
            type="button"
            className={`w98-menubar-trigger ${openMenu === 'view' ? 'is-open' : ''}`}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={openMenu === 'view'}
            onClick={() => setOpenMenu((prev) => (prev === 'view' ? null : 'view'))}
            onMouseEnter={() => {
              if (openMenu && openMenu !== 'view') setOpenMenu('view');
            }}
          >
            Exibir
          </button>

          {openMenu === 'view' && (
            <div className="w98-menubar-dropdown" role="menu">
              <button
                type="button"
                className="w98-menubar-item"
                role="menuitemcheckbox"
                aria-checked={wordWrap}
                onClick={() => {
                  setWordWrap((prev) => !prev);
                  setOpenMenu(null);
                }}
              >
                <span className="w98-menubar-item-main">
                  <span className="w98-menubar-check">{wordWrap ? '✓' : ''}</span>
                  <span>Quebra de linha automática</span>
                </span>
              </button>

              <div className="w98-menubar-sep" />

              {([
                { size: 11 as const, label: 'Fonte pequena (11px)' },
                { size: 13 as const, label: 'Fonte média (13px)' },
                { size: 15 as const, label: 'Fonte grande (15px)' },
              ] as const).map((opt) => (
                <button
                  key={opt.size}
                  type="button"
                  className="w98-menubar-item"
                  role="menuitemradio"
                  aria-checked={fontSize === opt.size}
                  onClick={() => {
                    setFontSize(opt.size);
                    setOpenMenu(null);
                  }}
                >
                  <span className="w98-menubar-item-main">
                    <span className="w98-menubar-check">{fontSize === opt.size ? '•' : ''}</span>
                    <span>{opt.label}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="w98-notepad-editor-wrap">
        <textarea
          ref={textareaRef}
          className={`w98-notepad-textarea ${wordWrap ? '' : 'is-nowrap'}`}
          style={{ fontSize }}
          value={content}
          onChange={(e) => setTextValue(e.target.value)}
          onBlur={flushMirror}
          onKeyDown={handleTextareaKeyDown}
          maxLength={maxChars}
          spellCheck={false}
          wrap={wordWrap ? 'soft' : 'off'}
          aria-label={`Editor do Bloco de Notas: ${documentLabel}`}
          placeholder={
            activeFile
              ? `Editando ${activeFile.name} ao vivo com toda a sala...`
              : 'Digite suas anotações aqui - salve na Área de Trabalho pelo menu Arquivo > Salvar na Área de Trabalho...'
          }
        />
      </div>

      {notice && (
        <div className="w98-notepad-banner" role="status">
          <span>{notice}</span>
          <button
            type="button"
            className="w98-btn w98-btn-sm"
            style={{ minHeight: 16, padding: '0 5px' }}
            onClick={() => setNotice(null)}
            aria-label="Fechar aviso"
          >
            ×
          </button>
        </div>
      )}

      <div className="w98-notepad-statusbar" aria-live="polite">
        <span className="w98-status-cell w98-notepad-status-file" title={documentLabel}>
          {documentLabel}
        </span>
        <span className="w98-status-cell">
          {lineCount} {lineCount === 1 ? 'linha' : 'linhas'}
        </span>
        <span className="w98-status-cell">
          {content.length}/{maxChars} chars
        </span>
        <span className="w98-status-cell" title={`Status: ${statusConnLabel}`}>
          {onlineCount} online
        </span>
      </div>

      {saveModalOpen && (
        <div
          className="w98-notepad-dialog-overlay"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <form
            className="w98-notepad-dialog"
            onSubmit={handleConfirmSave}
            role="dialog"
            aria-modal="true"
            aria-label="Salvar na Área de Trabalho"
          >
            <div className="w98-titlebar">
              <div className="w98-titlebar-left">
                <WinIcon name="file-txt" size={14} />
                <span className="w98-titlebar-title">Salvar na Área de Trabalho</span>
              </div>
              <div className="w98-titlebar-controls">
                <button
                  type="button"
                  className="w98-win-btn"
                  aria-label="Fechar"
                  onClick={() => setSaveModalOpen(false)}
                >
                  <WinIcon name="close" size={10} />
                </button>
              </div>
            </div>

            <div className="w98-notepad-dialog-body">
              <div style={{ lineHeight: 1.35 }}>
                O arquivo será salvo como ícone <strong>.txt</strong> no Desktop compartilhado da
                sala <strong>#{userProfile.roomCode}</strong>.
              </div>

              <label className="w98-col" style={{ gap: 4 }}>
                <span>Nome do arquivo:</span>
                <input
                  type="text"
                  className="w98-input"
                  value={saveNameInput}
                  maxLength={MAX_FILE_NAME_LENGTH}
                  placeholder="ex: regras.txt"
                  onChange={(e) => {
                    setSaveNameInput(e.target.value);
                    setSaveError(null);
                    setOverwriteTarget(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.stopPropagation();
                      setSaveModalOpen(false);
                      setOverwriteTarget(null);
                    }
                  }}
                  autoFocus
                />
              </label>

              {overwriteTarget && (
                <div className="w98-notepad-dialog-warning" role="alert">
                  <strong>Atenção:</strong> o arquivo <strong>{overwriteTarget.name}</strong> já
                  existe na Área de Trabalho. Deseja substituir o conteúdo dele?
                </div>
              )}

              {saveError && <div className="w98-notepad-dialog-error">{saveError}</div>}

              <div className="w98-dialog-footer" style={{ marginTop: 2 }}>
                {overwriteTarget ? (
                  <>
                    <button type="submit" className="w98-btn is-default">
                      Substituir
                    </button>
                    <button
                      type="button"
                      className="w98-btn"
                      onClick={() => setOverwriteTarget(null)}
                    >
                      Voltar
                    </button>
                  </>
                ) : (
                  <button type="submit" className="w98-btn is-default">
                    Salvar
                  </button>
                )}
                <button
                  type="button"
                  className="w98-btn"
                  onClick={() => {
                    setSaveModalOpen(false);
                    setOverwriteTarget(null);
                  }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
