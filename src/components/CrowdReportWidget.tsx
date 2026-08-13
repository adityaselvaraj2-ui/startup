import { useState } from 'react';
import { submitCrowdReport } from '@/hooks/useOccupancyData';

interface Props {
  college: string;
  buildingId: string;
  buildingName: string;
}

const LEVELS = [
  { level: 0, label: 'Empty', color: 'hsl(var(--aurora-3))' },
  { level: 1, label: 'Light', color: 'hsl(var(--aurora-1))' },
  { level: 2, label: 'Moderate', color: 'hsl(var(--solar))' },
  { level: 3, label: 'Packed', color: 'hsl(var(--nova))' },
];

const CrowdReportWidget = ({ college, buildingId, buildingName }: Props) => {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const report = async (level: number) => {
    setStatus('sending');
    try {
      await submitCrowdReport(college, buildingId, level);
      setStatus('sent');
      setTimeout(() => setStatus('idle'), 2500);
    } catch {
      setStatus('error');
      setTimeout(() => setStatus('idle'), 2500);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="font-ui text-[9px] tracking-widest text-muted-foreground/40">
        HOW BUSY IS {buildingName.toUpperCase()} RIGHT NOW?
      </span>
      <div className="flex gap-1.5">
        {LEVELS.map(l => (
          <button
            key={l.level}
            onClick={() => report(l.level)}
            disabled={status === 'sending'}
            className="flex-1 py-1.5 rounded-lg text-[10px] font-ui tracking-wider border transition-all hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-40"
            style={{ borderColor: l.color, color: l.color, background: `${l.color.slice(0, -1)} / 0.08)` }}
          >
            {l.label}
          </button>
        ))}
      </div>
      {status === 'sent' && <span className="text-[10px] text-aurora-3">Thanks — updated for everyone.</span>}
      {status === 'error' && <span className="text-[10px] text-nova">Couldn't send that — try again shortly.</span>}
    </div>
  );
};

export default CrowdReportWidget;
