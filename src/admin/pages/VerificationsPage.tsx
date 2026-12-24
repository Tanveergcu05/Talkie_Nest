import React, { useState } from 'react';
import { adminApi } from '../api';
import { Badge, Button, ConfirmDialog, DataTable, Dialog, Loader, Panel, Tabs, UserLink } from '../components/ui';
import { useAction, useLoad } from '../context';
import type { AdminUser } from '../types';

const isWaiting = (u: AdminUser) => !u.isVerified && u.verificationStatus !== 'approved' && u.verificationStatus !== 'rejected';

function StatusBadge({ user }: { user: AdminUser }) {
  if (user.isVerified) return <Badge color="green">Approved</Badge>;
  return isWaiting(user) ? <Badge color="yellow">Waiting</Badge> : <Badge color="red">Rejected</Badge>;
}

function DocsPanel({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const docs = useLoad(user.id, () => adminApi.getVerificationDocs(user.id));
  const { busy, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const finish = (change: () => Promise<unknown>, done: string) => {
    void run(change, done).then((ok) => { if (ok) onClose(); });
  };
  const pictures = docs.data && [
    { label: 'Selfie', src: docs.data.selfieDataUrl },
    { label: 'ID card, front', src: docs.data.idCardDataUrl },
    { label: 'ID card, back', src: docs.data.idCardBackDataUrl },
  ].filter((p) => p.src);

  return (
    <Dialog
      side
      title="Check documents"
      onClose={onClose}
      footer={(
        <>
          <Button disabled={busy} onClick={() => setRejecting(true)}>Reject</Button>
          <Button variant="primary" disabled={busy || !pictures?.length} onClick={() => finish(() => adminApi.verifyUser(user.id), `${user.displayName} is verified`)}>
            Give verified badge
          </Button>
        </>
      )}
    >
      <div className="space-y-5">
        <UserLink id={user.id} name={user.displayName} displayId={user.userId} />
        <p className="text-sm text-soft">
          Profile says {user.gender ?? 'no gender'}, {user.age ?? '?'} years. Check that the face on the selfie and the card is the
          same person, and that the age fits. The pictures are deleted after your decision.
        </p>
        <Loader of={docs}>
          {(d) => (
            <div className="space-y-5">
              <p className="text-sm"><span className="text-soft">Phone number:</span> {d.phone ?? 'Not given'}</p>
              {pictures?.length === 0 && <p className="text-sm text-soft">No pictures were sent.</p>}
              {pictures?.map((p) => (
                <figure key={p.label}>
                  <figcaption className="text-sm text-soft mb-2">{p.label}</figcaption>
                  <img src={p.src!} alt={p.label} className="max-h-96 rounded-lg border border-line" />
                </figure>
              ))}
            </div>
          )}
        </Loader>
      </div>
      {rejecting && (
        <ConfirmDialog
          title="Reject this request?"
          message="The user is told that it was not approved and can send documents again."
          confirmLabel="Reject"
          danger
          busy={busy}
          onClose={() => setRejecting(false)}
          onConfirm={() => finish(() => adminApi.rejectVerification(user.id), 'Request rejected')}
        />
      )}
    </Dialog>
  );
}

export default function VerificationsPage() {
  const [tab, setTab] = useState<'waiting' | 'done'>('waiting');
  const [checking, setChecking] = useState<AdminUser | null>(null);
  const users = useLoad('verifications', adminApi.getVerifications);
  const waiting = users.data?.filter(isWaiting) ?? [];

  return (
    <div className="space-y-4">
      <Tabs
        value={tab}
        onChange={setTab}
        items={[{ id: 'waiting', label: 'Waiting', count: waiting.length }, { id: 'done', label: 'Decided' }]}
      />
      <Panel>
        <Loader of={users}>
          {(all) => (
            <DataTable
              rows={tab === 'waiting' ? waiting : all.filter((u) => !isWaiting(u))}
              empty={tab === 'waiting' ? 'Nobody is waiting. All done.' : 'Nothing decided yet'}
              columns={[
                { header: 'User', cell: (u) => <UserLink id={u.id} name={u.displayName} displayId={u.userId} /> },
                { header: 'Phone number', cell: (u) => <span className="text-soft">{u.verificationPhone ?? 'Not given'}</span> },
                { header: 'Status', cell: (u) => <StatusBadge user={u} /> },
                ...(tab === 'waiting' ? [{
                  header: '',
                  cell: (u: AdminUser) => <Button variant="primary" onClick={() => setChecking(u)} className="w-full md:w-auto">Check</Button>,
                  className: 'md:text-right',
                }] : []),
              ]}
            />
          )}
        </Loader>
      </Panel>
      {checking && <DocsPanel user={checking} onClose={() => setChecking(null)} />}
    </div>
  );
}
