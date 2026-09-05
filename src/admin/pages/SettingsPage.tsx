import React, { useEffect, useState } from 'react';
import { Save, Shield, Smartphone } from 'lucide-react';
import { adminApi } from '../api';
import type { AdminAppConfig } from '../types';

interface SettingsPageProps {
  adminKey: string;
}

export default function SettingsPage({ adminKey }: SettingsPageProps) {
  const [config, setConfig] = useState<AdminAppConfig | null>(null);
  const [forceEnabled, setForceEnabled] = useState(false);
  const [minAppVersion, setMinAppVersion] = useState('');
  const [latestAppVersion, setLatestAppVersion] = useState('');
  const [forceUpdateMessage, setForceUpdateMessage] = useState('');
  const [androidStoreUrl, setAndroidStoreUrl] = useState('');
  const [iosStoreUrl, setIosStoreUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await adminApi.getAppConfig(adminKey);
      setConfig(data);
      const min = data.settings.minAppVersion || '';
      setForceEnabled(!!min);
      setMinAppVersion(min);
      setLatestAppVersion(data.settings.latestAppVersion || '');
      setForceUpdateMessage(data.settings.forceUpdateMessage || '');
      setAndroidStoreUrl(data.settings.androidStoreUrl || '');
      setIosStoreUrl(data.settings.iosStoreUrl || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminKey]);

  const save = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const min = forceEnabled ? minAppVersion.trim() : '';
      if (forceEnabled && !min) {
        setError('Minimum version required when force update is ON (e.g. 1.0.1)');
        setSaving(false);
        return;
      }
      const data = await adminApi.updateAppConfig(adminKey, {
        minAppVersion: min,
        latestAppVersion: latestAppVersion.trim() || min,
        forceUpdateMessage,
        androidStoreUrl,
        iosStoreUrl,
      });
      setConfig(data);
      setForceEnabled(!!data.settings.minAppVersion);
      setMinAppVersion(data.settings.minAppVersion || '');
      setMessage(
        data.settings.minAppVersion
          ? `Force update ON — apps below ${data.settings.minAppVersion} are blocked until they update`
          : 'Force update OFF — all app versions can open',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-gray-500">Loading settings…</p>;

  return (
    <div className="space-y-6 max-w-3xl">
      {message && (
        <div role="status" className="bg-emerald-500/10 text-emerald-400 text-sm px-4 py-2 rounded-lg flex justify-between">
          {message}
          <button type="button" onClick={() => setMessage('')} className="text-emerald-600">×</button>
        </div>
      )}
      {error && (
        <div role="alert" className="bg-red-500/10 text-red-400 text-sm px-4 py-2 rounded-lg">{error}</div>
      )}

      <div className="bg-[#161922] border border-white/5 rounded-xl p-5 space-y-4">
        <h3 className="font-semibold flex items-center gap-2">
          <Smartphone size={18} className="text-[#ff6040]" />
          Force update
        </h3>
        <p className="text-sm text-gray-500">
          Jab ON hoga, purani app wale users app use nahi kar sakenge — sirf Play Store /
          App Store update button dikhega. Back button bhi band.
        </p>

        <label className="flex items-center justify-between gap-3 bg-[#0f1117] border border-white/10 rounded-lg px-4 py-3 cursor-pointer">
          <div>
            <p className="text-sm font-medium">Force update enabled</p>
            <p className="text-xs text-gray-500 mt-0.5">
              {forceEnabled ? 'Older installs are blocked' : 'All versions can open the app'}
            </p>
          </div>
          <input
            type="checkbox"
            checked={forceEnabled}
            onChange={(e) => {
              const on = e.target.checked;
              setError('');
              setForceEnabled(on);
              if (on && !minAppVersion.trim()) {
                setMinAppVersion(latestAppVersion.trim() || '1.0.1');
              }
            }}
            className="h-5 w-5 accent-[#ff6040]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block text-sm">
            <span className="text-gray-400">Minimum version (required)</span>
            <input
              value={minAppVersion}
              onChange={(e) => {
                setError('');
                setMinAppVersion(e.target.value);
              }}
              placeholder="e.g. 1.0.1"
              disabled={!forceEnabled}
              className="mt-1 w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm disabled:opacity-40"
            />
            <span className="text-[11px] text-gray-600 mt-1 block">
              Example: store app is 1.0.1 → set 1.0.1 so 1.0.0 users must update
            </span>
          </label>
          <label className="block text-sm">
            <span className="text-gray-400">Latest version</span>
            <input
              value={latestAppVersion}
              onChange={(e) => setLatestAppVersion(e.target.value)}
              placeholder="e.g. 1.0.1"
              className="mt-1 w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="text-gray-400">Message</span>
          <textarea
            value={forceUpdateMessage}
            onChange={(e) => setForceUpdateMessage(e.target.value)}
            rows={3}
            className="mt-1 w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-400">Android store URL</span>
          <input
            value={androidStoreUrl}
            onChange={(e) => setAndroidStoreUrl(e.target.value)}
            className="mt-1 w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="text-gray-400">iOS store URL</span>
          <input
            value={iosStoreUrl}
            onChange={(e) => setIosStoreUrl(e.target.value)}
            className="mt-1 w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[#ff6040] hover:bg-[#ff7040] disabled:opacity-50"
        >
          <Save size={16} />
          {saving ? 'Saving…' : 'Save force-update settings'}
        </button>
      </div>

      <div className="bg-[#161922] border border-white/5 rounded-xl p-5 space-y-3">
        <h3 className="font-semibold flex items-center gap-2">
          <Shield size={18} className="text-emerald-400" />
          Auth & verification controls
        </h3>
        <p className="text-sm text-gray-500">
          Phone OTP only confirms a phone number. The verified badge is granted
          only after admin approval of ID documents — never automatically.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="bg-[#0f1117] rounded-lg p-3 border border-white/5">
            <p className="text-gray-500">OTP provider</p>
            <p className="font-medium mt-1">{config?.otpProvider || '—'}</p>
            <p className="text-xs text-gray-600 mt-1">Set via OTP_PROVIDER env</p>
          </div>
          <div className="bg-[#0f1117] rounded-lg p-3 border border-white/5">
            <p className="text-gray-500">Firebase Admin</p>
            <p className={`font-medium mt-1 ${config?.firebaseReady ? 'text-emerald-400' : 'text-amber-400'}`}>
              {config?.firebaseReady ? 'Ready' : 'Not configured'}
            </p>
          </div>
          <div className="bg-[#0f1117] rounded-lg p-3 border border-white/5">
            <p className="text-gray-500">Force update live</p>
            <p className={`font-medium mt-1 ${config?.forceUpdateEnabled ? 'text-emerald-400' : 'text-gray-400'}`}>
              {config?.forceUpdateEnabled ? `Yes (≥ ${config.minVersion})` : 'Off'}
            </p>
          </div>
          <div className="bg-[#0f1117] rounded-lg p-3 border border-white/5">
            <p className="text-gray-500">Verified badge</p>
            <p className="font-medium mt-1 text-emerald-400">Admin approval only</p>
          </div>
        </div>
      </div>

      {config?.coinProducts && config.coinProducts.length > 0 && (
        <div className="bg-[#161922] border border-white/5 rounded-xl p-5 space-y-3">
          <h3 className="font-semibold">Play IAP coin packs</h3>
          <p className="text-sm text-gray-500">Catalog used by the app (configure products in Play Console).</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 text-left border-b border-white/5">
                  <th className="py-2 pr-3 font-medium">Product ID</th>
                  <th className="py-2 pr-3 font-medium">Coins</th>
                  <th className="py-2 font-medium">Fallback price</th>
                </tr>
              </thead>
              <tbody>
                {config.coinProducts.map((p) => (
                  <tr key={p.productId} className="border-b border-white/5">
                    <td className="py-2 pr-3 font-mono text-xs">{p.productId}</td>
                    <td className="py-2 pr-3">{p.coins}</td>
                    <td className="py-2 text-gray-400">{p.fallbackPrice}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
