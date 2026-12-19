import type React from 'react';
import type { AppScope } from '@winboos/shared';
import { AboutApp } from './about/AboutApp';
import { CursorSettingsApp } from './cursor-settings/CursorSettingsApp';
import { DisplayPropertiesApp } from './display-properties/DisplayPropertiesApp';
import { ProjectInfoApp } from './info/ProjectInfoApp';
import { LogonApp, type AppComponentProps } from './logon/LogonApp';
import { RoomBoardApp } from './room-board/RoomBoardApp';

export type AppId =
  | 'logon'
  | 'display-properties'
  | 'cursor-settings'
  | 'about'
  | 'project-info'
  | 'room-board';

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
  component: React.FC<AppComponentProps>;
}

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
};

export function getAppDefinition(appId: AppId): AppDefinition | undefined {
  return APP_REGISTRY[appId];
}
