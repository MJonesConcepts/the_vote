'use client';

import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Circle } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type SelfStatus = 'active' | 'away' | 'idle';

const KEY = 'thevote_self_status';

function statusColorClass(status: SelfStatus): string {
  if (status === 'active') return 'bg-green-500';
  if (status === 'away') return 'bg-primary';
  return 'bg-blue-500';
}

function readStored(): SelfStatus {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === 'active' || raw === 'away' || raw === 'idle') return raw;
  } catch {
    // ignore
  }
  return 'active';
}

export default function SelfStatusDot() {
  const [status, setStatus] = useState<SelfStatus>('active');

  useEffect(() => {
    setStatus(readStored());
  }, []);

  const setAndStore = (next: SelfStatus) => {
    setStatus(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // ignore
    }
  };

  const dotColor = statusColorClass(status);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="absolute -left-0.5 -bottom-0.5 h-5 w-5 rounded-full border-2 border-background shadow-sm bg-muted/60 hover:bg-muted flex items-center justify-center"
          aria-label="Set status"
        >
          <span className={clsx('h-3 w-3 rounded-full', dotColor)} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="min-w-[170px]">
        <DropdownMenuItem onSelect={() => setAndStore('active')}>
          <Circle className="h-3 w-3 fill-green-500 text-green-500" />
          Active
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setAndStore('away')}>
          <Circle className="h-3 w-3 fill-primary text-primary" />
          Away
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setAndStore('idle')}>
          <Circle className="h-3 w-3 fill-blue-500 text-blue-500" />
          Idle
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

