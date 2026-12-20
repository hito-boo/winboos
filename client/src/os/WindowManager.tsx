import React from 'react';
import { getAppDefinition, type AppId } from '../apps/registry';
import { useOS } from './store';
import { WindowFrame } from './WindowFrame';

export const WindowManager: React.FC = () => {
  const { windows, activeWindowId, closeWindow } = useOS();

  return (
    <>
      {windows.map((win) => {
        if (win.minimized) return null;
        const appDef = getAppDefinition(win.appId as AppId);
        if (!appDef) return null;
        const AppComponent = appDef.component;

        return (
          <WindowFrame key={win.id} win={win} isActive={win.id === activeWindowId}>
            <AppComponent
              windowId={win.id}
              fileId={win.fileId}
              onClose={() => closeWindow(win.id)}
            />
          </WindowFrame>
        );
      })}
    </>
  );
};
