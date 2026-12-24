import React, { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { adminApi } from '../api';
import { useLoad } from '../context';
import { formatDate, timeAgo } from '../format';
import type { AdminUserChat } from '../types';
import { Avatar, Badge, Button, Loader, Media } from './ui';

function Messages({ chat, userId, onBack }: { chat: AdminUserChat; userId: string; onBack: () => void }) {
  const messages = useLoad(chat.id, () => adminApi.getChatMessages(chat.id));
  return (
    <div className="space-y-4">
      <Button onClick={onBack}><ArrowLeft size={16} /> All chats</Button>
      <Loader of={messages}>
        {(list) => (
          <ul className="space-y-3">
            {list.length === 0 && <li className="text-soft text-sm">No messages.</li>}
            {list.map((m) => {
              const mine = m.senderId === userId;
              return (
                <li key={m.id} className={`max-w-[85%] w-fit ${mine ? 'ml-auto' : ''}`}>
                  <p className={`text-xs text-soft mb-1 ${mine ? 'text-right' : ''}`}>
                    {m.senderDisplayName ?? (chat.mode === 'ai_test' ? 'Bot' : 'Deleted account')} · {formatDate(m.createdAt)}
                  </p>
                  <div className={`rounded-2xl px-3.5 py-2 text-sm break-words ${mine ? 'bg-brand/20' : 'bg-raised'}`}>
                    {m.contentType === 'text' ? m.body : <Media type={m.contentType} src={m.body} />}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Loader>
    </div>
  );
}

/** The chats of one user. Private, so a chat opens only when the admin picks it. */
export default function ChatViewer({ userId, reporterId }: { userId: string; reporterId?: string | null }) {
  const chats = useLoad(userId, () => adminApi.getUserChats(userId));
  const [open, setOpen] = useState<AdminUserChat | null>(null);
  if (open) return <Messages chat={open} userId={userId} onBack={() => setOpen(null)} />;
  return (
    <Loader of={chats}>
      {(list) => (list.length === 0 ? <p className="text-sm text-soft">No chats. Chats that end without Continue are erased.</p> : (
        <>
          <p className="text-xs text-soft mb-2">These chats are private. Opening one is written to the audit log.</p>
          <ul className="divide-y divide-line/40">
            {[...list].sort((a, b) => Number(b.peerId === reporterId) - Number(a.peerId === reporterId)).map((c) => {
              const name = c.peerDisplayName ?? c.peerDisplayId ?? 'Deleted account';
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setOpen(c)} className="w-full flex items-center gap-3 py-3 text-left hover:bg-raised/50 rounded-lg px-2">
                    <Avatar name={name} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{name}</span>
                      <span className="block text-xs text-soft">
                        {c.messageCount} messages{c.lastMessageAt ? ` · ${timeAgo(c.lastMessageAt)}` : ''}
                      </span>
                    </span>
                    {reporterId && c.peerId === reporterId && <Badge color="yellow">Reporter</Badge>}
                    {c.isLocked && <Badge color="green">Saved</Badge>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ))}
    </Loader>
  );
}
