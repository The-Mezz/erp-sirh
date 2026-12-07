/*
 * Small single-series charts in plain HTML. One hue (the accent), thin marks with
 * 4px rounded data ends on a hairline baseline, one direct label, and a tooltip on
 * hover and keyboard focus. Each chart also renders a screen-reader table, so no
 * value depends on the tooltip or on colour.
 */
import { useState } from 'react';
import { Tooltip } from './ui';

export type Datum = { key: string; label: string; value: number; detail?: string; short?: string };

/** Column chart for a value over time. Labels the last column only. */
export function ColumnChart({
  data,
  title,
  format,
  height = 'h-44',
}: {
  data: Datum[];
  title: string;
  format: (v: number) => string;
  height?: string;
}) {
  const [tip, setTip] = useState<{ rect: DOMRect; text: string } | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const last = data[data.length - 1];

  return (
    <figure>
      <div className={`relative flex items-end gap-3 ${height} pt-6 border-b border-slate-200`}>
        {data.map((d) => {
          const text = `${d.label} : ${format(d.value)}${d.detail ? ` · ${d.detail}` : ''}`;
          const show = (el: HTMLElement) => setTip({ rect: el.firstElementChild!.getBoundingClientRect(), text });
          return (
            // The whole column is the hit target, not just the painted bar.
            <button
              key={d.key}
              type="button"
              aria-label={text}
              onMouseEnter={(e) => show(e.currentTarget)}
              onMouseLeave={() => setTip(null)}
              onFocus={(e) => show(e.currentTarget)}
              onBlur={() => setTip(null)}
              className="group relative flex-1 h-full flex flex-col justify-end items-center cursor-default focus-visible:outline-none"
            >
              <span
                className="w-full max-w-10 rounded-t-[4px] bg-indigo-600 dark:bg-indigo-500 group-hover:bg-indigo-500 dark:group-hover:bg-indigo-400 group-focus-visible:ring-2 group-focus-visible:ring-indigo-500 group-focus-visible:ring-offset-2"
                style={{ height: d.value > 0 ? `max(${(d.value / max) * 100}%, 4px)` : 0 }}
              />
              {d === last && d.value > 0 && (
                <span className="absolute text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap pointer-events-none" style={{ bottom: `calc(${(d.value / max) * 100}% + 6px)` }}>
                  {format(d.value)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex gap-3 mt-2" aria-hidden>
        {data.map((d) => (
          <span key={d.key} className="flex-1 text-center text-xs text-slate-500 capitalize">
            {d.short ?? d.label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">{d.label}</th>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {tip && <Tooltip anchor={tip.rect} text={tip.text} />}
    </figure>
  );
}

/** Horizontal bars for a value per category, sorted by the caller. Values are direct-labelled. */
export function BarList({ data, title, empty }: { data: Datum[]; title: string; empty: string }) {
  if (data.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3" aria-label={title}>
      {data.map((d) => (
        <li key={d.key} className="grid grid-cols-[minmax(6rem,12rem)_1fr_2.5rem] items-center gap-4">
          <span className="text-sm text-slate-700 truncate">{d.label}</span>
          <span className="h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden>
            <span
              className="block h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
              style={{ width: `${(d.value / max) * 100}%`, minWidth: d.value ? '0.5rem' : 0 }}
            />
          </span>
          <span className="text-sm text-slate-900 text-right tabular-nums">{d.value}</span>
        </li>
      ))}
    </ul>
  );
}
