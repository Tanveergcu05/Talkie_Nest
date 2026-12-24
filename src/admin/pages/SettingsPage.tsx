import React, { useState } from 'react';
import { adminApi } from '../api';
import { Badge, Button, Card, ConfirmDialog, Field, inputClass, Loader } from '../components/ui';
import { useAction, useLoad } from '../context';
import { formatNumber } from '../format';
import type { AdminAppConfig, AdminAppSettings } from '../types';

function UpdateForm({ saved }: { saved: AdminAppSettings }) {
  const [form, setForm] = useState(saved);
  const [force, setForce] = useState(!!saved.minAppVersion);
  const [asking, setAsking] = useState(false);
  const { busy, run } = useAction();

  const next = { ...form, minAppVersion: force ? form.minAppVersion.trim() : '' };
  const changed = (Object.keys(saved) as (keyof AdminAppSettings)[]).some((k) => next[k] !== saved[k]);
  const input = (key: keyof AdminAppSettings, placeholder = '') => (
    <input value={form[key]} placeholder={placeholder} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={inputClass} />
  );
  const save = async () => {
    await run(() => adminApi.updateAppConfig(next), 'Settings saved');
    setAsking(false);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Only a new block needs a second look.
        if (next.minAppVersion && next.minAppVersion !== saved.minAppVersion) setAsking(true);
        else void save();
      }}
    >
      <label className="flex items-center justify-between gap-4 bg-ink rounded-lg px-4 py-3 cursor-pointer">
        <span>
          <span className="block text-sm font-medium">Old versions must update</span>
          <span className="block text-xs text-soft mt-0.5">When this is on, older apps show only an update button.</span>
        </span>
        <input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} className="size-5 accent-brand" />
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        {force && <Field label="Oldest version that still works">{input('minAppVersion', '1.0.1')}</Field>}
        <Field label="Newest version in the store">{input('latestAppVersion', '1.0.1')}</Field>
      </div>
      <Field label="Message on the update screen">
        <textarea rows={3} maxLength={500} value={form.forceUpdateMessage} onChange={(e) => setForm({ ...form, forceUpdateMessage: e.target.value })} className={inputClass} />
      </Field>
      <Field label="Play Store link">{input('androidStoreUrl')}</Field>
      <Field label="App Store link">{input('iosStoreUrl')}</Field>
      <Button type="submit" variant="primary" disabled={busy || !changed || (force && !next.minAppVersion)}>Save</Button>
      {asking && (
        <ConfirmDialog
          title="Block old versions?"
          message={`Everyone with a version older than ${next.minAppVersion} cannot use the app until they update. Do this only when the new version is already in the store.`}
          confirmLabel="Block old versions"
          danger
          busy={busy}
          onClose={() => setAsking(false)}
          onConfirm={() => void save()}
        />
      )}
    </form>
  );
}

function Status({ config }: { config: AdminAppConfig }) {
  return (
    <dl className="text-sm divide-y divide-line/40">
      <div className="flex justify-between py-2.5">
        <dt className="text-soft">SMS codes are sent by</dt><dd>{config.otpProvider}</dd>
      </div>
      <div className="flex justify-between py-2.5">
        <dt className="text-soft">Firebase</dt>
        <dd>{config.firebaseReady ? <Badge color="green">Ready</Badge> : <Badge color="yellow">Not set up</Badge>}</dd>
      </div>
    </dl>
  );
}

export default function SettingsPage() {
  const config = useLoad('settings', adminApi.getAppConfig);
  return (
    <Loader of={config}>
      {(c) => (
        <div className="grid lg:grid-cols-[3fr_2fr] gap-4 items-start">
          <Card title="App updates"><UpdateForm key={JSON.stringify(c.settings)} saved={c.settings} /></Card>
          <div className="space-y-4">
            <Card title="Server"><Status config={c} /></Card>
            <Card title="Coin packs">
              <ul className="text-sm divide-y divide-line/40">
                {c.coinProducts.map((p) => (
                  <li key={p.productId} className="flex justify-between gap-3 py-2.5">
                    <span>{formatNumber(p.coins)} coins<span className="block text-xs text-soft font-mono">{p.productId}</span></span>
                    <span>{p.fallbackPrice}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-soft">Real prices are set in the Play Console and App Store Connect.</p>
            </Card>
          </div>
        </div>
      )}
    </Loader>
  );
}
