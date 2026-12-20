import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CursorConfig, RemotePresence } from '@winboos/shared';
import {
  CursorGraphic,
  ResizeCursorGraphic,
  getCursorHotspotOffset,
  type ResizeCursorMode,
} from './cursors';
import { useOS, useRemoteCursors } from './store';

export interface TrailPoint {
  id: number;
  x: number;
  y: number;
  createdAt: number;
  vx?: number;
  vy?: number;
  size?: number;
  color?: string;
}

const SPARKLE_COLORS = ['#ffffff', '#ffff66', '#66ffff', '#ff88dd', '#aaff88'];

function trimRibbonByDistance(points: TrailPoint[], maxDistance: number): TrailPoint[] {
  if (points.length <= 2) return points;
  let total = 0;
  let startIdx = points.length - 1;
  for (let i = points.length - 1; i > 0; i -= 1) {
    const seg = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    total += seg;
    if (total > maxDistance) {
      startIdx = i;
      break;
    }
    startIdx = i - 1;
  }
  return points.slice(startIdx);
}

export function useCursorTrailController(config: CursorConfig) {
  const [points, setPoints] = useState<TrailPoint[]>([]);
  const pointsRef = useRef<TrailPoint[]>([]);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const idRef = useRef(0);

  const clearTrail = useCallback(() => {
    pointsRef.current = [];
    lastPosRef.current = null;
    setPoints([]);
  }, []);

  const pushPoint = useCallback(
    (x: number, y: number) => {
      if (config.trail === 'none') return;

      const prev = lastPosRef.current;
      const dist = prev ? Math.hypot(x - prev.x, y - prev.y) : 999;
      const minDist =
        config.trail === 'classic-win98' ? 10 : config.trail === 'sparkles' ? 10 : 5;

      if (dist < minDist) return;
      lastPosRef.current = { x, y };

      const now = performance.now();
      const intensity = Math.max(1, Math.min(10, config.trailIntensity));
      let next = pointsRef.current.slice();

      if (config.trail === 'sparkles') {
        const count = intensity >= 7 ? 2 : 1;
        for (let i = 0; i < count; i += 1) {
          idRef.current += 1;
          next.push({
            id: idRef.current,
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            createdAt: now,
            vx: (Math.random() - 0.5) * 1.1,
            vy: (Math.random() - 0.5) * 1.1 + 0.4,
            size: 3 + Math.floor(Math.random() * 3),
            color:
              Math.random() < 0.45
                ? config.fillColor
                : SPARKLE_COLORS[Math.floor(Math.random() * SPARKLE_COLORS.length)],
          });
        }
        const maxSparkles = Math.max(6, intensity * 2 + 4);
        next = next.slice(-maxSparkles);
      } else if (config.trail === 'classic-win98') {
        idRef.current += 1;
        next.push({ id: idRef.current, x, y, createdAt: now });
        const maxGhosts = Math.max(2, Math.min(7, Math.ceil(intensity * 0.65)));
        next = next.slice(-maxGhosts);
      } else {
        // ribbon: tightly bounded count + max spatial length so it never scribbles the whole screen
        idRef.current += 1;
        next.push({ id: idRef.current, x, y, createdAt: now });
        const maxRibbonPts = Math.min(14, 5 + intensity);
        const maxRibbonPx = 70 + intensity * 14;
        next = trimRibbonByDistance(next.slice(-maxRibbonPts), maxRibbonPx);
      }

      pointsRef.current = next;
    },
    [config.trail, config.trailIntensity, config.fillColor],
  );

  useEffect(() => {
    if (config.trail === 'none') {
      clearTrail();
      return;
    }

    let rafId = 0;
    const intensity = Math.max(1, Math.min(10, config.trailIntensity));
    const lifetimeMs =
      config.trail === 'classic-win98'
        ? 85 + intensity * 16
        : config.trail === 'sparkles'
          ? 150 + intensity * 22
          : 95 + intensity * 14;

    const tick = () => {
      const now = performance.now();
      const current = pointsRef.current;
      if (current.length > 0) {
        const alive = current
          .filter((pt) => now - pt.createdAt < lifetimeMs)
          .map((pt) =>
            config.trail === 'sparkles'
              ? {
                  ...pt,
                  x: pt.x + (pt.vx ?? 0),
                  y: pt.y + (pt.vy ?? 0),
                }
              : pt,
          );
        pointsRef.current = alive;
        setPoints(alive);
      } else {
        setPoints((prev) => (prev.length === 0 ? prev : []));
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [config.trail, config.trailIntensity, clearTrail]);

  return { points, pushPoint, clearTrail };
}

interface TrailVisualsProps {
  config: CursorConfig;
  points: TrailPoint[];
  hotspot: { x: number; y: number };
}

export const TrailVisuals: React.FC<TrailVisualsProps> = ({ config, points, hotspot }) => {
  if (config.trail === 'none' || points.length === 0) return null;

  if (config.trail === 'ribbon' && points.length >= 2) {
    const maxW = Math.max(2, Math.min(6, Math.round(config.trailIntensity * 0.55) + 1));
    const segCount = points.length - 1;
    return (
      <svg
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          overflow: 'visible',
          pointerEvents: 'none',
        }}
      >
        {points.slice(0, -1).map((pt, i) => {
          const next = points[i + 1];
          const t = (i + 1) / segCount;
          const segW = Math.max(1, maxW * t);
          return (
            <g key={pt.id}>
              <line
                x1={pt.x}
                y1={pt.y}
                x2={next.x}
                y2={next.y}
                stroke={config.strokeColor}
                strokeWidth={segW + 1.8}
                strokeLinecap="square"
                opacity={t * 0.42}
              />
              <line
                x1={pt.x}
                y1={pt.y}
                x2={next.x}
                y2={next.y}
                stroke={config.fillColor}
                strokeWidth={segW}
                strokeLinecap="square"
                opacity={t * 0.85}
              />
            </g>
          );
        })}
      </svg>
    );
  }

  if (config.trail === 'sparkles') {
    return (
      <>
        {points.map((pt, idx) => {
          const progress = (idx + 1) / points.length;
          const sz = pt.size ?? 4;
          return (
            <div
              key={pt.id}
              style={{
                position: 'absolute',
                left: pt.x - sz / 2,
                top: pt.y - sz / 2,
                width: sz,
                height: sz,
                backgroundColor: pt.color ?? config.fillColor,
                border: `1px solid ${config.strokeColor}`,
                opacity: Math.max(0.15, progress * 0.85),
                pointerEvents: 'none',
              }}
            />
          );
        })}
      </>
    );
  }

  // classic-win98 ghost trail
  return (
    <>
      {points.map((pt, idx) => {
        const opacity = ((idx + 1) / (points.length + 1)) * 0.5;
        return (
          <div
            key={pt.id}
            style={{
              position: 'absolute',
              left: pt.x - hotspot.x,
              top: pt.y - hotspot.y,
              pointerEvents: 'none',
            }}
          >
            <CursorGraphic config={config} opacity={opacity} />
          </div>
        );
      })}
    </>
  );
};

interface RemoteCursorItemProps {
  remote: RemotePresence;
  viewport: { width: number; height: number };
}

const RemoteCursorItem: React.FC<RemoteCursorItemProps> = React.memo(({ remote, viewport }) => {
  const hotspot = getCursorHotspotOffset(remote.cursor);
  const { points, pushPoint, clearTrail } = useCursorTrailController(remote.cursor);

  const clampedX = Math.max(4, Math.min(Math.max(4, viewport.width - 18), remote.x));
  const clampedY = Math.max(4, Math.min(Math.max(4, viewport.height - 18), remote.y));

  useEffect(() => {
    if (remote.visible) {
      pushPoint(clampedX, clampedY);
    } else {
      clearTrail();
    }
  }, [clampedX, clampedY, remote.visible, pushPoint, clearTrail]);

  if (!remote.visible) return null;

  const flipLabelLeft = clampedX > viewport.width - 140;

  return (
    <>
      <TrailVisuals config={remote.cursor} points={points} hotspot={hotspot} />
      <div
        className="remote-cursor-anchor"
        style={{
          transform: `translate3d(${clampedX - hotspot.x}px, ${clampedY - hotspot.y}px, 0)`,
        }}
      >
        <CursorGraphic config={remote.cursor} />
        <span
          className="remote-cursor-label"
          style={
            flipLabelLeft
              ? { right: Math.max(16, Math.round(remote.cursor.size * 0.72)), left: 'auto' }
              : { left: Math.max(16, Math.round(remote.cursor.size * 0.72)) }
          }
        >
          {remote.nickname}
        </span>
      </div>
    </>
  );
});

export const CursorLayer: React.FC = () => {
  const { userProfile, hasLoggedIn, updateLocalPointer } = useOS();
  const remoteUsers = useRemoteCursors();
  const config = userProfile.cursor;
  const hotspot = getCursorHotspotOffset(config);
  const hotspotRef = useRef(hotspot);
  hotspotRef.current = hotspot;

  const cursorNodeRef = useRef<HTMLDivElement | null>(null);
  const posRef = useRef<{ x: number; y: number } | null>(null);
  const [visible, setVisible] = useState(false);
  const [inPreviewZone, setInPreviewZone] = useState(false);
  const [resizeMode, setResizeMode] = useState<ResizeCursorMode | null>(null);
  const resizeModeRef = useRef<ResizeCursorMode | null>(null);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const { points, pushPoint, clearTrail } = useCursorTrailController(config);
  const pushPointRef = useRef(pushPoint);
  pushPointRef.current = pushPoint;

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const applyTransform = useCallback((x: number, y: number, mode: ResizeCursorMode | null) => {
    const node = cursorNodeRef.current;
    if (!node) return;
    const ox = mode ? 12 : hotspotRef.current.x;
    const oy = mode ? 12 : hotspotRef.current.y;
    node.style.transform = `translate3d(${x - ox}px, ${y - oy}px, 0)`;
  }, []);

  // Re-sync transform if hotspot/mode/visibility changes
  useEffect(() => {
    if (posRef.current && visible && !inPreviewZone) {
      applyTransform(posRef.current.x, posRef.current.y, resizeMode);
    }
  }, [hotspot.x, hotspot.y, resizeMode, visible, inPreviewZone, applyTransform]);

  useEffect(() => {
    let touchHideTimer: number | null = null;

    const clearTouchHideTimer = () => {
      if (touchHideTimer !== null) {
        window.clearTimeout(touchHideTimer);
        touchHideTimer = null;
      }
    };

    const handlePointer = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        // Hide fake local cursor on touchscreens so it never gets stuck under a finger,
        // while still sharing tap/drag position transiently with remote peers
        clearTouchHideTimer();
        posRef.current = null;
        resizeModeRef.current = null;
        setVisible(false);
        setResizeMode(null);
        clearTrail();
        updateLocalPointer(e.clientX, e.clientY, true);
        return;
      }

      const target = e.target as HTMLElement | null;
      const insidePreview = Boolean(target?.closest('[data-cursor-preview-zone="true"]'));

      const activeDragMode = document.body.dataset.activeResizeCursor as
        | ResizeCursorMode
        | undefined;
      const hoveredEl = target?.closest('[data-resize-cursor]') as HTMLElement | null;
      const hoveredMode = hoveredEl?.dataset.resizeCursor as ResizeCursorMode | undefined;
      const nextMode: ResizeCursorMode | null = activeDragMode || hoveredMode || null;

      posRef.current = { x: e.clientX, y: e.clientY };

      if (resizeModeRef.current !== nextMode) {
        resizeModeRef.current = nextMode;
        setResizeMode(nextMode);
      }

      setInPreviewZone((prev) => (prev === insidePreview ? prev : insidePreview));
      setVisible((prev) => (prev ? prev : true));

      // Direct GPU-accelerated DOM move (zero React re-render lag!)
      applyTransform(e.clientX, e.clientY, nextMode);
      updateLocalPointer(e.clientX, e.clientY, true);

      if (!insidePreview && !nextMode) {
        pushPointRef.current(e.clientX, e.clientY);
      }
    };

    const handleTouchEnd = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      clearTouchHideTimer();
      touchHideTimer = window.setTimeout(() => {
        touchHideTimer = null;
        updateLocalPointer(0, 0, false);
      }, 900);
    };

    const handleLeave = () => {
      clearTouchHideTimer();
      posRef.current = null;
      resizeModeRef.current = null;
      setVisible(false);
      setInPreviewZone(false);
      setResizeMode(null);
      clearTrail();
      updateLocalPointer(0, 0, false);
    };

    window.addEventListener('pointerdown', handlePointer, { passive: true, capture: true });
    window.addEventListener('pointermove', handlePointer, { passive: true, capture: true });
    window.addEventListener('pointerup', handleTouchEnd, { passive: true, capture: true });
    window.addEventListener('pointercancel', handleTouchEnd, { passive: true, capture: true });
    document.addEventListener('mouseleave', handleLeave);
    return () => {
      clearTouchHideTimer();
      window.removeEventListener('pointerdown', handlePointer, { capture: true });
      window.removeEventListener('pointermove', handlePointer, { capture: true });
      window.removeEventListener('pointerup', handleTouchEnd, { capture: true });
      window.removeEventListener('pointercancel', handleTouchEnd, { capture: true });
      document.removeEventListener('mouseleave', handleLeave);
    };
  }, [applyTransform, clearTrail, updateLocalPointer]);

  useEffect(() => {
    document.body.classList.toggle('winboos-custom-cursor', visible);
    return () => {
      document.body.classList.remove('winboos-custom-cursor');
    };
  }, [visible]);

  const showGlobalCursor = visible && !inPreviewZone;

  const layerContent = (
    <div className="cursor-layer-root" aria-hidden="true">
      {hasLoggedIn &&
        remoteUsers.map((remote) => (
          <RemoteCursorItem key={remote.clientId} remote={remote} viewport={viewport} />
        ))}
      {showGlobalCursor && !resizeMode && (
        <TrailVisuals config={config} points={points} hotspot={hotspot} />
      )}
      <div
        ref={cursorNodeRef}
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          willChange: 'transform',
          display: showGlobalCursor ? 'block' : 'none',
          pointerEvents: 'none',
        }}
      >
        {resizeMode ? (
          <ResizeCursorGraphic mode={resizeMode} />
        ) : (
          <CursorGraphic config={config} />
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return layerContent;
  }

  return createPortal(layerContent, document.body);
};
