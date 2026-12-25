'use client';

import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../theme';
import { IconButton } from './Button';

export interface ThemeToggleProps {
  size?: 'md' | 'lg';
  className?: string;
}

export function ThemeToggle({ size = 'md', className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const label = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  return (
    <IconButton label={label} size={size} onClick={toggleTheme} className={className}>
      {theme === 'light' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />}
    </IconButton>
  );
}
