import React, { useState } from 'react';
import { BootLoginScreen } from './os/BootLoginScreen';
import { CursorLayer } from './os/CursorLayer';
import { Desktop } from './os/Desktop';
import { RoomNotifications } from './os/RoomNotifications';
import { ShareLinkPopup } from './os/ShareLinkPopup';
import { StartMenu } from './os/StartMenu';
import { OSProvider, useOS } from './os/store';
import { Taskbar } from './os/Taskbar';

const WinboosShell: React.FC = () => {
  const { hasLoggedIn } = useOS();
  const [startMenuOpen, setStartMenuOpen] = useState(false);

  return (
    <div className="winboos-os">
      {!hasLoggedIn ? (
        <BootLoginScreen />
      ) : (
        <>
          <Desktop onDesktopInteract={() => setStartMenuOpen(false)} />
          <StartMenu isOpen={startMenuOpen} onClose={() => setStartMenuOpen(false)} />
          <Taskbar
            startMenuOpen={startMenuOpen}
            onToggleStartMenu={() => setStartMenuOpen((open) => !open)}
            onCloseStartMenu={() => setStartMenuOpen(false)}
          />
          <ShareLinkPopup />
          <RoomNotifications />
        </>
      )}
      <CursorLayer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <OSProvider>
      <WinboosShell />
    </OSProvider>
  );
};

export default App;
