import fs from 'fs';
import { describe, expect, it } from 'vitest';
import { looksLikePhoneNumber, numberPiece } from '../server/utils/contactFilter.js';
import { asksIfHuman } from '../server/utils/aiHonesty.js';

describe('contact filter', () => {
  it.each([
    '03001234567', '0300-1234567', '+92 300 123 4567', '0 3 0 0 1 2 3 4 5 6 7', '(0300) 123.45.67', '3000000000',
    'zero three zero one two three four five six seven', 'mera number ZERO three 0 one 2345678 hai',
    'sifar teen sifar ek do teen char panch', 'zero three double zero one two three four',
    '٠٣٠٠١٢٣٤٥٦٧', '۰۳۰۰ ۱۲۳۴۵۶۷', '０３００１２３４５６７', '𝟬𝟯𝟬𝟬𝟭𝟮𝟯𝟰𝟱', '0😀3😀0😀0😀1😀2😀3😀4', '0\u200b300\u200b1234567',
  ])('blocks %s', (text) => expect(looksLikePhoneNumber(text)).toBe(true));

  it.each([
    '5 baje milte hain', 'I am 25', 'kal 10:30 baje', '1000 coins', '25/12/2026 ko', 'price 12000000', 'Rs 1500000', 'match 3-2 se jeete',
    'ek do din lagenge', 'one more time', 'char log aur panch chairs', 'no no no no no no no no', 'hahaha 100%',
    'do you know one two three song', 'constructor toString', 'مجھے پانچ بجے ملو', '', '❤️❤️❤️',
  ])('allows %s', (text) => expect(looksLikePhoneNumber(text)).toBe(false));

  it('recognises pieces of a split number, not numbers inside a sentence', () => {
    expect(numberPiece('0301')).toBe('0301');
    expect(numberPiece('zero three')).toBe('03');
    expect(numberPiece('main 25 ka hoon')).toBe('');
    expect(numberPiece('hello')).toBe('');
  });
});

describe('AI honesty', () => {
  it.each(['are you a bot?', 'real ho ya bot?', 'kya tum AI ho', 'tum asli insaan ho?', 'are you real', 'chatgpt hai kya'])(
    'recognises "%s"', (t) => expect(asksIfHuman(t)).toBe(true));
  it.each(['real madrid jeet gayi', 'hello', 'main theek hoon', 'aise hi'])(
    'ignores "%s"', (t) => expect(asksIfHuman(t)).toBe(false));
});

it.each(['contactFilter.ts', 'aiHonesty.ts'])('server and mobile copies of %s are identical', (file) => {
  expect(fs.readFileSync(`mobile/src/utils/${file}`, 'utf8')).toBe(fs.readFileSync(`server/utils/${file}`, 'utf8'));
});
