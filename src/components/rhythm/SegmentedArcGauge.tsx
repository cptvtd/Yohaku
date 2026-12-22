import type { LucideIcon } from 'lucide-react';

interface SegmentedArcGaugeProps {
  /** Nilai progres antara 0 hingga 1 */
  progress: number;
  /** Jumlah segmen pada busur (default 10 sesuai PRD) */
  segments?: number;
  icon: LucideIcon;
  dateLabel: string;
  primaryValue: string;
  primaryUnit?: string;
  targetLabel: string;
  goalMet?: boolean;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy - radius * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  radius: number,
  startAngleDeg: number,
  endAngleDeg: number
) {
  const start = polarToCartesian(cx, cy, radius, startAngleDeg);
  const end = polarToCartesian(cx, cy, radius, endAngleDeg);
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${end.x.toFixed(
    2
  )} ${end.y.toFixed(2)}`;
}

export function SegmentedArcGauge({
  progress,
  segments = 10,
  icon: Icon,
  dateLabel,
  primaryValue,
  primaryUnit,
  targetLabel,
  goalMet = false,
}: SegmentedArcGaugeProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const filledSegments =
    clamped >= 1 ? segments : clamped > 0 ? Math.max(1, Math.floor(clamped * segments)) : 0;

  const cx = 150;
  const cy = 148;
  const radius = 112;
  const gapDeg = 5.5;
  const totalSpan = 180;
  const segmentSpan = (totalSpan - gapDeg * (segments - 1)) / segments;

  const paths = Array.from({ length: segments }, (_, index) => {
    const startAngle = 180 - index * (segmentSpan + gapDeg);
    const endAngle = startAngle - segmentSpan;
    return {
      index,
      d: describeArc(cx, cy, radius, startAngle, endAngle),
      active: index < filledSegments,
    };
  });

  return (
    <div className="relative w-full max-w-[340px] mx-auto select-none">
      <svg
        viewBox="0 0 300 172"
        className="w-full h-auto block overflow-visible"
        role="img"
        aria-label={`${primaryValue} ${primaryUnit ?? ''}, ${targetLabel}`}
      >
        {paths.map((seg) => (
          <path
            key={seg.index}
            d={seg.d}
            fill="none"
            strokeWidth={18}
            strokeLinecap="round"
            style={{
              stroke: seg.active ? 'var(--accent)' : 'var(--border-subtle)',
              transition: 'stroke 240ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          />
        ))}
      </svg>

      {/* Centered content inside the semi-circular arc */}
      <div className="absolute inset-x-0 bottom-[14px] flex flex-col items-center text-center px-6">
        <span
          className={`w-8 h-8 rounded-full flex items-center justify-center mb-2 transition-colors ${
            goalMet ? 'bg-accent-soft text-accent-text' : 'bg-surface-muted text-ink-secondary'
          }`}
        >
          <Icon className="w-4 h-4" strokeWidth={1.6} />
        </span>

        <div className="text-[11px] font-medium text-ink-tertiary tracking-wide mb-0.5">
          {dateLabel}
        </div>

        <div className="flex items-baseline justify-center gap-1.5 leading-none">
          <span className="font-mono-meta text-[34px] sm:text-[38px] font-medium tracking-tight text-ink">
            {primaryValue}
          </span>
          {primaryUnit && (
            <span className="text-sm font-medium text-ink-secondary">{primaryUnit}</span>
          )}
        </div>

        <div className="mt-1.5 text-xs text-ink-secondary">{targetLabel}</div>
      </div>
    </div>
  );
}
