// One expiring key per event avoids losing concurrent writes to a shared counter.
const DAY = 86400000;
const iso = day => new Date(day * DAY).toISOString().slice(0, 10);
const label = s => (s || '').replace(/[^a-zA-Z0-9 .-]/g, '').trim().slice(0, 48);
const bytes = new TextEncoder();

async function fingerprint(store, day, address) {
  if (!address) return '';
  const key = 'salt-' + day;
  const entry = await store.get(key);
  let salt;
  if (entry) {
    salt = await entry.text();
  } else {
    salt = crypto.randomUUID();
    try {
      // Use our winning value immediately. A fresh read can still return a cached miss.
      await store.put(key, salt, { mode: 'add', ttl: 86400 });
    } catch {
      const winner = await store.get(key);
      if (!winner) return '';
      salt = await winner.text();
    }
  }
  const hash = await crypto.subtle.digest('SHA-256', bytes.encode(salt + ':' + address));
  return Array.from(new Uint8Array(hash).slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
}

export async function record(store, client, event, now = Date.now()) {
  const day = Math.floor(now / DAY);
  const geo = client.geo || {};
  const country = label(geo.country_code) || 'Unknown';
  const id = await fingerprint(store, day, client.address).catch(() => '');
  const network = geo.as_number ? 'AS' + geo.as_number + ' ' + label(geo.as_name) : '';
  const city = geo.city ? label(geo.city) + ' ' + country : '';
  // Reverse day order keeps the newest days if a report reaches its read limit.
  const key = ['v1', 999999 - day, event, country, city, network, id, crypto.randomUUID()].join('~');
  await store.put(key, '1', { ttl: 30 * 86400 });
}

export function validEvent(value) {
  if (['open', 'start', 'spin'].includes(value)) return true;
  const match = /^finish-([1-9]\d{0,2})-([1-9]\d{0,2})$/.exec(value);
  return !!match && +match[1] >= 2 && +match[1] <= 200 && +match[2] >= 5 && +match[2] <= 600;
}

function group(map, name, id) {
  if (!name) return;
  if (!map.has(name)) map.set(name, { ips: new Set(), count: 0 });
  const row = map.get(name);
  if (id) row.ips.add(id);
  row.count++;
}

export async function report(store, now = Date.now()) {
  const today = Math.floor(now / DAY);
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: iso(today - i), open: 0, start: 0, finish: 0, spin: 0, entrants: 0, seconds: 0,
    ips: new Set(), countries: new Map(), cities: new Map(), networks: new Map(),
  }));
  let cursor, pages = 0;
  do {
    const page = await store.list({ prefix: 'v1~', limit: 1000, cursor });
    for (const key of page.list) {
      const [, reverse, event, country, city, network, id] = key.split('~');
      const row = days[today - (999999 - Number(reverse))];
      if (!row || !validEvent(event)) continue;
      const [kind, entrants, seconds] = event.split('-');
      row[kind]++;
      if (id) row.ips.add(id);
      if (kind === 'finish') {
        row.entrants += Number(entrants);
        row.seconds += Number(seconds);
      }
      if (kind === 'open') {
        group(row.countries, country, id);
        group(row.cities, city, id);
        group(row.networks, network, id);
      }
    }
    cursor = page.cursor;
  } while (cursor && ++pages < 8);
  for (const row of days) {
    row.ips = row.ips.size;
    for (const field of ['countries', 'cities', 'networks']) {
      row[field] = Array.from(row[field])
        .filter(([, v]) => field === 'countries' || v.ips.size >= 5)
        .map(([name, v]) => [name, v.count]);
    }
  }
  return { days, partial: !!cursor };
}
