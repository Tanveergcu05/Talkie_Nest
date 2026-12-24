import React, { useState } from 'react';
import { adminApi } from '../api';
import { useAction } from '../context';
import { Button, Dialog, Field, inputClass } from './ui';

const LENGTHS: { label: string; hours: number | null }[] = [
  { label: '24 hours', hours: 24 },
  { label: '3 days', hours: 72 },
  { label: '7 days', hours: 168 },
  { label: '30 days', hours: 720 },
  { label: 'Permanent', hours: null },
];

export default function BanDialog({ userId, name, reason: startReason = '', onClose, onDone }: {
  userId: string; name: string; reason?: string; onClose: () => void; onDone?: () => void;
}) {
  const [hours, setHours] = useState<number | null>(24);
  const [reason, setReason] = useState(startReason);
  const { busy, run } = useAction();

  const ban = async () => {
    if (await run(() => adminApi.banUser(userId, hours, reason), `${name} is banned`)) {
      onClose();
      onDone?.();
    }
  };

  return (
    <Dialog
      title={`Ban ${name}`}
      onClose={onClose}
      footer={(
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={busy} onClick={ban}>Ban</Button>
        </>
      )}
    >
      <div className="space-y-5">
        <fieldset>
          <legend className="text-sm text-soft mb-2">How long?</legend>
          <div className="flex flex-wrap gap-2">
            {LENGTHS.map((l) => (
              <Button key={l.label} aria-pressed={hours === l.hours} variant={hours === l.hours ? 'primary' : 'plain'} onClick={() => setHours(l.hours)}>
                {l.label}
              </Button>
            ))}
          </div>
        </fieldset>
        <Field label="Reason (only you see this, in the audit log)">
          <input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputClass} />
        </Field>
        <p className="text-sm text-soft">
          The user is disconnected at once and told how long the ban lasts. Open reports about this user are closed.
        </p>
      </div>
    </Dialog>
  );
}
