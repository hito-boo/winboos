import type React from 'react';
import type { AppScope } from '@winboos/shared';
import { AboutApp } from './about/AboutApp';
import { ChatApp } from './chat/ChatApp';
import { CursorSettingsApp } from './cursor-settings/CursorSettingsApp';
import { DisplayPropertiesApp } from './display-properties/DisplayPropertiesApp';
import { ImageViewerApp } from './image-viewer/ImageViewerApp';
import { ProjectInfoApp } from './info/ProjectInfoApp';
import { LogonApp } from './logon/LogonApp';
import { NotepadApp } from './notepad/NotepadApp';
import { PaintApp } from './paint/PaintApp';
import { RoomBoardApp } from './room-board/RoomBoardApp';

export interface AppComponentProps {
  windowId: string;
  fileId?: string;
  onClose: () => void;
}

export type AppId =
  | 'logon'
  | 'display-properties'
  | 'cursor-settings'
  | 'about'
  | 'project-info'
  | 'room-board'
  | 'notepad'
  | 'postit'
  | 'paint'
  | 'image-viewer'
  | 'chat';

export interface AppDefinition {
  id: AppId;
  title: string;
  icon: string;
  scope: AppScope;
  defaultWidth: number;
  defaultHeight: number;
  minWidth: number;
  minHeight: number;
  resizable: boolean;
  singleton: boolean;
  actionOnly?: boolean;
  component: React.FC<AppComponentProps>;
}

const ActionOnlyPlaceholder: React.FC<AppComponentProps> = () => null;

export const APP_REGISTRY: Record<AppId, AppDefinition> = {
  logon: {
    id: 'logon',
    title: 'Logon - Winboos 98',
    icon: 'logon',
    scope: 'local',
    defaultWidth: 445,
    defaultHeight: 285,
    minWidth: 390,
    minHeight: 260,
    resizable: false,
    singleton: true,
    component: LogonApp,
  },
  'display-properties': {
    id: 'display-properties',
    title: 'Propriedades de Vídeo',
    icon: 'display',
    scope: 'local',
    defaultWidth: 470,
    defaultHeight: 515,
    minWidth: 425,
    minHeight: 490,
    resizable: true,
    singleton: true,
    component: DisplayPropertiesApp,
  },
  'cursor-settings': {
    id: 'cursor-settings',
    title: 'Propriedades de Cursor',
    icon: 'mouse',
    scope: 'local',
    defaultWidth: 520,
    defaultHeight: 556,
    minWidth: 465,
    minHeight: 525,
    resizable: true,
    singleton: true,
    component: CursorSettingsApp,
  },
  about: {
    id: 'about',
    title: 'Meu Winboos',
    icon: 'computer',
    scope: 'local',
    defaultWidth: 455,
    defaultHeight: 492,
    minWidth: 405,
    minHeight: 465,
    resizable: true,
    singleton: true,
    component: AboutApp,
  },
  'project-info': {
    id: 'project-info',
    title: 'Sobre o Winboos',
    icon: 'info',
    scope: 'local',
    defaultWidth: 570,
    defaultHeight: 600,
    minWidth: 460,
    minHeight: 500,
    resizable: true,
    singleton: true,
    component: ProjectInfoApp,
  },
  'room-board': {
    id: 'room-board',
    title: 'Mural da Sala',
    icon: 'board',
    scope: 'shared',
    defaultWidth: 450,
    defaultHeight: 345,
    minWidth: 320,
    minHeight: 240,
    resizable: true,
    singleton: true,
    component: RoomBoardApp,
  },
  notepad: {
    id: 'notepad',
    title: 'Bloco de Notas',
    icon: 'notepad',
    scope: 'shared',
    defaultWidth: 500,
    defaultHeight: 380,
    minWidth: 320,
    minHeight: 240,
    resizable: true,
    singleton: false,
    component: NotepadApp,
  },
  postit: {
    id: 'postit',
    title: 'Post-it',
    icon: 'postit',
    scope: 'shared',
    defaultWidth: 188,
    defaultHeight: 158,
    minWidth: 168,
    minHeight: 138,
    resizable: false,
    singleton: false,
    actionOnly: true,
    component: ActionOnlyPlaceholder,
  },
  paint: {
    id: 'paint',
    title: 'Paint',
    icon: 'paint',
    scope: 'shared',
    defaultWidth: 680,
    defaultHeight: 510,
    minWidth: 360,
    minHeight: 320,
    resizable: true,
    singleton: true,
    component: PaintApp,
  },
  'image-viewer': {
    id: 'image-viewer',
    title: 'Visualizador de Imagens',
    icon: 'image-viewer',
    scope: 'shared',
    defaultWidth: 540,
    defaultHeight: 430,
    minWidth: 300,
    minHeight: 250,
    resizable: true,
    singleton: false,
    component: ImageViewerApp,
  },
  chat: {
    id: 'chat',
    title: 'Winboos Messenger',
    icon: 'chat',
    scope: 'shared',
    defaultWidth: 600,
    defaultHeight: 450,
    minWidth: 360,
    minHeight: 310,
    resizable: true,
    singleton: true,
    component: ChatApp,
  },
};

export function normalizeAppId(rawAppId: string): AppId | undefined {
  if (rawAppId in APP_REGISTRY) {
    return rawAppId as AppId;
  }
  return undefined;
}

export function getAppDefinition(appId: AppId | string): AppDefinition | undefined {
  const normalized = normalizeAppId(appId);
  return normalized ? APP_REGISTRY[normalized] : undefined;
}
