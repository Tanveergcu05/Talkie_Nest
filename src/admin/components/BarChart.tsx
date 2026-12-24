import React, { useState } from 'react';
import { formatNumber } from '../format';

const dayLabel = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** One value per day. Point at a day, or move through them with Tab, to read its number. */
export default function BarChart({ label, unit, data }: {
  label: string; unit: string; data: { day: string; value: number }[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const shown = active === null ? null : data[active];
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="font-semibold">{label}</span>
        <span className="text-sm text-soft">
          {shown ? `${dayLabel(shown.day)}: ` : `${data.length} days: `}
          <span className="text-gray-100 font-medium">{formatNumber(shown ? shown.value : total)} {unit}</span>
        </span>
      </figcaption>
      <div className="mt-4 h-36 flex border-b border-line" onMouseLeave={() => setActive(null)}>
        {data.map((d, i) => (
          <button
            key={d.day}
            type="button"
            aria-label={`${dayLabel(d.day)}: ${d.value} ${unit}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
            className="flex-1 h-full flex items-end justify-center px-px focus-visible:outline-2 outline-brand"
          >
            <span
              className={`w-full max-w-6 rounded-t bg-chart ${active === null || active === i ? '' : 'opacity-50'}`}
              style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 3 : 0 }}
            />
          </button>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-soft">
        <span>{data[0] && dayLabel(data[0].day)}</span>
        <span>Today</span>
      </div>
    </figure>
  );
}
