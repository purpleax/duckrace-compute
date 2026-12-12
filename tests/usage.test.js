import { expect, test } from 'vitest';
import { record, report, validEvent } from '../usage.js';

const now = Date.UTC(2026, 11, 12, 12);
function memoryStore() {
  const entries = new Map();
  return {
    entries,
    put: async (key, value) => entries.set(key, value),
    get: async key => entries.has(key) ? { text: async () => entries.get(key) } : null,
    list: async ({prefix}) => ({list: [...entries.keys()].filter(k => k.startsWith(prefix))}),
  };
}
const visitor = n => ({
  address: '192.0.2.' + n,
  geo: {country_code: 'AU', city: 'Sydney', as_number: 64500, as_name: 'Example'},
});

test('accepts bounded game events only', () => {
  for (const event of ['open','start','spin','finish-2-5','finish-200-600']) expect(validEvent(event)).toBe(true);
  for (const event of [null,'finish-1-5','finish-201-5','finish-2-601','finish-2-5~x','finish-2-5-name']) {
    expect(validEvent(event)).toBe(false);
  }
});

test('deduplicates addresses daily and suppresses low-volume cities and networks', async () => {
  const store = memoryStore();
  for (const n of [1,2,3,4,4]) await record(store, visitor(n), 'open', now);
  await record(store, visitor(1), 'finish-10-60', now);
  await record(store, visitor(1), 'open', now - 86400000);
  const result = await report(store, now);
  expect(result.days[0]).toMatchObject({open:5, ips:4, countries:[['AU',5]], cities:[], networks:[],
    finish:1, entrants:10, seconds:60});
  expect(result.days[1].ips).toBe(1);
  expect([...store.entries.keys()].join()).not.toContain('192.0.2.');
  const events = [...store.entries.keys()].filter(k => k.includes('~open~'));
  expect(events[0].split('~')[6]).not.toBe(events.at(-1).split('~')[6]);
  expect(JSON.stringify(result)).not.toContain(events[0].split('~')[6]);
  await record(store, visitor(5), 'open', now);
  const {days} = await report(store, now);
  expect(days[0].cities).toEqual([['Sydney AU',6]]);
  expect(days[0].networks).toEqual([['AS64500 Example',6]]);
});

test('reports a bounded partial result if listings continue', async () => {
  let calls = 0;
  const result = await report({list: async () => ({list: [], cursor: String(++calls)})}, now);
  expect(calls).toBe(8);
  expect(result.partial).toBe(true);
});

test('first open counts even if the daily salt write is not yet readable', async () => {
  const store = memoryStore();
  store.get = async () => null;
  await record(store, visitor(1), 'open', now);
  expect((await report(store, now)).days[0].ips).toBe(1);
});
