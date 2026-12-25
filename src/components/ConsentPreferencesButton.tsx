'use client';

import React from 'react';
import { OPEN_CONSENT_SETTINGS_EVENT } from '@/lib/consent';

interface ConsentPreferencesButtonProps {
  className?: string;
  label?: string;
}

export function ConsentPreferencesButton({
  className = 'underline hover:text-slate-950 cursor-pointer',
  label = 'Privacy & Analytics Preferences',
}: ConsentPreferencesButtonProps) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_CONSENT_SETTINGS_EVENT))}
      className={className}
    >
      {label}
    </button>
  );
}
