import React, { useEffect, useRef, useState } from 'react';
import { WinIcon } from '../assets/icons';
import { useOS } from './store';

export const WINBOOS_TOAST_EVENT = 'winboos:toast';

export function emitWinboosToast(message: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(WINBOOS_TOAST_EVENT, { detail: { message } }));
}

interface RoomToast {
  id: number;
  kind: 'join' | 'leave' | 'info';
  message: string;
}

const TOAST_DURATION_MS = 3200;
const INITIAL_SYNC_GRACE_MS = 600;

export const RoomNotifications: React.FC = () => {
  const { hasLoggedIn, userProfile, remoteUsers, isRoomSynced } = useOS();
  const [toasts, setToasts] = useState<RoomToast[]>([]);

  const knownUsersRef = useRef<Map<number, string>>(new Map());
  const armedRef = useRef<boolean>(false);
  const nextToastIdRef = useRef<number>(1);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  // Reset baseline whenever room or login state changes
  useEffect(() => {
    knownUsersRef.current = new Map();
    armedRef.current = false;
    setToasts([]);
    clearTimers();
  }, [hasLoggedIn, userProfile.roomCode]);

  // Arm notifications shortly after initial room sync settles
  useEffect(() => {
    if (!hasLoggedIn || !isRoomSynced) {
      armedRef.current = false;
      return;
    }

    const armTimer = window.setTimeout(() => {
      armedRef.current = true;
    }, INITIAL_SYNC_GRACE_MS);

    return () => {
      window.clearTimeout(armTimer);
    };
  }, [hasLoggedIn, isRoomSynced, userProfile.roomCode]);

  // Diff remote users and emit retro join/leave toasts
  useEffect(() => {
    if (!hasLoggedIn) return;

    const prevMap = knownUsersRef.current;
    const nextMap = new Map<number, string>();
    for (const user of remoteUsers) {
      nextMap.set(user.clientId, user.nickname || 'Visitante98');
    }

    if (armedRef.current) {
      const additions: RoomToast[] = [];

      nextMap.forEach((nickname, clientId) => {
        if (!prevMap.has(clientId)) {
          additions.push({
            id: nextToastIdRef.current++,
            kind: 'join',
            message: `${nickname} entrou na sala`,
          });
        }
      });

      prevMap.forEach((nickname, clientId) => {
        if (!nextMap.has(clientId)) {
          additions.push({
            id: nextToastIdRef.current++,
            kind: 'leave',
            message: `${nickname} saiu da sala`,
          });
        }
      });

      if (additions.length > 0) {
        setToasts((prev) => [...prev, ...additions].slice(-4));
        for (const toast of additions) {
          const timerId = window.setTimeout(() => {
            setToasts((prev) => prev.filter((item) => item.id !== toast.id));
          }, TOAST_DURATION_MS);
          timersRef.current.push(timerId);
        }
      }
    }

    knownUsersRef.current = nextMap;
  }, [hasLoggedIn, remoteUsers]);

  useEffect(() => {
    if (!hasLoggedIn) return;
    const handleCustomToast = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (!message) return;
      const toast: RoomToast = {
        id: nextToastIdRef.current++,
        kind: 'info',
        message,
      };
      setToasts((prev) => [...prev, toast].slice(-4));
      const timerId = window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== toast.id));
      }, TOAST_DURATION_MS);
      timersRef.current.push(timerId);
    };
    window.addEventListener(WINBOOS_TOAST_EVENT, handleCustomToast);
    return () => window.removeEventListener(WINBOOS_TOAST_EVENT, handleCustomToast);
  }, [hasLoggedIn]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  if (!hasLoggedIn || toasts.length === 0) return null;

  return (
    <div className="w98-toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className="w98-toast" role="status">
          <span
            className={`w98-toast-dot is-${toast.kind}`}
            aria-hidden="true"
          />
          <WinIcon name={toast.kind === 'info' ? 'info' : 'users'} size={14} />
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
};
