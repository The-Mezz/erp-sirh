/*
 * Shared UI kit. Every page is built from these pieces so spacing, surfaces,
 * type sizes and states stay consistent. Tokens live in src/index.css.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import logoUrl from '../assets/logo.png';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X, type LucideIcon } from 'lucide-react';

/* ---------- Form control classes ---------- */

export const inputCls =
  'w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 disabled:opacity-60';
export const selectCls = `${inputCls} pr-8`;
/** Compact control for table toolbars (filters, date pickers). */
export const toolbarControlCls = 'h-9 px-3 rounded-lg border border-slate-300 text-sm text-slate-900';
export const textareaCls =
  'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm text-slate-900 leading-relaxed';

/* ---------- Brand ---------- */

/** The company logo, drawn in the current text colour. Decorative: pair it with the product name. */
export function BrandMark({ className = 'w-8 h-8' }: { className?: string }) {
  return <span aria-hidden className={`brand-mark shrink-0 ${className}`} style={{ ['--logo' as string]: `url(${logoUrl})` }} />;
}

/* ---------- Page shell ---------- */

export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 pb-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold text-slate-900">{title}</h2>
          {description && <p className="text-sm text-slate-500 mt-1 max-w-[65ch]">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </header>
      {children}
    </div>
  );
}

export function Panel({
  title,
  description,
  actions,
  children,
  flush = false,
  className = '',
}: {
  title?: ReactNode;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`bg-white rounded-xl border border-slate-200 shadow-xs ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-4 px-6 h-14 border-b border-slate-200">
          <div className="min-w-0">
            {title && <h3 className="text-base leading-tight font-semibold text-slate-900 truncate">{title}</h3>}
            {description && <p className="text-xs text-slate-500">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={flush ? '' : 'p-6'}>{children}</div>
    </section>
  );
}

/* ---------- Buttons ---------- */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost';
const variants: Record<Variant, string> = {
  primary: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  secondary: 'bg-white border border-slate-300 hover:bg-slate-50 text-slate-800',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
  danger: 'bg-rose-600 hover:bg-rose-700 text-white',
  'danger-ghost': 'text-rose-600 hover:bg-rose-50',
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  children,
  className = '',
  type = 'button',
  ...rest
}: ComponentProps<'button'> & {
  variant?: Variant;
  size?: 'sm' | 'md';
  icon?: LucideIcon;
}) {
  // On touch screens every button grows to the 44px hit-target floor.
  const sizing = size === 'sm' ? 'h-8 px-3 text-sm gap-1.5 pointer-coarse:h-11' : 'h-10 px-4 text-sm gap-2 pointer-coarse:h-11';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-lg font-medium whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizing} ${variants[variant]} ${className}`}
      {...rest}
    >
      {Icon && <Icon className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'} strokeWidth={2} />}
      {children}
    </button>
  );
}

/**
 * Square icon-only button. The visible square is 32px; the hit area is 44px
 * (negative block margin keeps table rows from growing). The label shows in a
 * real tooltip on hover and on keyboard focus, and is the accessible name.
 */
export function IconButton({
  icon: Icon,
  label,
  tone = 'neutral',
  size = 'md',
  onClick,
  ...rest
}: ComponentProps<'button'> & { icon: LucideIcon; label: string; tone?: 'neutral' | 'danger'; size?: 'md' | 'lg' }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState<DOMRect | null>(null);
  const show = () => ref.current && setTip(ref.current.getBoundingClientRect());
  const hide = () => setTip(null);
  const color =
    tone === 'danger'
      ? 'text-slate-500 group-hover:text-rose-600 group-hover:bg-rose-50'
      : 'text-slate-500 group-hover:text-slate-900 group-hover:bg-slate-100';
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && show()}
        onBlur={hide}
        onKeyDown={(e) => e.key === 'Escape' && tip && (e.stopPropagation(), hide())}
        onClick={(e) => {
          hide();
          onClick?.(e);
        }}
        className="group inline-grid place-items-center w-11 h-11 -my-1.5 align-middle cursor-pointer focus-visible:outline-none"
        {...rest}
      >
        <span
          className={`grid place-items-center ${size === 'lg' ? 'w-10 h-10' : 'w-8 h-8'} rounded-lg ${color} group-focus-visible:ring-2 group-focus-visible:ring-indigo-500`}
        >
          <Icon className={size === 'lg' ? 'w-5 h-5' : 'w-4 h-4'} strokeWidth={1.75} />
        </span>
      </button>
      {tip && <Tooltip anchor={tip} text={label} />}
    </>
  );
}

export function Tooltip({ anchor, text }: { anchor: DOMRect; text: string }) {
  // Above the control; flips below near the top edge, right-aligns near the right edge.
  const below = anchor.top < 40;
  const nearRight = anchor.right > window.innerWidth - 160;
  const style = {
    top: below ? anchor.bottom + 4 : anchor.top - 4,
    left: nearRight ? anchor.right : anchor.left + anchor.width / 2,
    transform: `translate(${nearRight ? '-100%' : '-50%'}, ${below ? '0' : '-100%'})`,
  };
  return createPortal(
    <span
      role="tooltip"
      style={style}
      className="tooltip-in fixed z-[60] pointer-events-none whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-slate-50"
    >
      {text}
    </span>,
    document.body
  );
}

/* ---------- Fields ---------- */

export function Field({
  label,
  hint,
  required,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [error, setError] = useState('');
  const errorId = useId();
  const hintId = useId();

  const mark = (el: FormControl, message: string) => {
    setError(message);
    if (message) {
      el.setAttribute('aria-invalid', 'true');
      el.setAttribute('aria-describedby', errorId);
    } else {
      el.removeAttribute('aria-invalid');
      if (hint) el.setAttribute('aria-describedby', hintId);
      else el.removeAttribute('aria-describedby');
    }
  };

  return (
    <label
      className={`block ${className}`}
      // Blur-first: a pristine field is never marked while typing.
      onBlurCapture={(e) => isControl(e.target) && mark(e.target, e.target.validity.valid ? '' : validationText(e.target))}
      // Clears on the first corrective keystroke or choice.
      onInputCapture={(e) => error && isControl(e.target) && mark(e.target, '')}
      onChangeCapture={(e) => error && isControl(e.target) && e.target.validity.valid && mark(e.target, '')}
      // On submit: replace the browser bubble with the inline message, focus the first error.
      onInvalidCapture={(e) => {
        if (!isControl(e.target)) return;
        e.preventDefault();
        mark(e.target, validationText(e.target));
        focusFirstInvalid(e.target);
      }}
    >
      <span className="block text-sm font-medium text-slate-700 mb-1.5">
        {label}
        {required && <span className="text-slate-400 font-normal"> (requis)</span>}
      </span>
      {children}
      {error ? (
        <span id={errorId} className="block text-xs text-rose-700 mt-1.5">
          {error}
        </span>
      ) : (
        hint && (
          <span id={hintId} className="block text-xs text-slate-500 mt-1.5">
            {hint}
          </span>
        )
      )}
    </label>
  );
}

type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const isControl = (el: EventTarget): el is FormControl =>
  el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement;

let focusedInvalid = false;
/** Several `invalid` events fire on one submit; only the first field gets focus. */
function focusFirstInvalid(el: FormControl) {
  if (focusedInvalid) return;
  focusedInvalid = true;
  el.focus();
  el.scrollIntoView({ block: 'center' });
  setTimeout(() => (focusedInvalid = false));
}

/** French, blame-free message for the field's first failing constraint. */
function validationText(el: FormControl): string {
  const v = el.validity;
  if (v.valueMissing) return el instanceof HTMLSelectElement ? 'Choisissez une option.' : 'Renseignez ce champ.';
  if (v.typeMismatch && el.type === 'email') return 'Saisissez une adresse e-mail, par exemple nom@entreprise.ma.';
  if (v.typeMismatch && el.type === 'url') return 'Saisissez une adresse web complète, commençant par https://.';
  if (v.badInput) return el.type === 'date' ? 'Saisissez une date complète.' : 'Saisissez un nombre.';
  if (v.rangeUnderflow && 'min' in el) return `Saisissez une valeur d'au moins ${el.min}.`;
  if (v.rangeOverflow && 'max' in el) return `Saisissez une valeur d'au plus ${el.max}.`;
  if (v.stepMismatch && 'step' in el) return `Saisissez une valeur par pas de ${el.step}.`;
  if (v.tooShort && 'minLength' in el) return `Saisissez au moins ${el.minLength} caractères.`;
  if (v.patternMismatch) return el.title || 'Respectez le format indiqué.';
  return el.validationMessage;
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Rechercher',
  label = 'Rechercher',
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);

  // « / » focuses the search field, unless the user is typing or a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      ref.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex items-center gap-3 w-full max-w-sm">
      {/* Visible on medium and wide screens; screen-reader only on narrow toolbars. */}
      <label htmlFor={id} className="sr-only md:not-sr-only text-sm font-medium text-slate-700 shrink-0">
        Rechercher
      </label>
      <div className="relative flex-1 min-w-0">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
        <input
          ref={ref}
          id={id}
          type="search"
          aria-label={label}
          aria-keyshortcuts="/"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${inputCls} h-9 pl-9 pr-9 pointer-coarse:h-11`}
        />
        {!value && (
          <kbd className="hidden md:grid absolute right-2 top-1/2 -translate-y-1/2 h-5 min-w-5 px-1 place-items-center rounded border border-slate-200 text-xs text-slate-400 font-sans pointer-events-none">
            /
          </kbd>
        )}
      </div>
    </div>
  );
}

/* ---------- Status badges ---------- */

export type Tone = 'neutral' | 'accent' | 'ok' | 'warn' | 'bad' | 'alt';
const tones: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-600',
  accent: 'bg-indigo-50 text-indigo-700',
  ok: 'bg-emerald-50 text-emerald-700',
  warn: 'bg-amber-50 text-amber-700',
  bad: 'bg-rose-50 text-rose-700',
  alt: 'bg-purple-50 text-purple-700',
};
const dots: Record<Tone, string> = {
  neutral: 'bg-slate-400',
  accent: 'bg-indigo-600',
  ok: 'bg-emerald-600',
  warn: 'bg-amber-600',
  bad: 'bg-rose-600',
  alt: 'bg-purple-600',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1.5 h-6 px-2 rounded-md text-xs font-medium whitespace-nowrap ${tones[tone]}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${dots[tone]}`} aria-hidden />
      {children}
    </span>
  );
}

/** A status value rendered with its French label and colour. */
export function StatusBadge<S extends string>({
  status,
  map,
}: {
  status: S;
  map: Record<S, [string, Tone]>;
}) {
  const [label, tone] = map[status] ?? [status, 'neutral'];
  return <Badge tone={tone}>{label}</Badge>;
}

/* ---------- Notices ---------- */

export function Notice({
  tone,
  children,
  onClose,
}: {
  tone: 'error' | 'success' | 'info';
  children: ReactNode;
  onClose?: () => void;
}) {
  const cls =
    tone === 'error'
      ? 'bg-rose-50 border-rose-200 text-rose-700'
      : tone === 'success'
        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
        : 'bg-slate-100 border-slate-200 text-slate-700';
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 px-4 py-3 rounded-lg border text-sm ${cls}`}>
      <div className="flex-1">{children}</div>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Fermer" className="opacity-60 hover:opacity-100 cursor-pointer">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

/* ---------- Tables ---------- */

const skeletonWidths = ['w-3/4', 'w-1/2', 'w-2/3', 'w-1/3', 'w-3/5', 'w-2/5'];

/* ---------- Sorting and pagination ---------- */

type SortValue = string | number | null | undefined;
export type SortState = { key: string; dir: 'asc' | 'desc' };
export type TableState<T> = {
  /** Rows of the current page, sorted. */
  rows: T[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
  sort: SortState;
  toggleSort: (key: string) => void;
  setPage: (page: number) => void;
};

const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/**
 * Client-side sort + pagination for a DataTable. `accessors` maps each sortable
 * column key to the value it sorts by; empty values always sort last.
 */
export function useTable<T>(
  items: T[],
  accessors: Record<string, (row: T) => SortValue>,
  initial: SortState,
  pageSize = 25
): TableState<T> {
  const [sort, setSort] = useState(initial);
  const [page, setPage] = useState(1);
  const get = accessors[sort.key];
  const sorted = get
    ? [...items].sort((a, b) => {
        const va = get(a);
        const vb = get(b);
        if (va == null || va === '') return vb == null || vb === '' ? 0 : 1;
        if (vb == null || vb === '') return -1;
        const cmp = typeof va === 'number' && typeof vb === 'number' ? va - vb : collator.compare(String(va), String(vb));
        return sort.dir === 'asc' ? cmp : -cmp;
      })
    : items;
  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const current = Math.min(page, pageCount);
  return {
    rows: sorted.slice((current - 1) * pageSize, current * pageSize),
    total: sorted.length,
    page: current,
    pageCount,
    pageSize,
    sort,
    toggleSort: (key) => {
      setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));
      setPage(1);
    },
    setPage,
  };
}

function Pager({ table }: { table: TableState<unknown> }) {
  const { page, pageCount, pageSize, total } = table;
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-200 text-sm text-slate-500">
      <span className="tabular-nums">
        {from}–{to} sur {total}
      </span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => table.setPage(page - 1)}>
          Précédent
        </Button>
        <span className="hidden sm:inline tabular-nums px-1">
          Page {page} sur {pageCount}
        </span>
        <Button size="sm" variant="secondary" disabled={page >= pageCount} onClick={() => table.setPage(page + 1)}>
          Suivant
          <ChevronRight className="w-3.5 h-3.5" strokeWidth={2} />
        </Button>
      </div>
    </nav>
  );
}

/** Primary cell of a clickable row: link-coloured, focusable, opens the record. */
export function RowLink({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="text-left font-medium text-indigo-700 hover:underline underline-offset-2 cursor-pointer rounded-sm"
    >
      {children}
    </button>
  );
}

/**
 * Table in an L1 frame. While `loading`, it shows skeleton rows (faded in after
 * 100ms, so fast loads never flash). The empty state renders under the header
 * row, outside the horizontal scroller, so it stays centred in the visible frame.
 */
export function DataTable<T>({
  columns,
  children,
  empty,
  isEmpty,
  loading = false,
  toolbar,
  footer,
  table,
}: {
  /** `sort` names a key of the table's accessors: the header becomes a sort toggle. */
  columns: { label: string; align?: 'left' | 'right'; className?: string; sort?: string }[];
  children: ReactNode;
  empty?: ReactNode;
  /** Defaults to `table.total === 0` when a table state is given. */
  isEmpty?: boolean;
  loading?: boolean;
  toolbar?: ReactNode;
  footer?: ReactNode;
  /** Sort + pagination state from useTable. Renders sortable headers and the pager. */
  table?: TableState<T>;
}) {
  const showEmpty = !loading && (isEmpty ?? table?.total === 0);
  return (
    <section className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden" aria-busy={loading || undefined}>
      {toolbar && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-slate-200">{toolbar}</div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className={`bg-slate-50 ${showEmpty ? '' : 'border-b border-slate-200'}`}>
              {columns.map((c) => {
                const active = table && c.sort && table.sort.key === c.sort;
                const Arrow = active && table.sort.dir === 'desc' ? ArrowDown : ArrowUp;
                return (
                  <th
                    key={c.label}
                    scope="col"
                    aria-sort={active ? (table.sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={`px-4 h-10 text-xs font-medium text-slate-500 whitespace-nowrap ${c.align === 'right' ? 'text-right' : ''} ${c.className ?? ''}`}
                  >
                    {table && c.sort ? (
                      <button
                        type="button"
                        onClick={() => table.toggleSort(c.sort!)}
                        className={`group inline-flex items-center gap-1 -mx-1 px-1 h-7 rounded cursor-pointer hover:text-slate-900 ${active ? 'text-slate-900' : ''} ${c.align === 'right' ? 'flex-row-reverse' : ''}`}
                      >
                        {c.label}
                        <Arrow
                          className={`w-3 h-3 ${active ? '' : 'opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60'}`}
                          strokeWidth={2}
                          aria-hidden
                        />
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          {!showEmpty && (
            <tbody className="divide-y divide-slate-200">
              {loading
                ? Array.from({ length: 4 }, (_, r) => (
                    <tr key={r} className="h-14 skeleton-in" aria-hidden>
                      {columns.map((c, i) => (
                        <td key={c.label} className="px-4">
                          <span
                            className={`block h-3 rounded-full bg-slate-200 animate-pulse ${skeletonWidths[(i + r) % skeletonWidths.length]} ${c.align === 'right' ? 'ml-auto' : ''}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))
                : children}
            </tbody>
          )}
        </table>
      </div>
      {loading && <span className="sr-only">Chargement…</span>}
      {showEmpty && (
        <div className="px-4 py-12 text-center border-t border-slate-200">
          {empty ?? <span className="text-sm text-slate-500">Aucun élément.</span>}
        </div>
      )}
      {footer && !loading && !showEmpty && <div className="px-4 py-3 border-t border-slate-200 text-sm text-slate-500">{footer}</div>}
      {table && !loading && <Pager table={table as TableState<unknown>} />}
    </section>
  );
}

export const tdCls = 'px-4 py-3 align-middle';
export const trCls = 'hover:bg-slate-50';

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="max-w-sm mx-auto">
      <p className="text-sm font-medium text-slate-900">{title}</p>
      {body && <p className="text-sm text-slate-500 mt-1">{body}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export function Loading({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="space-y-6 skeleton-in" aria-busy="true">
      <div className="h-8 w-56 rounded-lg bg-slate-200 animate-pulse" />
      <div className="h-64 rounded-xl border border-slate-200 bg-white" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/* ---------- Tabs ---------- */

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex gap-6 border-b border-slate-200">
      {tabs.map((t) => (
        <button
          key={t.value}
          role="tab"
          type="button"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={`-mb-px h-10 border-b-2 text-sm cursor-pointer ${
            value === t.value
              ? 'border-indigo-600 text-slate-900 font-medium'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          {t.label}
          {t.count != null && <span className="ml-2 text-slate-400 tabular-nums">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Slide-over ---------- */

/*
 * Open overlays, innermost last. Only the top one reacts to Escape and Tab, so
 * Escape in a confirmation opened from a slide-over closes the confirmation only.
 */
const dialogStack: symbol[] = [];

export function useDialogFocus<T extends HTMLElement = HTMLDivElement>(
  open: boolean,
  onClose: () => void,
  initial?: React.RefObject<HTMLElement | null>
) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const id = Symbol('dialog');
    dialogStack.push(id);
    const trigger = document.activeElement as HTMLElement | null;
    const node = ref.current;
    const first =
      initial?.current ??
      node?.querySelector<HTMLElement>('a[href], input:not([type=hidden]), select, textarea, button:not([data-close])');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (dialogStack[dialogStack.length - 1] !== id) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      if (e.key === 'Tab' && node) {
        const items = node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])'
        );
        if (items.length === 0) return;
        const firstEl = items[0];
        const lastEl = items[items.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) {
          e.preventDefault();
          lastEl.focus();
        } else if (!e.shiftKey && document.activeElement === lastEl) {
          e.preventDefault();
          firstEl.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      dialogStack.splice(dialogStack.indexOf(id), 1);
      trigger?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return ref;
}

export function SlideOver({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  width = 'md',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: 'md' | 'lg';
}) {
  const ref = useDialogFocus(open, onClose);
  const titleId = useId();
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 bg-black/30 sheet-fade" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`sheet-slide absolute right-0 top-0 h-full w-full ${width === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md'} bg-white border-l border-slate-200 flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <h3 id={titleId} className="text-lg font-semibold text-slate-900">
              {title}
            </h3>
            {description && <p className="text-sm text-slate-500 mt-1">{description}</p>}
          </div>
          <IconButton icon={X} label="Fermer" onClick={onClose} data-close />
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-6">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Confirmation dialog ---------- */

type ConfirmOptions = { title: string; body?: string; confirmLabel: string; destructive?: boolean };
const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback(
    (o: ConfirmOptions) => new Promise<boolean>((resolve) => setState({ ...o, resolve })),
    []
  );
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  const ref = useDialogFocus(!!state, () => close(false), cancelRef);
  const titleId = useId();

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4">
          <div className="absolute inset-0 bg-black/30 sheet-fade" onClick={() => close(false)} aria-hidden />
          <div
            ref={ref}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative w-full max-w-md bg-white rounded-xl border border-slate-200 p-6 sheet-pop"
          >
            <h3 id={titleId} className="text-lg font-semibold text-slate-900">
              {state.title}
            </h3>
            {state.body && <p className="text-sm text-slate-600 mt-2">{state.body}</p>}
            <div className="flex justify-end gap-2 mt-6">
              <Button ref={cancelRef} variant="secondary" onClick={() => close(false)}>
                Annuler
              </Button>
              <Button variant={state.destructive === false ? 'primary' : 'danger'} onClick={() => close(true)}>
                {state.confirmLabel}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);

/* ---------- Formatting ---------- */

export const mad = (v: number | string | null | undefined) =>
  v == null || v === ''
    ? '—'
    : `${Number(v).toLocaleString('fr-MA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

export const date = (v: string | null | undefined) =>
  v ? new Date(v + (v.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

/** Compact French date range: « 18–22 déc. 2026 », « 28 déc. – 3 janv. 2027 ». */
export function dateRange(start: string, end: string) {
  if (!end || start === end) return date(start);
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  if (s.getFullYear() !== e.getFullYear()) return `${date(start)} – ${date(end)}`;
  if (s.getMonth() === e.getMonth()) return `${s.getDate()}–${date(end)}`;
  return `${s.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${date(end)}`;
}

export function matches(q: string, ...fields: (string | number | null | undefined)[]) {
  if (!q.trim()) return true;
  const needle = q.trim().toLowerCase();
  return fields.some((f) => f != null && String(f).toLowerCase().includes(needle));
}
