import React, { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import logo from '../../../TalkieNest-Logo.svg';
import { ApiError, checkAdminKey, setStoredAdminKey } from '../api';
import { errorText } from '../format';
import { Button, Field, inputClass } from './ui';

export default function AdminLogin({ notice, onLogin }: { notice: string; onLogin: () => void }) {
  const [key, setKey] = useState('');
  const [error, setError] = useState(notice);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await checkAdminKey(key.trim());
      setStoredAdminKey(key.trim());
      onLogin();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401
        ? 'This key is not correct. It is the ADMIN_KEY of the server.'
        : errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-ink text-gray-100 flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm bg-panel border border-line/60 rounded-2xl p-6 space-y-5">
        <div className="text-center">
          <img src={logo} alt="" className="size-16 mx-auto rounded-2xl object-cover" />
          <h1 className="mt-4 text-2xl font-bold font-display">TalkieNest admin</h1>
        </div>
        <Field label="Admin key">
          <input
            type="password"
            autoComplete="current-password"
            autoFocus
            required
            value={key}
            onChange={(e) => setKey(e.target.value)}
            className={inputClass}
          />
        </Field>
        {error && (
          <p role="alert" className="flex items-start gap-2 text-sm text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" />{error}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={busy || !key.trim()} className="w-full">
          {busy ? 'Checking…' : 'Sign in'}
        </Button>
        <p className="text-xs text-soft text-center">You are signed out after 30 minutes without activity.</p>
      </form>
    </div>
  );
}
