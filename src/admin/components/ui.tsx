import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Copy, EyeOff, X } from 'lucide-react';
import { useAdmin, type Loaded } from '../context';

const BUTTONS = {
  primary: 'bg-brand text-white hover:brightness-110',
  danger: 'bg-red-600 text-white hover:bg-red-500',
  plain: 'bg-raised text-gray-200 hover:bg-line',
  ghost: 'text-soft hover:bg-raised hover:text-gray-100',
};

export function Button({ variant = 'plain', className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof BUTTONS;
}) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 min-h-10 px-3.5 rounded-lg text-sm font-medium whitespace-nowrap transition disabled:opacity-50 disabled:pointer-events-none ${BUTTONS[variant]} ${className}`}
    />
  );
}

const BADGES = {
  green: 'bg-emerald-500/15 text-emerald-300',
  red: 'bg-red-500/15 text-red-300',
  yellow: 'bg-amber-500/15 text-amber-300',
  blue: 'bg-blue-500/15 text-blue-300',
  gray: 'bg-gray-500/15 text-gray-300',
};
export type BadgeColor = keyof typeof BADGES;

export function Badge({ color, children }: { color: BadgeColor; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${BADGES[color]}`}>
      {children}
    </span>
  );
}

export function Card({ title, action, children }: { title?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="bg-panel border border-line/60 rounded-xl p-5">
      {title && (
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="text-soft">{label}</span>
      <span className="block mt-1.5">{children}</span>
      {hint && <span className="block mt-1 text-xs text-soft">{hint}</span>}
    </label>
  );
}

/** 16px on phones: iPhones zoom into anything smaller. */
export const inputClass = 'w-full min-h-10 bg-ink border border-line rounded-lg px-3 py-2 text-base sm:text-sm text-gray-100 placeholder:text-gray-500 focus:outline-none focus:border-brand disabled:opacity-40';

export function Tabs<T extends string>({ value, onChange, items }: {
  value: T; onChange: (value: NoInfer<T>) => void; items: { id: NoInfer<T>; label: string; count?: number }[];
}) {
  return (
    <div className="flex gap-1 overflow-x-auto no-scrollbar">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={value === item.id}
          onClick={() => onChange(item.id)}
          className={`min-h-10 px-3.5 rounded-lg text-sm font-medium whitespace-nowrap ${
            value === item.id ? 'bg-brand/15 text-[#ff8a99]' : 'text-soft hover:bg-raised'
          }`}
        >
          {item.label}{item.count ? ` (${item.count})` : ''}
        </button>
      ))}
    </div>
  );
}

const AVATAR_COLORS = ['bg-emerald-700', 'bg-pink-700', 'bg-blue-700', 'bg-violet-700', 'bg-amber-700', 'bg-cyan-700'];

/** Pictures come from our own server or from inside the answer, never from another address. */
const isOwnMedia = (src: string) => /^(\/media\/|data:(image|video|audio)\/)/.test(src);

export function Avatar({ name, src, size = 'size-9' }: { name: string; src?: string | null; size?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && src !== broken && isOwnMedia(src)) {
    return <img src={src} alt="" onError={() => setBroken(src)} className={`${size} shrink-0 rounded-full object-cover`} />;
  }
  const color = AVATAR_COLORS[[...name].reduce((sum, c) => sum + c.codePointAt(0)!, 0) % AVATAR_COLORS.length];
  return (
    <span aria-hidden className={`${size} ${color} shrink-0 rounded-full inline-flex items-center justify-center font-semibold text-white`}>
      {([...name][0] ?? '?').toUpperCase()}
    </span>
  );
}

/** A name that opens the user. */
export function UserLink({ id, name, displayId }: { id: string | null; name: string | null; displayId: string | null }) {
  const { openUser } = useAdmin();
  if (!id) return <span className="text-soft">Deleted account</span>;
  return (
    <button type="button" onClick={() => openUser(id)} className="group flex items-center gap-3 text-left min-w-0">
      <Avatar name={name ?? '?'} />
      <span className="min-w-0">
        <span className="block font-medium truncate group-hover:underline">{name ?? 'Unknown'}</span>
        <span className="block text-xs text-soft font-mono">{displayId}</span>
      </span>
    </button>
  );
}

/** Photos, videos and voice notes of a chat. Covered until the admin wants to see them. */
export function Media({ type, src }: { type: string; src: string }) {
  const [shown, setShown] = useState(false);
  if (!isOwnMedia(src)) return <span className="text-soft">{src || `[${type}]`}</span>;
  if (!shown) {
    return (
      <Button variant="plain" onClick={() => setShown(true)}><EyeOff size={16} /> Show {type}</Button>
    );
  }
  if (type === 'image') return <img src={src} alt="Photo from the chat" className="max-h-80 rounded-lg" />;
  if (type === 'video') return <video src={src} controls className="max-h-80 rounded-lg" />;
  return <audio src={src} controls className="max-w-full" />;
}

export function CopyButton({ text }: { text: string }) {
  const { toast } = useAdmin();
  return (
    <button
      type="button"
      aria-label={`Copy ${text}`}
      onClick={() => {
        // Browsers allow this only on https and localhost.
        (navigator.clipboard?.writeText(text) ?? Promise.reject())
          .then(() => toast('Copied'), () => toast('Could not copy', true));
      }}
      className="inline-flex items-center gap-1.5 font-mono text-sm text-soft hover:text-gray-100"
    >
      {text}<Copy size={14} />
    </button>
  );
}

export interface Column<T> { header: string; cell: (row: T) => React.ReactNode; className?: string }

/** A table on wide screens, a list of cards on phones. */
export function DataTable<T extends { id: string }>({ rows, columns, empty }: {
  rows: T[]; columns: Column<T>[]; empty: string;
}) {
  if (!rows.length) return <p className="py-14 text-center text-soft">{empty}</p>;
  return (
    <table className="w-full text-sm block md:table">
      <thead className="hidden md:table-header-group">
        <tr className="text-left text-soft border-b border-line/60">
          {columns.map((c, i) => <th key={i} scope="col" className="px-4 py-3 font-medium">{c.header}</th>)}
        </tr>
      </thead>
      <tbody className="block md:table-row-group">
        {rows.map((row) => (
          <tr key={row.id} className="block md:table-row p-4 md:p-0 border-b border-line/40 last:border-0 md:hover:bg-raised/40">
            {columns.map((c, i) => [c, c.cell(row)] as const).map(([c, content], i) => (
              <td key={i} className={`${content === null ? 'hidden' : 'flex'} md:table-cell items-center justify-between gap-4 py-1 md:px-4 md:py-3 align-middle ${c.className ?? ''}`}>
                {c.header && i > 0 && <span className="md:hidden text-soft shrink-0">{c.header}</span>}
                {content}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Panel = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-panel border border-line/60 rounded-xl overflow-hidden">{children}</div>
);

/** Shows the loading, failed and ready states of one request. */
export function Loader<T>({ of, children }: { of: Loaded<T>; children: (data: T) => React.ReactNode }) {
  return (
    <>
      {of.error && (
        <div role="alert" className="m-3 flex items-center gap-3 rounded-lg bg-red-500/10 text-red-300 text-sm px-4 py-3">
          <AlertCircle size={18} className="shrink-0" />
          <span className="flex-1">{of.error}</span>
          <Button onClick={of.reload}>Try again</Button>
        </div>
      )}
      {of.data !== null ? children(of.data) : of.loading && (
        <div role="status" aria-label="Loading" className="p-4 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((n) => <div key={n} className="h-10 rounded-lg bg-raised" />)}
        </div>
      )}
    </>
  );
}

export function Pagination({ page, pageSize, total, onChange }: {
  page: number; pageSize: number; total: number; onChange: (page: number) => void;
}) {
  if (total <= pageSize) return null;
  const last = Math.ceil(total / pageSize) - 1;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-line/60 text-sm text-soft">
      <span>{page * pageSize + 1} to {Math.min(total, (page + 1) * pageSize)} of {total.toLocaleString('en')}</span>
      <span className="flex gap-2">
        <Button aria-label="Previous page" disabled={page === 0} onClick={() => onChange(page - 1)}><ChevronLeft size={16} /></Button>
        <Button aria-label="Next page" disabled={page >= last} onClick={() => onChange(page + 1)}><ChevronRight size={16} /></Button>
      </span>
    </div>
  );
}

/** The browser's own dialog: it keeps the focus inside, closes with Esc and stacks correctly. */
export function Dialog({ title, onClose, side, wide, footer, children }: {
  title: React.ReactNode;
  onClose: () => void;
  /** A panel on the right instead of a box in the middle. */
  side?: boolean;
  wide?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    // Otherwise the close button is lit up first. Fields with autofocus keep it.
    dialog.focus();
    return () => dialog.close();
  }, []);
  const shape = side
    ? 'ml-auto mr-0 my-0 h-dvh max-h-none w-full max-w-2xl sm:border-l'
    : `m-auto w-[calc(100%-2rem)] max-h-[90dvh] rounded-2xl border ${wide ? 'max-w-3xl' : 'max-w-md'}`;
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose(); } }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
      className={`${shape} p-0 bg-panel border-line text-gray-100 outline-none backdrop:bg-black/70`}
    >
      <div className={`flex flex-col ${side ? 'h-full' : 'max-h-[90dvh]'}`}>
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line/60">
          <h2 className="text-lg font-semibold min-w-0">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="size-10 -mr-2 shrink-0 inline-flex items-center justify-center rounded-lg text-soft hover:bg-raised">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 px-5 py-4 border-t border-line/60">{footer}</div>}
      </div>
    </dialog>
  );
}

export function ConfirmDialog({ title, message, confirmLabel, danger, busy, onConfirm, onClose }: {
  title: string; message: string; confirmLabel: string; danger?: boolean; busy?: boolean;
  onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={(
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant={danger ? 'danger' : 'primary'} disabled={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      )}
    >
      <p className="text-sm text-gray-300">{message}</p>
    </Dialog>
  );
}
