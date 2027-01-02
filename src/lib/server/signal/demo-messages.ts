import type { Person } from '../../shared/messages.ts';
import { hour, minute } from '../security/durations.ts';
import type { Contact, IncomingMessage } from './gateway.ts';

/** An invented message. Its time is given as an age, so the demo always looks recent. */
export interface DemoMessage {
  readonly chat: IncomingMessage['chat'];
  readonly author: Person | undefined;
  readonly age: number;
  readonly text: string;
  readonly quotes?: DemoMessage;
  readonly file?: 'packing-list.txt' | 'sunrise.png';
  /** In seconds. */
  readonly expiresIn?: number;
  readonly isDeleted?: true;
  readonly reactions?: readonly { readonly author: Person | undefined; readonly emoji: string }[];
}

const mira: Person = { address: 'demo-mira', name: 'Mira Demo' };
const joost: Person = { address: 'demo-joost', name: 'Joost Demo' };
const ana: Person = { address: 'demo-ana', name: 'Ana Demo' };
const noor: Person = { address: 'demo-noor', name: 'Noor Demo' };
const miraChat = { kind: 'direct', address: mira.address, title: mira.name } as const;
const joostChat = { kind: 'direct', address: joost.address, title: joost.name } as const;
const hikers = { kind: 'group', address: 'demo-hikers', title: 'Weekend hikers' } as const;
const bookClub = { kind: 'group', address: 'demo-books', title: 'Book club' } as const;

const anaChat = { kind: 'direct', address: ana.address, title: ana.name } as const;

const tent: DemoMessage = {
  chat: miraChat,
  author: mira,
  age: 26 * hour,
  text: 'Hi! Did you find the tent?'
};

const packingList: DemoMessage = {
  chat: hikers,
  author: joost,
  age: 3 * hour,
  text: 'Here is the packing list.',
  file: 'packing-list.txt',
  reactions: [
    { author: ana, emoji: '👍' },
    { author: undefined, emoji: '👍' },
    { author: mira, emoji: '❤️' }
  ]
};

const bookRemarks = [
  'I finished chapter {n} on the train.',
  'Chapter {n} was slow, but the ending surprised me.',
  'No spoilers for chapter {n}, please!',
  'Who has a favourite quote from chapter {n}?'
];

/** Long enough that older messages have to be fetched while scrolling. */
const bookMessages = Array.from({ length: 160 }, (_, index): DemoMessage => {
  const remark = bookRemarks[index % bookRemarks.length] ?? '';
  const author = [ana, joost, undefined, mira][index % 4];
  const text = remark.replace('{n}', String(Math.floor(index / 4) + 1));
  return { chat: bookClub, author, age: (400 - index * 2) * hour, text };
});

export const demoMessages: readonly DemoMessage[] = [
  ...bookMessages,
  tent,
  {
    chat: miraChat,
    author: undefined,
    age: 25 * hour,
    text: 'Yes, it was in the attic.',
    quotes: tent,
    reactions: [{ author: mira, emoji: '🎉' }]
  },
  {
    chat: joostChat,
    author: joost,
    age: 5 * hour,
    text: 'Look at this view! More on https://example.com/sunrise',
    file: 'sunrise.png'
  },
  {
    chat: anaChat,
    author: ana,
    age: 40 * minute,
    text: 'This message disappears one minute after you have read it.',
    expiresIn: 60
  },
  packingList,
  {
    chat: hikers,
    author: ana,
    age: 150 * minute,
    text: 'Sent to the wrong group',
    isDeleted: true
  },
  {
    chat: hikers,
    author: mira,
    age: 2 * hour,
    text: 'Chocolate is the important part.',
    quotes: packingList
  },
  { chat: hikers, author: ana, age: 90 * minute, text: 'Agreed. I will bring extra.' }
];

export const extraDemoMessage: DemoMessage = {
  chat: miraChat,
  author: mira,
  age: 0,
  text: 'This message just arrived.'
};

/** Whoever answers in the given chat. */
interface DemoPartner extends Pick<DemoMessage, 'chat' | 'expiresIn'> {
  /** Who answers in this chat. */
  readonly author: Person;
}

const partners: readonly DemoPartner[] = [
  { chat: miraChat, author: mira },
  { chat: joostChat, author: joost },
  { chat: anaChat, author: ana, expiresIn: 60 },
  // Has not written yet, to try out starting a chat.
  { chat: { kind: 'direct', address: noor.address, title: noor.name }, author: noor },
  { chat: hikers, author: joost },
  { chat: bookClub, author: ana }
];

export function findDemoPartner(address: string): DemoPartner {
  const partner = partners.find(({ chat }) => chat.address === address);
  if (!partner) throw new Error('Unknown demo chat');
  return partner;
}

/** Everybody who gets a message in the given chat. */
export function listDemoReaders({ kind, address }: Contact): Person[] {
  return kind === 'group' ? [mira, joost, ana] : [findDemoPartner(address).author];
}

export function listDemoContacts(): Contact[] {
  return partners.map(({ chat }) => chat);
}
