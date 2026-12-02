import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  MinusCircle,
  ShieldCheck,
} from 'lucide-react';
import { AvailabilityStatus } from '../types/index.ts';

export const STATUS_CONFIG: Record<
  AvailabilityStatus,
  {
    label: string;
    textClass: string;
    bgClass: string;
    borderClass: string;
    barColor: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  available: {
    label: 'Available',
    textClass: 'text-emerald-700',
    bgClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
    barColor: '#16A34A',
    Icon: CheckCircle2,
  },
  in_class: {
    label: 'In Class',
    textClass: 'text-blue-700',
    bgClass: 'bg-blue-50',
    borderClass: 'border-blue-200',
    barColor: '#2563EB',
    Icon: BookOpen,
  },
  busy: {
    label: 'Busy',
    textClass: 'text-red-700',
    bgClass: 'bg-red-50',
    borderClass: 'border-red-200',
    barColor: '#DC2626',
    Icon: MinusCircle,
  },
  away: {
    label: 'Away',
    textClass: 'text-amber-700',
    bgClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
    barColor: '#D97706',
    Icon: Clock,
  },
};

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Recently';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const StatusIndicator: React.FC<{
  status: AvailabilityStatus;
  compact?: boolean;
}> = ({ status, compact = false }) => {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.away;
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 ${
        compact ? 'text-xs' : 'text-xs px-2 py-0.5 rounded-md border'
      } ${cfg.textClass} ${compact ? '' : `${cfg.bgClass} ${cfg.borderClass}`}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
};

export const LocationTruthLabel: React.FC<{
  scheduledLabel: string;
  isVerified: boolean;
  verifiedAt: string | null;
  verifiedNote?: string | null;
}> = ({ scheduledLabel, isVerified, verifiedAt, verifiedNote }) => {
  if (isVerified && verifiedAt) {
    return (
      <div className="flex items-start gap-1.5 text-xs text-teal-800">
        <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
        <span>
          <strong className="font-medium">Verified Present:</strong>{' '}
          {verifiedNote || scheduledLabel}{' '}
          <span className="text-slate-500 font-mono tabular-nums">
            · {formatRelativeTime(verifiedAt)}
          </span>
        </span>
      </div>
    );
  }

  return (
    <div className="text-xs text-slate-600">
      <span className="font-medium text-slate-700">Scheduled:</span>{' '}
      {scheduledLabel}{' '}
      <span className="text-slate-400">(presence unverified)</span>
    </div>
  );
};
