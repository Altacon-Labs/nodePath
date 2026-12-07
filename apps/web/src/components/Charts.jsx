'use client';

import {useId} from 'react';

export function RoundedBarChart({values = [], height = 220}) {
  const uid = useId().replace(/:/g, '');
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const count = values.length;
  const barWidth = Math.max(10, Math.min(22, Math.floor(380 / count)));
  const gap = Math.floor((440 - count * barWidth) / (count + 1));

  return (
    <svg
      viewBox={`0 0 460 ${height}`}
      width="100%"
      height={height}
      style={{overflow: 'visible', display: 'block'}}
    >
      <defs>
        <linearGradient id={`barGrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id={`barGradDim-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#64748b" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#64748b" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      {values.map((v, i) => {
        const barH = Math.max(16, Math.round((v / max) * (height - 30)));
        const x = gap + i * (barWidth + gap);
        const y = height - barH;
        const isHighlight = i >= count - 3;
        const r = Math.floor(barWidth / 2);
        return (
          <rect
            key={i}
            x={x}
            y={y}
            width={barWidth}
            height={barH}
            rx={r}
            ry={r}
            fill={isHighlight ? `url(#barGrad-${uid})` : `url(#barGradDim-${uid})`}
            style={{transition: 'height 0.4s ease'}}
          />
        );
      })}
    </svg>
  );
}

export function SparklineChart({values = [], height = 70, width = 280, lineColor = '#818cf8'}) {
  const uid = useId().replace(/:/g, '');
  if (!values.length) return null;
  const min = Math.min(...values);
  const max = Math.max(...values, min + 1);
  const count = values.length;
  const stepX = width / Math.max(1, count - 1);
  const points = values.map((v, i) => [
    i * stepX,
    height - 14 - ((v - min) / (max - min)) * (height - 28)
  ]);

  let d = `M ${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const mx = (curr[0] + next[0]) / 2;
    d += ` C ${mx.toFixed(1)},${curr[1].toFixed(1)} ${mx.toFixed(1)},${next[1].toFixed(1)} ${next[0].toFixed(1)},${next[1].toFixed(1)}`;
  }
  const fillPath = `${d} L ${width},${height} L 0,${height} Z`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      height={height}
      style={{overflow: 'visible', display: 'block'}}
    >
      <defs>
        <linearGradient id={`sparkFill-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lineColor} stopOpacity="0.25" />
          <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={fillPath} fill={`url(#sparkFill-${uid})`} />
      <path d={d} fill="none" stroke={lineColor} strokeWidth="2" strokeLinecap="round" />
      {points.map(([x, y], idx) =>
        idx % 2 === 0 || idx === points.length - 1 ? (
          <circle
            key={idx}
            cx={x.toFixed(1)}
            cy={y.toFixed(1)}
            r="3.5"
            fill={lineColor}
            stroke="#0b0e14"
            strokeWidth="1.5"
          />
        ) : null
      )}
    </svg>
  );
}

export function ActivityChart({values = [], title = 'Daily active wallets', ariaLabel = 'Daily activity chart', startLabel, midLabel, endLabel}) {
  if (!values.length) return null;
  const maxVal = Math.max(1, ...values);
  const ceiling = Math.ceil(maxVal / 4) * 4 || 4;
  const left = 50;
  const top = 16;
  const width = 570;
  const height = 200;
  const steps = [0, ceiling / 4, ceiling / 2, (ceiling * 3) / 4, ceiling];
  const points = values.map((value, index) => [
    left + (index / Math.max(1, values.length - 1)) * width,
    top + height - (Math.min(ceiling, value) / ceiling) * height
  ]);
  const line = points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  return (
    <svg
      viewBox="0 0 640 264"
      role="img"
      aria-label={`${ariaLabel}. Values range from ${Math.min(...values)} to ${Math.max(...values)}.`}
    >
      <title>{title}</title>
      {steps.map((step, index) => {
        const y = top + height - (step / ceiling) * height;
        return (
          <g key={index}>
            <line x1={left} x2={624} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} />
            <text x={4} y={y + 4} fill="var(--muted)" fontSize={10}>
              {step.toLocaleString()}
            </text>
          </g>
        );
      })}
      <path d={`${line} L624,216 L${left},216 Z`} fill="var(--chart-fill)" />
      <path d={line} fill="none" stroke="var(--chart-line)" strokeWidth={2} strokeLinejoin="round" />
      <text x={left} y={248} fill="var(--muted)" fontSize={10}>
        {startLabel || 'Day 1'}
      </text>
      <text x={left + width / 2} y={248} fill="var(--muted)" fontSize={10}>
        {midLabel || `Day ${Math.ceil(values.length / 2)}`}
      </text>
      <text x={left + width - 30} y={248} fill="var(--muted)" fontSize={10}>
        {endLabel || `Day ${values.length}`}
      </text>
    </svg>
  );
}
