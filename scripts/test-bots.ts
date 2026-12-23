/**
 * Pretend users for testing the app alone. They sign up, search, chat and continue through the same
 * API as the phone app. They are not part of the server, and refuse every server except a test
 * server on this computer or this home network.
 *
 *   npm run test:bots -- http://127.0.0.1:3000
 *
 * GROQ_API_KEY (free at console.groq.com) gives real conversation. Without it they use fixed replies.
 */
import { randomBytes, randomInt } from 'crypto';
import fs from 'fs';
import { pathToFileURL } from 'url';
import { io, type Socket } from 'socket.io-client';
import { PERSONAS, type BotPersona } from '../server/data/personas.js';
import { simulatedReply } from '../server/services/aiFallbackService.js';
import { asksIfHuman } from '../server/utils/aiHonesty.js';

const NAMES = {
  Female: ['Ayesha', 'Hira', 'Zara', 'Sana', 'Laiba', 'Noor', 'Mariam', 'Iqra', 'Maham', 'Aleena', 'Fatima', 'Rabia', 'Kinza', 'Areeba', 'Mehak', 'Anum'],
  Male: ['Hamza', 'Bilal', 'Zain', 'Usman', 'Ahmed', 'Omar', 'Hassan', 'Danish', 'Fahad', 'Saad', 'Taimoor', 'Waleed', 'Shahzaib', 'Arslan', 'Junaid', 'Haris'],
};
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
/** Each model has its own free daily limit, so the next one takes over. */
const GROQ_MODELS = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'];
const PROBE_MS = 8_000;
const PROBE_STAY_MS = 1_200;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const pick = <T>(list: T[]): T => list[randomInt(list.length)];

/** A test server only: never the live one, and never an address on the internet. */
export async function requireTestServer(base: string): Promise<void> {
  const { hostname } = new URL(base);
  const local = hostname === 'localhost'
    || /^(127|10)\.\d+\.\d+\.\d+$|^192\.168\.\d+\.\d+$|^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(hostname);
  if (!local) throw new Error('Test bots only run against a server on this computer or this home network.');
  const health = await (await fetch(new URL('/health', base))).json() as { checks?: { environment?: string } };
  const environment = health.checks?.environment;
  if (!environment || environment === 'production') {
    throw new Error('Test bots do not run against a production server.');
  }
}

interface Line { mine: boolean; text: string }
interface Incoming { id: string; sender?: string; text?: string; mediaType?: string }
interface Person { name: string; persona: BotPersona; token: string }

export interface BotOptions {
  base: string;
  /** Most chats at the same time. */
  maxChats?: number;
  groqKey?: string;
  groqUrl?: string;
  /** Multiplies every human-like pause. Tests use 0. */
  pace?: number;
  probeMs?: number;
  log?: (text: string) => void;
}

export class TestBots {
  private readonly o: Required<BotOptions>;
  private readonly sockets = new Set<Socket>();
  private readonly pausedUntil = new Map<string, number>();
  private chatting = 0;
  private stopped = false;

  constructor(options: BotOptions) {
    this.o = { maxChats: 10, groqKey: '', groqUrl: GROQ_URL, pace: 1, probeMs: PROBE_MS, log: console.log, ...options };
  }

  /**
   * One bot at a time looks into the queue for a moment and leaves again. So two bots never meet
   * each other, and two real phones that search together still find each other most of the time.
   */
  async run(): Promise<void> {
    await requireTestServer(this.o.base);
    while (!this.stopped) {
      if (this.chatting >= this.o.maxChats) {
        await sleep(this.o.probeMs);
        continue;
      }
      try {
        const person = await this.signUp();
        const socket = await this.connect(person);
        const roomId = await this.waitForMatch(person, socket);
        if (roomId) this.chat(person, socket, roomId);
      } catch (err) {
        if (this.stopped) return;
        this.o.log(`Bot error, trying again: ${err instanceof Error ? err.message : err}`);
        await sleep(3000);
      }
    }
  }

  stop(): void {
    this.stopped = true;
    for (const socket of this.sockets) socket.close();
  }

  /** A new name and account for every chat. */
  private async signUp(): Promise<Person> {
    const persona = pick(PERSONAS);
    const name = pick(NAMES[persona.gender]);
    const res = await fetch(new URL('/api/auth/register', this.o.base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: name,
        age: randomInt(20, 30),
        gender: persona.gender,
        interests: persona.interests,
        password: `Bot1${randomBytes(12).toString('hex')}`,
        customUserId: `${name}_${randomInt(1000, 100000)}`,
      }),
    });
    const body = await res.json() as { token?: string; error?: string };
    if (!body.token) throw new Error(body.error ?? `Sign-up answered ${res.status}`);
    return { name, persona, token: body.token };
  }

  private async connect(person: Person): Promise<Socket> {
    const socket = io(this.o.base, { auth: { token: person.token }, transports: ['websocket'], forceNew: true });
    this.sockets.add(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    }).catch((err) => {
      // It would keep reconnecting by itself while a new bot takes its place.
      socket.close();
      this.sockets.delete(socket);
      throw err;
    });
    return socket;
  }

  private async post(person: Person, path: string): Promise<{ roomId?: string }> {
    const res = await fetch(new URL(path, this.o.base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${person.token}` },
      body: '{}',
    });
    return await res.json() as { roomId?: string };
  }

  /** Over HTTP, because joining over the socket also invites everyone who is idle in the app. */
  private async waitForMatch(person: Person, socket: Socket): Promise<string | null> {
    let roomId: string | null = null;
    socket.on('match_found', (m: { roomId: string }) => { roomId ??= m.roomId; });
    while (!roomId && !this.stopped) {
      roomId ??= (await this.post(person, '/api/match/join')).roomId ?? null;
      if (roomId) break;
      await sleep(Math.min(PROBE_STAY_MS, this.o.probeMs));
      if (roomId) break;
      await this.post(person, '/api/match/cancel');
      await sleep(this.o.probeMs);
    }
    return roomId;
  }

  private chat(person: Person, socket: Socket, roomId: string): void {
    const lines: Line[] = [];
    const seen = new Set<string>();
    let unanswered = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let open = true;
    this.chatting += 1;
    this.o.log(`${person.name} started a chat`);

    const say = async (text: string) => {
      socket.emit('typing', { roomId, active: true });
      await sleep(this.o.pace * Math.min(6000, 900 + text.length * 45));
      socket.emit('typing', { roomId, active: false });
      if (!open) return;
      lines.push({ mine: true, text });
      socket.emit('send_message', { roomId, text });
    };

    const answer = async () => {
      const upTo = unanswered;
      const text = await this.reply(person, lines);
      // Something new came in while thinking: that timer answers all of it.
      if (open && unanswered === upTo) await say(text);
    };

    const heard = (m: Incoming) => {
      if (seen.has(m.id)) return;
      seen.add(m.id);
      lines.push({ mine: false, text: m.mediaType ? '(sent a photo, video or voice note)' : m.text ?? '' });
      unanswered += 1;
      setTimeout(() => socket.emit('messages_seen', { roomId, messageIds: [m.id] }), this.o.pace * randomInt(400, 1500));
      // People often send two or three short messages in a row.
      clearTimeout(timer);
      timer = setTimeout(() => { void answer(); }, this.o.pace * randomInt(1200, 2600));
    };
    socket.on('new_message', (m: Incoming & { roomId: string }) => { if (m.roomId === roomId) heard(m); });
    // What was written before the bot was in the room, or while its connection was lost.
    socket.on('chat_history', (h: { roomId: string; messages: Incoming[] }) => {
      if (h.roomId === roomId) h.messages.filter((m) => m.sender === 'matched').forEach(heard);
    });
    socket.on('peer_continue_request', (e: { roomId: string }) => {
      if (e.roomId !== roomId) return;
      setTimeout(() => socket.emit('decision', { roomId, decision: 'agree' }), this.o.pace * randomInt(1500, 4000));
    });
    const end = (e: { roomId?: string }) => {
      if (!open || (e?.roomId && e.roomId !== roomId)) return;
      open = false;
      clearTimeout(timer);
      this.chatting -= 1;
      this.sockets.delete(socket);
      socket.close();
      this.o.log(`${person.name}'s chat ended`);
    };
    socket.on('session_wiped', end);
    socket.on('room_unavailable', end);
    // After a lost connection the room has to be joined again.
    socket.on('connect', () => socket.emit('join_room', { roomId }));
    socket.emit('join_room', { roomId });

    // Sometimes the other person writes first.
    setTimeout(() => {
      if (open && !lines.length) void say(pick(['Hi 👋', 'Assalam o alaikum', 'Hey, kya haal hai?', `Hi, main ${person.name}`]));
    }, this.o.pace * randomInt(2500, 6000));
  }

  private async reply(person: Person, lines: Line[]): Promise<string> {
    const last = lines.filter((l) => !l.mine).at(-1)?.text ?? '';
    // Whoever really asks gets a true answer.
    if (asksIfHuman(last)) return 'Sach batau? Main TalkieNest ka test bot hoon, asli insaan nahi 🙂';
    return await this.askGroq(person, lines)
      ?? simulatedReply(last, { ...person.persona, name: person.name }, lines.filter((l) => l.mine).slice(-6).map((l) => l.text));
  }

  private async askGroq(person: Person, lines: Line[]): Promise<string | null> {
    if (!this.o.groqKey) return null;
    const { persona, name } = person;
    const system = [
      `You play ${name}, a ${persona.age} year old ${persona.gender === 'Female' ? 'woman' : 'man'} from ${persona.cityHint ?? 'Lahore'}, in a test of a chat app.`,
      `Personality: ${persona.style}. Interests: ${persona.interests.join(', ')}.`,
      'Write the next chat message only, in the language of the other person, usually Roman Urdu mixed with English.',
      'Write like a friend on WhatsApp: 1 or 2 short sentences, under 30 words, emoji only sometimes, no lists.',
      'React to what they just wrote. Ask something back only now and then. Never repeat an earlier message.',
      'Keep it friendly and clean. Never give or ask for phone numbers, addresses, money or a meeting.',
      'If they sincerely ask whether you are real, say that you are a test bot.',
    ].join(' ');
    for (const model of GROQ_MODELS) {
      if ((this.pausedUntil.get(model) ?? 0) > Date.now()) continue;
      try {
        const res = await fetch(this.o.groqUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.o.groqKey}` },
          signal: AbortSignal.timeout(15_000),
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: system },
              ...lines.slice(-14).map((l) => ({ role: l.mine ? 'assistant' : 'user', content: l.text.slice(0, 500) })),
            ],
            temperature: 0.9,
            max_completion_tokens: 400,
            reasoning_effort: 'low',
            include_reasoning: false,
          }),
        });
        if (!res.ok) {
          const wait = Number(res.headers.get('retry-after')) || 60;
          this.pausedUntil.set(model, Date.now() + wait * 1000);
          this.o.log(res.status === 401 ? 'Groq did not accept the key.' : `${model} answered ${res.status}, pause ${wait} s`);
          continue;
        }
        const data = await res.json() as { choices?: { message?: { content?: string } }[] };
        const text = data.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, '');
        if (text) return text.slice(0, 300);
      } catch (err) {
        this.o.log(`${model}: ${err instanceof Error ? err.message : err}`);
      }
    }
    return null;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const bots = new TestBots({ base: process.argv[2] ?? 'http://127.0.0.1:3000', groqKey: process.env.GROQ_API_KEY });
  process.on('SIGINT', () => { bots.stop(); process.exit(0); });
  bots.run().catch((err: Error) => {
    console.error(err.message);
    process.exit(1);
  });
  console.log(process.env.GROQ_API_KEY ? 'Test bots with Groq' : 'Test bots with fixed replies (no GROQ_API_KEY)');
}
