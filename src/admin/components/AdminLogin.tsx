import React, { useState } from 'react';
import { Shield, KeyRound, AlertCircle } from 'lucide-react';
import { verifyAdminKey, setStoredAdminKey } from '../api';

interface AdminLoginProps {
  onLogin: (key: string) => void;
}

export default function AdminLogin({ onLogin }: AdminLoginProps) {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim()) {
      setError('Enter your admin key');
      return;
    }
    setLoading(true);
    setError('');
    const valid = await verifyAdminKey(key.trim());
    setLoading(false);
    if (!valid) {
      setError('Invalid admin key. Check ADMIN_KEY in your .env file.');
      return;
    }
    setStoredAdminKey(key.trim());
    onLogin(key.trim());
  };

  return (
    <div className="min-h-screen bg-[#0f1117] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#ff6040]/15 mb-4">
            <Shield className="text-[#ff6040]" size={32} />
          </div>
          <h1 className="text-2xl font-bold font-display text-white">
            TalkieNest <span className="text-[#ff6040]">Admin</span>
          </h1>
          <p className="text-gray-500 mt-2 text-sm">Enter your admin key to access the dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-[#161922] border border-white/5 rounded-2xl p-6 space-y-4">
          <div>
            <label htmlFor="admin-key" className="block text-sm text-gray-400 mb-1.5">Admin Key</label>
            <div className="relative">
              <KeyRound size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" aria-hidden="true" />
              <input
                id="admin-key"
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="X-Admin-Key value"
                aria-invalid={!!error}
                aria-describedby={error ? "admin-key-error" : undefined}
                className="w-full bg-[#0f1117] border border-white/10 rounded-lg pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-[#ff6040]/50"
                autoFocus
              />
            </div>
          </div>

          {error && (
            <div id="admin-key-error" role="alert" className="flex items-center gap-2 text-red-400 text-sm bg-red-500/10 rounded-lg px-3 py-2">
              <AlertCircle size={16} />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-[#ff6040] to-[#ff4060] text-white font-medium text-sm hover:opacity-90 disabled:opacity-50"
          >
            {loading ? 'Verifying...' : 'Sign In'}
          </button>

          <p className="text-xs text-gray-600 text-center">
            Dev default: <code className="text-gray-500">talkienest-admin-dev</code>
          </p>
        </form>
      </div>
    </div>
  );
}
