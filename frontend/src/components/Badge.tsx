import React from 'react';

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();
  const isLive = s === 'healthy' || s === 'running';
  const styles =
    s === 'healthy' || s === 'succeeded' || s === 'running' || s === 'completed' || s === 'resolved'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_rgba(16,185,129,0.12)]'
      : s === 'failed' || s === 'critical' || s === 'high' || s === 'open'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30 shadow-[0_0_12px_rgba(244,63,94,0.15)]'
      : s === 'rolled_back' || s === 'warning' || s === 'medium' || s === 'monitoring' || s === 'warn'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : 'bg-sky-500/15 text-sky-300 border-sky-500/30';

  const dotColor =
    s === 'healthy' || s === 'running'
      ? 'bg-emerald-400'
      : s === 'failed' || s === 'open'
      ? 'bg-rose-400'
      : 'bg-amber-400';

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border transition-all ${styles}`}>
      {isLive && (
        <span className="relative flex h-2 w-2">
          <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${dotColor}`} />
          <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColor}`} />
        </span>
      )}
      {status}
    </span>
  );
};

export const SourceTag: React.FC<{ simulated: boolean }> = ({ simulated }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold tracking-wider uppercase border ${
      simulated
        ? 'bg-amber-500/10 text-amber-300 border-amber-500/25'
        : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
    }`}
  >
    <span className={`h-1.5 w-1.5 rounded-full ${simulated ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
    {simulated ? 'Simulated Demo' : 'Live Telemetry'}
  </span>
);
