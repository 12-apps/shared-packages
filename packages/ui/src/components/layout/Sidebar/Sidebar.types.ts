import type { HTMLAttributes, ReactNode } from 'react';

import type { SidebarBaseProps, SidebarPartBaseProps } from './Sidebar.base';

export type { SidebarVariant } from './Sidebar.base';

export interface SidebarProps extends SidebarBaseProps, HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  onToggle?: () => void;
  className?: string;
}

export interface SidebarHeaderProps extends SidebarPartBaseProps, HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export interface SidebarContentProps extends SidebarPartBaseProps, HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export interface SidebarFooterProps extends SidebarPartBaseProps, HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}
