import React, { useEffect, useState } from 'react';
import { Ban, MessageSquare, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { labelForReportReason } from '../constants/reportReasons';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminChatMessage, AdminReport, AdminReportEvidence, AdminUserChat } from '../types';

interface ReportsPageProps {
  adminKey: string;
  reports: AdminReport[];
  onRefresh: () => void;
}

export default function ReportsPage({ adminKey, reports, onRefresh }: ReportsPageProps) {
  const [confirm, setConfirm] = useState<{ type: 'ban' | 'dismiss'; report: AdminReport } | null>(null);
  const [message, setMessage] = useState('');
  const [reviewReport, setReviewReport] = useState<AdminReport | null>(null);
  const [chats, setChats] = useState<AdminUserChat[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<AdminChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [evidence, setEvidence] = useState<AdminReportEvidence[] | null>(null);

  const runAction = async () => {
    if (!confirm) return;
    const { type, report } = confirm;
    setConfirm(null);
    try {
      if (type === 'ban') {
        await adminApi.banUserForReports(adminKey, report.reportedUserId);
        setMessage(`24h ban applied to ${report.reportedDisplayId || report.reportedUserId}`);
      } else {
        await adminApi.dismissReport(adminKey, report.id);
        setMessage('Report dismissed');
      }
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const removePhoto = async (report: AdminReport) => {
    try {
      await adminApi.removeProfilePhoto(adminKey, report.reportedUserId);
      setMessage('Profile photo removed');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not remove the photo');
    }
  };

  const formatDate = (d: string) => new Date(d).toLocaleString();

  useEffect(() => {
    if (!reviewReport) {
      setChats([]);
      setActiveChatId(null);
      setChatMessages([]);
      return;
    }
    let cancelled = false;
    setEvidence(null);
    adminApi.getReportEvidence(adminKey, reviewReport.id)
      .then((data) => { if (!cancelled) setEvidence(data.evidence); })
      .catch((err) => {
        if (!cancelled) setMessage(err instanceof Error ? err.message : 'Failed to load saved messages');
      });
    setChatsLoading(true);
    setActiveChatId(null);
    setChatMessages([]);

    adminApi.getUserChats(adminKey, reviewReport.reportedUserId)
      .then(async (data) => {
        if (cancelled) return;
        setChats(data.chats);
        // Prefer the report's chat, else chat with the reporter
        const preferred =
          (reviewReport.chatId && data.chats.find((c) => c.id === reviewReport.chatId))
          || data.chats.find((c) => c.peerId === reviewReport.reporterId)
          || data.chats[0];
        if (preferred) {
          setActiveChatId(preferred.id);
          setMessagesLoading(true);
          try {
            const msgs = await adminApi.getChatMessages(adminKey, preferred.id);
            if (!cancelled) setChatMessages(msgs.messages);
          } catch {
            if (!cancelled) setChatMessages([]);
          } finally {
            if (!cancelled) setMessagesLoading(false);
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setMessage(err instanceof Error ? err.message : 'Failed to load chats');
      })
      .finally(() => {
        if (!cancelled) setChatsLoading(false);
      });

    return () => { cancelled = true; };
  }, [adminKey, reviewReport]);

  const openChatMessages = async (chatId: string) => {
    setActiveChatId(chatId);
    setMessagesLoading(true);
    setChatMessages([]);
    try {
      const data = await adminApi.getChatMessages(adminKey, chatId);
      setChatMessages(data.messages);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Failed to load messages');
    } finally {
      setMessagesLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {message && (
        <div className="bg-emerald-500/10 text-emerald-400 text-sm px-4 py-2 rounded-lg flex justify-between">
          {message}
          <button onClick={() => setMessage('')} className="text-emerald-600">×</button>
        </div>
      )}

      <p className="text-sm text-gray-500">{reports.length} reports total</p>

      <TableWrap>
        {reports.length === 0 ? (
          <EmptyState message="No reports — all clear!" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">Reported User</th>
                <th className="px-4 py-3 font-medium">Reporter</th>
                <th className="px-4 py-3 font-medium">Reason</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs">{r.reportedDisplayId || r.reportedUserId.slice(0, 8)}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                    {r.reporterDisplayId || r.reporterId?.slice(0, 8) || 'TalkieNest server'}
                  </td>
                  <td className="px-4 py-3 max-w-xs truncate">
                    {r.reason
                      ? <Badge variant="blue">{labelForReportReason(r.reason)}</Badge>
                      : <Badge variant="gray">No reason</Badge>}
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        onClick={() => setReviewReport(r)}
                        className="p-1.5 rounded hover:bg-sky-500/10 text-sky-400"
                        title="View chats"
                      >
                        <MessageSquare size={16} />
                      </button>
                      <button
                        onClick={() => setConfirm({ type: 'ban', report: r })}
                        className="p-1.5 rounded hover:bg-red-500/10 text-red-400"
                        title="24h ban reported user"
                      >
                        <Ban size={16} />
                      </button>
                      <button
                        onClick={() => setConfirm({ type: 'dismiss', report: r })}
                        className="p-1.5 rounded hover:bg-white/10 text-gray-400"
                        title="Dismiss report"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.type === 'ban' ? 'Ban for 24 hours?' : 'Dismiss report?'}
        message={
          confirm?.type === 'ban'
            ? `Block ${confirm.report.reportedDisplayId} for 24 hours due to reports? They will see a restriction notification.`
            : 'Remove this report from the queue?'
        }
        danger={confirm?.type === 'ban'}
        onConfirm={runAction}
        onCancel={() => setConfirm(null)}
      />

      {reviewReport && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#1c1f2a] border border-white/10 rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-lg font-semibold">Review chats</h3>
                <p className="text-xs text-gray-500 mt-1">
                  Reported: <span className="font-mono text-gray-300">{reviewReport.reportedDisplayId}</span>
                  {' · '}
                  Reporter: <span className="font-mono text-gray-300">{reviewReport.reporterDisplayId}</span>
                </p>
                {reviewReport.reason && (
                  <p className="text-sm text-gray-400 mt-1">
                    Reason: {labelForReportReason(reviewReport.reason)}
                  </p>
                )}
              </div>
              <button onClick={() => setReviewReport(null)} className="px-3 py-1.5 rounded-lg text-sm bg-white/5">Close</button>
            </div>

            {evidence && evidence.length > 0 && (
              <div className="border border-amber-500/30 rounded-lg overflow-y-auto max-h-[30vh] p-3 mb-3 space-y-2">
                <p className="text-xs text-amber-400 font-medium">Saved when the report was made</p>
                {evidence.map((m, i) => (
                  <div key={i} className="text-xs">
                    <span className={m.sender === 'reported' ? 'text-red-300' : 'text-gray-400'}>
                      {m.sender === 'reported' ? 'Reported user' : 'Reporter'}
                    </span>
                    {' · '}
                    {formatDate(m.sentAt)}
                    {m.type === 'image' && m.body
                      ? <img src={m.body} alt="Reported photo" className="mt-1 max-h-60 rounded" />
                      : <p className="text-gray-300 break-words">{m.type === 'text' ? m.body : `[${m.type}]`}</p>}
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 flex-1 overflow-hidden">
              <div className="border border-white/10 rounded-lg overflow-y-auto max-h-[55vh]">
                {chatsLoading ? (
                  <p className="text-sm text-gray-500 p-3">Loading chats…</p>
                ) : chats.length === 0 ? (
                  <p className="text-sm text-gray-500 p-3">No chats found for reported user</p>
                ) : (
                  chats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { void openChatMessages(c.id); }}
                      className={`w-full text-left px-3 py-2.5 border-b border-white/5 hover:bg-white/[0.04] ${
                        activeChatId === c.id ? 'bg-[#ff6040]/10' : ''
                      }`}
                    >
                      <p className="text-sm font-medium truncate">
                        {c.peerDisplayName || c.peerDisplayId || 'Unknown peer'}
                        {c.peerId === reviewReport.reporterId ? (
                          <span className="ml-2 text-[10px] text-amber-400 font-bold">REPORTER</span>
                        ) : null}
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {c.messageCount} msgs · {c.mode}
                        {c.lastMessageAt ? ` · ${formatDate(c.lastMessageAt)}` : ''}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="border border-white/10 rounded-lg overflow-y-auto max-h-[55vh] p-3 bg-[#0f1117]">
                {!activeChatId ? (
                  <p className="text-sm text-gray-500">Select a chat to decide who is at fault</p>
                ) : messagesLoading ? (
                  <p className="text-sm text-gray-500">Loading messages…</p>
                ) : chatMessages.length === 0 ? (
                  <p className="text-sm text-gray-500">No messages</p>
                ) : (
                  <div className="space-y-2">
                    {chatMessages.map((m) => (
                      <div key={m.id} className="text-xs border-b border-white/5 pb-2">
                        <p className="text-gray-400">
                          <span className="text-gray-200 font-medium">
                            {m.senderDisplayName || m.senderDisplayId || 'System'}
                          </span>
                          {' · '}
                          {formatDate(m.createdAt)}
                        </p>
                        <p className="text-gray-300 mt-0.5 break-words">
                          {m.contentType === 'image' || m.contentType === 'video' || m.contentType === 'audio'
                            ? `[${m.contentType}]`
                            : m.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2 mt-4 justify-end">
              <button
                onClick={() => setConfirm({ type: 'dismiss', report: reviewReport })}
                className="px-3 py-2 rounded-lg text-sm bg-white/5"
              >
                Dismiss report
              </button>
              <button
                onClick={() => { void removePhoto(reviewReport); }}
                className="px-3 py-2 rounded-lg text-sm bg-white/5"
              >
                Remove profile photo
              </button>
              <button
                onClick={() => setConfirm({ type: 'ban', report: reviewReport })}
                className="px-3 py-2 rounded-lg text-sm bg-red-500/20 text-red-300 font-medium"
              >
                24h ban
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
