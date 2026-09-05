import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TEST_PASSWORD } from '../helpers/appFactory.js';
import {
  collectEvents,
  connectAuthedSocket,
  jsonFetch,
  registerOnServer,
  startJourneyServer,
  waitForEvent,
  type JourneyServer,
} from '../helpers/journeyServer.js';
import { createMobileClient } from '../helpers/mobileClient.js';
import { env } from '../../server/config/env.js';

interface MatchFound {
  roomId: string;
  chatId: string;
  mode: 'p2p' | 'ai_test';
  peer: { id: string; name: string };
}

describe('E2E journeys — auth → match → chat → wallet', () => {
  let server: JourneyServer;

  beforeEach(async () => {
    server = await startJourneyServer();
  });

  afterEach(async () => {
    await server.close();
  });

  it('registers, logs in, and keeps profile state in sync after PATCH', async () => {
    const client = createMobileClient(server.url);
    const created = await client.register({
      fullName: 'Journey Alice',
      age: 26,
      gender: 'Female',
      interests: ['Music'],
      password: TEST_PASSWORD,
    });
    expect(created.fullName).toBe('Journey Alice');
    expect(created.userId).toMatch(/^TN-/);

    const loggedIn = await client.login('Journey Alice', TEST_PASSWORD);
    expect(loggedIn.id).toBe(created.id);

    const me = await client.fetchMe();
    expect(me?.fullName).toBe('Journey Alice');

    await expect(
      client.updateProfile({
        displayName: 'Alice Night',
        interests: ['Travel', 'Art'],
        age: 27,
      }),
    ).rejects.toThrow(/60 days/i);

    const updated = await client.updateProfile({
      displayName: 'Journey Alice',
      interests: ['Travel', 'Art'],
      age: 27,
    });
    expect(updated.fullName).toBe('Journey Alice');
    expect(updated.age).toBe(27);
    expect(updated.interests).toEqual(['Travel', 'Art']);

    const after = await client.fetchMe();
    expect(after?.age).toBe(27);
    expect(after?.interests).toEqual(['Travel', 'Art']);
  });

  it('rejects a bad login then succeeds on retry with the same account', async () => {
    const client = createMobileClient(server.url);
    await client.register({
      fullName: 'Retry User',
      age: 24,
      gender: 'Male',
      interests: ['Gaming'],
      password: TEST_PASSWORD,
    });

    await expect(client.login('Retry User', 'WrongPass1')).rejects.toMatchObject({ status: 401 });

    const ok = await client.login('Retry User', TEST_PASSWORD);
    expect(ok.fullName).toBe('Retry User');
    expect(await client.fetchMe()).toMatchObject({ fullName: 'Retry User' });
  });

  it('matches two connected sockets, delivers messages, and locks Safe Zone', async () => {
    const a = await registerOnServer(server.url, 'Socket Ada');
    const b = await registerOnServer(server.url, 'Socket Ben');

    const sockA = await connectAuthedSocket(server.url, a.token);
    const sockB = await connectAuthedSocket(server.url, b.token);

    const matchA = waitForEvent<MatchFound>(sockA, 'match_found', 5000);
    const matchB = waitForEvent<MatchFound>(sockB, 'match_found', 5000);
    sockA.emit('join_queue');
    sockB.emit('join_queue');

    const [foundA, foundB] = await Promise.all([matchA, matchB]);
    expect(foundA.mode).toBe('p2p');
    expect(foundA.roomId).toBe(foundB.roomId);
    expect(foundA.peer.id).toBe(b.user.id);
    expect(foundB.peer.id).toBe(a.user.id);

    const historyA = waitForEvent<{ messages: unknown[] }>(sockA, 'chat_history');
    const historyB = waitForEvent<{ messages: unknown[] }>(sockB, 'chat_history');
    sockA.emit('join_room', { roomId: foundA.roomId });
    sockB.emit('join_room', { roomId: foundB.roomId });
    await Promise.all([historyA, historyB]);

    const ack = waitForEvent<{ text: string; sender: string }>(sockA, 'message_ack');
    const incoming = waitForEvent<{ text: string; sender: string }>(sockB, 'new_message');
    sockA.emit('send_message', { roomId: foundA.roomId, text: 'Hello from Ada', clientTempId: 't1' });
    const [acked, peerMsg] = await Promise.all([ack, incoming]);
    expect(acked.text).toBe('Hello from Ada');
    expect(peerMsg.sender).toBe('matched');
    expect(peerMsg.text).toBe('Hello from Ada');

    const waiting = waitForEvent<{ message: string }>(sockA, 'continue_waiting');
    const peerAsk = waitForEvent<{ message: string }>(sockB, 'peer_continue_request');
    sockA.emit('decision', { roomId: foundA.roomId, decision: 'agree' });
    await Promise.all([waiting, peerAsk]);

    const lockedA = waitForEvent<{ text: string }>(sockA, 'session_locked');
    const lockedB = waitForEvent<{ text: string }>(sockB, 'session_locked');
    sockB.emit('decision', { roomId: foundB.roomId, decision: 'agree' });
    const [la, lb] = await Promise.all([lockedA, lockedB]);
    expect(la.text).toMatch(/Safe Zone/i);
    expect(lb.text).toMatch(/Safe Zone/i);

    sockA.close();
    sockB.close();
  });

  it('blocks digit messages and surfaces error_message to the sender', async () => {
    const a = await registerOnServer(server.url, 'Digit Ada');
    const b = await registerOnServer(server.url, 'Digit Ben');
    const sockA = await connectAuthedSocket(server.url, a.token);
    const sockB = await connectAuthedSocket(server.url, b.token);
    const matchA = waitForEvent<MatchFound>(sockA, 'match_found');
    sockA.emit('join_queue');
    sockB.emit('join_queue');
    const found = await matchA;
    sockA.emit('join_room', { roomId: found.roomId });
    sockB.emit('join_room', { roomId: found.roomId });
    await waitForEvent(sockA, 'chat_history');

    const err = waitForEvent<{ error: string; clientTempId?: string }>(sockA, 'error_message');
    sockA.emit('send_message', { roomId: found.roomId, text: 'Call me 03001234567', clientTempId: 'bad1' });
    const blocked = await err;
    expect(blocked.error).toMatch(/digit/i);
    expect(blocked.clientTempId).toBe('bad1');

    sockA.close();
    sockB.close();
  });

  it('skips a chat, wipes the session, and returns both users to explore-ready state', async () => {
    const a = await registerOnServer(server.url, 'Skip Ada');
    const b = await registerOnServer(server.url, 'Skip Ben');
    const sockA = await connectAuthedSocket(server.url, a.token);
    const sockB = await connectAuthedSocket(server.url, b.token);
    const matchA = waitForEvent<MatchFound>(sockA, 'match_found');
    sockA.emit('join_queue');
    sockB.emit('join_queue');
    const found = await matchA;
    sockA.emit('join_room', { roomId: found.roomId });
    sockB.emit('join_room', { roomId: found.roomId });
    await Promise.all([waitForEvent(sockA, 'chat_history'), waitForEvent(sockB, 'chat_history')]);

    const wipeA = waitForEvent<{ reason: string }>(sockA, 'session_wiped');
    const wipeB = waitForEvent<{ reason: string }>(sockB, 'session_wiped');
    sockA.emit('decision', { roomId: found.roomId, decision: 'skip' });
    const [wa, wb] = await Promise.all([wipeA, wipeB]);
    expect(wa.reason).toBe('skip');
    expect(wb.reason).toBe('skip');

    const gone = await jsonFetch(server.url, 'GET', `/api/match/user-status/${b.user.id}`, { token: a.token });
    expect(gone.status).toBe(200);

    sockA.close();
    sockB.close();
  });

  it('cancels HTTP queue so a later searcher is not paired with the cancelled user', async () => {
    const waiting = await registerOnServer(server.url, 'Cancel Wait');
    const later = await registerOnServer(server.url, 'Cancel Later');
    const client = createMobileClient(server.url);
    await client.login('Cancel Later', TEST_PASSWORD);

    await jsonFetch(server.url, 'POST', '/api/match/join', {
      token: waiting.token,
      body: { socketId: 'http-poll' },
    });
    await jsonFetch(server.url, 'POST', '/api/match/cancel', { token: waiting.token, body: {} });

    const res = await client.joinQueue();
    expect(res.status === 'waiting' || res.mode === 'ai_test').toBe(true);
    if ('peer' in res) {
      expect((res.peer as { id: string }).id).not.toBe(waiting.user.id);
    }
  });

  it('HTTP /join pairing notifies the waiting socket and starts the countdown', async () => {
    const waiter = await registerOnServer(server.url, 'Http Waiter');
    const joiner = await registerOnServer(server.url, 'Http Joiner');
    const sockWait = await connectAuthedSocket(server.url, waiter.token);
    sockWait.emit('join_queue');
    await waitForEvent(sockWait, 'queue_waiting');

    const matchEvent = waitForEvent<MatchFound>(sockWait, 'match_found', 5000);
    const httpMatch = await jsonFetch<MatchFound>(server.url, 'POST', '/api/match/join', {
      token: joiner.token,
      body: { socketId: 'http-joiner' },
    });
    expect(httpMatch.status).toBe(200);
    expect(httpMatch.body.mode).toBe('p2p');

    const fromSocket = await matchEvent;
    expect(fromSocket.roomId).toBe(httpMatch.body.roomId);

    const ticks = collectEvents<{ secondsLeft: number }>(sockWait, 'timer_tick', 2, 3500);
    sockWait.emit('join_room', { roomId: fromSocket.roomId });
    const series = await ticks;
    expect(series[0].secondsLeft).toBeGreaterThan(series[series.length - 1].secondsLeft);

    sockWait.close();
  });

  it('times out an unlocked chat and wipes the session', async () => {
    const previous = env.matchWindowSeconds;
    env.matchWindowSeconds = 2;
    try {
      const a = await registerOnServer(server.url, 'Timeout Ada');
      const b = await registerOnServer(server.url, 'Timeout Ben');
      const sockA = await connectAuthedSocket(server.url, a.token);
      const sockB = await connectAuthedSocket(server.url, b.token);
      const matchA = waitForEvent<MatchFound>(sockA, 'match_found');
      sockA.emit('join_queue');
      sockB.emit('join_queue');
      const found = await matchA;
      sockA.emit('join_room', { roomId: found.roomId });
      sockB.emit('join_room', { roomId: found.roomId });
      await Promise.all([waitForEvent(sockA, 'chat_history'), waitForEvent(sockB, 'chat_history')]);

      const wipe = await waitForEvent<{ reason: string }>(sockA, 'session_wiped', 5000);
      expect(wipe.reason).toBe('timeout');
      sockA.close();
      sockB.close();
    } finally {
      env.matchWindowSeconds = previous;
    }
  });

  it('propagates a gift through chat + coin balances on both sides', async () => {
    const sender = await registerOnServer(server.url, 'Gift Ada');
    const receiver = await registerOnServer(server.url, 'Gift Ben');
    await jsonFetch(server.url, 'POST', '/api/coins/unlock-welcome', { token: sender.token, body: {} });
    await jsonFetch(server.url, 'POST', '/api/coins/claim-welcome', { token: sender.token, body: {} });

    const sockA = await connectAuthedSocket(server.url, sender.token);
    const sockB = await connectAuthedSocket(server.url, receiver.token);
    const matchA = waitForEvent<MatchFound>(sockA, 'match_found');
    sockA.emit('join_queue');
    sockB.emit('join_queue');
    const found = await matchA;
    sockA.emit('join_room', { roomId: found.roomId });
    sockB.emit('join_room', { roomId: found.roomId });
    await Promise.all([waitForEvent(sockA, 'chat_history'), waitForEvent(sockB, 'chat_history')]);

    const giftAck = waitForEvent<{ amount: number; balance: number }>(sockA, 'gift_sent');
    const coinsUp = waitForEvent<{ balance: number }>(sockB, 'coins_updated');
    sockA.emit('send_gift', { roomId: found.roomId, amount: 50 });
    const [gift, recv] = await Promise.all([giftAck, coinsUp]);
    expect(gift.amount).toBe(50);
    expect(gift.balance).toBe(950);
    expect(recv.balance).toBe(50);

    const senderWallet = await jsonFetch<{ balance: number }>(server.url, 'GET', '/api/coins/balance', {
      token: sender.token,
    });
    const recvWallet = await jsonFetch<{ balance: number }>(server.url, 'GET', '/api/coins/balance', {
      token: receiver.token,
    });
    expect(senderWallet.body.balance).toBe(950);
    expect(recvWallet.body.balance).toBe(50);

    sockA.close();
    sockB.close();
  });

  it('marks the peer offline when their socket disconnects', async () => {
    const a = await registerOnServer(server.url, 'Offline Ada');
    const b = await registerOnServer(server.url, 'Offline Ben');
    const sockA = await connectAuthedSocket(server.url, a.token);
    const sockB = await connectAuthedSocket(server.url, b.token);
    const matchA = waitForEvent<MatchFound>(sockA, 'match_found');
    sockA.emit('join_queue');
    sockB.emit('join_queue');
    const found = await matchA;
    sockA.emit('join_room', { roomId: found.roomId });
    sockB.emit('join_room', { roomId: found.roomId });
    await Promise.all([waitForEvent(sockA, 'chat_history'), waitForEvent(sockB, 'chat_history')]);

    const peerOff = waitForEvent<{ userId: string; online: boolean }>(sockA, 'peer_status');
    sockB.close();
    const status = await peerOff;
    expect(status.online).toBe(false);
    expect(status.userId).toBe(b.user.id);
    sockA.close();
  });

  it('leaves the queue from the socket so HTTP join no longer pairs that user', async () => {
    const a = await registerOnServer(server.url, 'Leave Ada');
    const b = await registerOnServer(server.url, 'Leave Ben');
    const sockA = await connectAuthedSocket(server.url, a.token);
    sockA.emit('join_queue');
    await waitForEvent(sockA, 'queue_waiting');
    sockA.emit('leave_queue');
    await new Promise((r) => setTimeout(r, 50));

    const res = await jsonFetch<{ status?: string; mode?: string; peer?: { id: string } }>(
      server.url,
      'POST',
      '/api/match/join',
      { token: b.token, body: { socketId: 'b-http' } },
    );
    expect(res.status).toBe(200);
    if (res.body.mode === 'p2p') {
      expect(res.body.peer?.id).not.toBe(a.user.id);
    } else {
      expect(res.body.status).toBe('waiting');
    }
    sockA.close();
  });
});
