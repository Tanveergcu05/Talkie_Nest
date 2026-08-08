import React from 'react';
import { Users, Wifi, MessageSquare, Flag, AlertTriangle, MessagesSquare, ShieldCheck } from 'lucide-react';
import { StatCard } from '../components/AdminLayout';
import type { AdminStats } from '../types';

export default function DashboardPage({ stats }: { stats: AdminStats | null }) {
  if (!stats) return <p className="text-gray-500">Loading stats...</p>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard label="Total Users" value={stats.totalUsers} />
        <StatCard label="Online Now" value={stats.onlineUsers} color="text-emerald-400" />
        <StatCard label="Active Chats" value={stats.activeChats} color="text-blue-400" />
        <StatCard label="Flagged Users" value={stats.flaggedUsers} color="text-red-400" />
        <StatCard label="Total Reports" value={stats.totalReports} color="text-amber-400" />
        <StatCard label="Pending Verifications" value={stats.pendingVerifications ?? 0} color="text-amber-300" />
        <StatCard label="Total Messages" value={stats.totalMessages} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#161922] border border-white/5 rounded-xl p-5">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Users size={18} className="text-[#ff6040]" /> Platform Overview
          </h3>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">Online rate</span>
              <span>{stats.totalUsers ? Math.round((stats.onlineUsers / stats.totalUsers) * 100) : 0}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Flag rate</span>
              <span className="text-red-400">
                {stats.totalUsers ? Math.round((stats.flaggedUsers / stats.totalUsers) * 100) : 0}%
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Reports per user</span>
              <span>{stats.totalUsers ? (stats.totalReports / stats.totalUsers).toFixed(2) : '0'}</span>
            </div>
          </div>
        </div>

        <div className="bg-[#161922] border border-white/5 rounded-xl p-5">
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-400" /> Quick Actions
          </h3>
          <div className="grid grid-cols-2 gap-2 text-sm">
            {[
              { icon: Flag, label: 'Review Reports', hint: `${stats.totalReports} total` },
              { icon: ShieldCheck, label: 'Pending Verifications', hint: `${stats.pendingVerifications ?? 0} awaiting admin` },
              { icon: Wifi, label: 'Monitor Online', hint: `${stats.onlineUsers} users` },
              { icon: MessageSquare, label: 'Active Chats', hint: `${stats.activeChats} rooms` },
              { icon: MessagesSquare, label: 'Messages', hint: `${stats.totalMessages} total` },
            ].map(({ icon: Icon, label, hint }) => (
              <div key={label} className="bg-[#0f1117] rounded-lg p-3 border border-white/5">
                <Icon size={16} className="text-gray-500 mb-1" />
                <p className="font-medium">{label}</p>
                <p className="text-xs text-gray-600">{hint}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
