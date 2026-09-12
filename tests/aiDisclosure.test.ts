import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildCompanionSystemInstruction,
  simulateCompanionReply,
} from '../server/services/aiFallbackService.js';
import { tryAiFallback } from '../server/services/matchService.js';
import { hashPassword } from '../server/utils/password.js';
import {
  memoryStore,
  resetMemoryStoreForTests,
  setUseMemoryStoreForTests,
} from '../server/store/memory.js';

setUseMemoryStoreForTests(true);

describe('AI companion disclosure (File 2 Phase 6)', () => {
  it('Gemini system instruction names a TalkieNest companion and does not deny it', () => {
    const instruction = buildCompanionSystemInstruction({
      name: 'Ayesha',
      gender: 'Female',
      interests: ['Music'],
    });
    expect(instruction).toMatch(/TalkieNest companion/i);
    expect(instruction).toMatch(/Do not deny being a companion/i);
    expect(instruction).not.toMatch(/NOT an AI/i);
    expect(instruction).not.toMatch(/never hint/i);
    expect(instruction).not.toMatch(/real young adult/i);
  });

  it('simulated replies disclose the companion when asked if they are a bot', () => {
    const reply = simulateCompanionReply('are you a bot?', {
      name: 'Ayesha',
      gender: 'Female',
      interests: ['Music'],
    });
    expect(reply).toMatch(/TalkieNest companion/i);
  });

  it('does not add the AI persona to the online set', async () => {
    resetMemoryStoreForTests();
    setUseMemoryStoreForTests(true);
    const user = memoryStore.register({
      fullName: 'Ai Count User',
      age: 24,
      gender: 'Male',
      interests: ['Music'],
      passwordHash: hashPassword('pass1234'),
    });
    const before = memoryStore.getOnlineCount();
    const match = await tryAiFallback(user.id);
    expect(match?.mode).toBe('ai_test');
    expect(memoryStore.getOnlineCount()).toBe(before);
    expect(memoryStore.getUser(match!.peer.id)).toBeNull();
  });

  it('mobile ai_test chat shows the companion banner', () => {
    const screen = readFileSync(join(process.cwd(), 'mobile/src/components/ChatScreen.tsx'), 'utf8');
    const header = readFileSync(join(process.cwd(), 'mobile/src/components/chat/ChatHeader.tsx'), 'utf8');
    const ids = readFileSync(join(process.cwd(), 'server/utils/ids.ts'), 'utf8');
    expect(screen).toMatch(/COMPANION_BANNER_TEXT/);
    expect(screen).toMatch(/isCompanion=\{isAiChat\}/);
    expect(header).toMatch(/TalkieNest companion/);
    expect(ids).not.toMatch(/Never labeled "AI"/);
  });
});
