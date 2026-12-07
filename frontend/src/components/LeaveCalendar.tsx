/*
 * Month calendar of leave requests (calendar view of the Leaves list, page pattern 7).
 * The grid always renders; an empty month shows its message on the grid. A day number
 * creates a request on that date; an event previews on hover/focus and opens the profile.
 * Refused and cancelled requests are not absences, so they are not drawn.
 */
import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { LeaveRequestItem } from '../types/sirh';
import { Button, IconButton, Tooltip, dateRange } from './ui';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MAX_PER_DAY = 3;

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const approved = (r: LeaveRequestItem) => r.status === 'APPROVED';

export function LeaveCalendar({
  requests,
  toolbar,
  onCreate,
  onOpen,
}: {
  requests: LeaveRequestItem[];
  /** Search and view toggle, shared with the list view. */
  toolbar: ReactNode;
  onCreate: (day: string) => void;
  onOpen?: (r: LeaveRequestItem) => void;
}) {
  const now = new Date();
  const [cursor, setCursor] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [tip, setTip] = useState<{ rect: DOMRect; text: string } | null>(null);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(year, month, 1 - offset + i));
  const today = iso(now);

  const absences = requests.filter((r) => r.status !== 'REJECTED' && r.status !== 'CANCELLED');
  const monthStart = iso(new Date(year, month, 1));
  const monthEnd = iso(new Date(year, month, daysInMonth));
  const inMonth = absences.filter((r) => r.startDate <= monthEnd && r.endDate >= monthStart);

  const title = cursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  const shift = (n: number) => setCursor(new Date(year, month + n, 1));
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();

  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-slate-200">
        <div className="flex items-center gap-1">
          <IconButton icon={ChevronLeft} label="Mois précédent" onClick={() => shift(-1)} />
          <h3 className="w-36 text-center text-base leading-tight font-semibold text-slate-900 first-letter:uppercase" aria-live="polite">
            {title}
          </h3>
          <IconButton icon={ChevronRight} label="Mois suivant" onClick={() => shift(1)} />
        </div>
        {!isCurrentMonth && (
          <Button size="sm" variant="secondary" onClick={() => setCursor(new Date(now.getFullYear(), now.getMonth(), 1))}>
            Revenir à aujourd'hui
          </Button>
        )}
        <div className="flex flex-wrap md:flex-nowrap items-center gap-3 flex-1 min-w-0 basis-full md:basis-auto md:justify-end">{toolbar}</div>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 border-b border-slate-200 text-xs text-slate-500" aria-label="Légende">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-indigo-600 dark:bg-indigo-500" aria-hidden /> Approuvé</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-amber-50 border border-amber-600" aria-hidden /> En attente de décision</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-slate-100" aria-hidden /> Dimanche, non décompté</span>
      </div>

      <div className="relative">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50" aria-hidden>
          {WEEKDAYS.map((d) => (
            <div key={d} className="px-2 h-8 flex items-center text-xs font-medium text-slate-500">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 [&>*:nth-child(7n)]:border-r-0">
          {days.map((d) => {
            const key = iso(d);
            const outside = d.getMonth() !== month;
            const sunday = d.getDay() === 0;
            const events = absences
              .filter((r) => r.startDate <= key && r.endDate >= key)
              .sort((a, b) => Number(approved(b)) - Number(approved(a)) || a.employeeFullName.localeCompare(b.employeeFullName));
            const label = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
            return (
              <div
                key={key}
                onClick={() => onCreate(key)}
                className={`group min-h-24 sm:min-h-28 p-1 sm:p-1.5 border-r border-b border-slate-200 cursor-pointer hover:bg-slate-50 ${sunday ? 'bg-slate-50' : ''}`}
              >
                <button
                  type="button"
                  aria-label={`Demander un congé le ${label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onCreate(key);
                  }}
                  className={`w-7 h-7 grid place-items-center rounded-full text-xs tabular-nums cursor-pointer ${
                    key === today
                      ? 'bg-indigo-600 text-white font-semibold'
                      : outside
                        ? 'text-slate-400 hover:bg-slate-200'
                        : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {d.getDate()}
                </button>
                <ul className="mt-1 space-y-1">
                  {events.slice(0, MAX_PER_DAY).map((r) => {
                    const text = `${r.employeeFullName} · ${r.leaveTypeName} · ${dateRange(r.startDate, r.endDate)} · ${approved(r) ? 'Approuvé' : 'En attente de décision'}`;
                    return (
                      <li key={r.id}>
                        <button
                          type="button"
                          aria-label={text}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpen?.(r);
                          }}
                          onMouseEnter={(e) => setTip({ rect: e.currentTarget.getBoundingClientRect(), text })}
                          onMouseLeave={() => setTip(null)}
                          onFocus={(e) => setTip({ rect: e.currentTarget.getBoundingClientRect(), text })}
                          onBlur={() => setTip(null)}
                          className={`w-full h-6 px-1.5 rounded text-left text-xs font-medium truncate ${onOpen ? 'cursor-pointer' : 'cursor-default'} ${
                            approved(r)
                              ? 'bg-indigo-600 text-white hover:bg-indigo-700 dark:bg-indigo-500'
                              : 'bg-amber-50 text-amber-700 border border-amber-600'
                          } ${outside ? 'opacity-60' : ''}`}
                        >
                          {r.employeeFullName}
                        </button>
                      </li>
                    );
                  })}
                  {events.length > MAX_PER_DAY && (
                    <li className="px-1.5 text-xs text-slate-500">+{events.length - MAX_PER_DAY} autres</li>
                  )}
                </ul>
              </div>
            );
          })}
        </div>
        {inMonth.length === 0 && (
          // Message on the grid, never instead of it.
          <div className="absolute inset-x-0 top-8 bottom-0 grid place-items-center pointer-events-none">
            <p className="px-3 py-1.5 rounded-md bg-white border border-slate-200 text-sm text-slate-500">Aucun congé ce mois-ci</p>
          </div>
        )}
      </div>
      {tip && <Tooltip anchor={tip.rect} text={tip.text} />}
    </section>
  );
}
