import { hour } from '../security/durations.ts';
import type { IncomingMessage } from './gateway.ts';

/** An invented message; attachments are given as their name and text. */
export interface DemoMessage extends Omit<IncomingMessage, 'attachments' | 'sentAt'> {
  readonly age: number;
  readonly file?: { readonly name: string; readonly text: string };
}

const mira = { address: 'demo-mira', name: 'Mira Demo' };
const joost = { address: 'demo-joost', name: 'Joost Demo' };
const miraChat = { kind: 'direct', address: mira.address, title: mira.name } as const;
const hikingGroup = { kind: 'group', address: 'demo-hikers', title: 'Weekend hikers' } as const;

export const demoMessages: readonly DemoMessage[] = [
  { chat: miraChat, author: mira, age: 26 * hour, text: 'Hi! Did you find the tent?' },
  { chat: miraChat, author: undefined, age: 25 * hour, text: 'Yes, it was in the attic.' },
  {
    chat: hikingGroup,
    author: joost,
    age: 3 * hour,
    text: 'Here is the packing list.',
    file: { name: 'packing-list.txt', text: 'Tent\nRain coat\nMap\nChocolate\n' }
  },
  { chat: hikingGroup, author: mira, age: 2 * hour, text: 'Chocolate is the important part.' }
];

export const extraDemoMessage: DemoMessage = {
  chat: miraChat,
  author: mira,
  age: 0,
  text: 'This message just arrived.'
};
