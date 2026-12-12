const el = id => document.getElementById(id);
const number = n => n.toLocaleString('en');
const regions = new Intl.DisplayNames(['en'], { type: 'region' });
let data;

function node(tag, label) {
  const item = document.createElement(tag);
  item.textContent = label;
  return item;
}

function render() {
  if (!data) return;
  const days = data.days.slice(0, Number(el('range').value));
  const sum = key => days.reduce((total, day) => total + day[key], 0);
  const metric = el('metric').value;
  const peak = Math.max(1, ...days.map(day => day[metric]));
  const metrics = [
    ['Races finished', number(sum('finish'))], ['Race starts', number(sum('start'))],
    ['App opens', number(sum('open'))], ['Wheel spins', number(sum('spin'))],
    ['Distinct IPs today', number(days[0].ips)], ['Entrant slots', number(sum('entrants'))],
    ['Avg. field size', sum('finish') ? (sum('entrants') / sum('finish')).toFixed(1) : '—'],
    ['Race time', (sum('seconds') / 60).toFixed(1) + ' min'],
  ];
  el('metrics').replaceChildren(...metrics.map(([title, value]) => {
    const card = node('article', title);
    card.append(node('strong', value));
    return card;
  }));
  el('chart').replaceChildren(...days.map(day => {
    const row = node('div', day.date.slice(5).split('-').reverse().join('/'));
    row.className = 'row';
    const bar = document.createElement('progress');
    bar.max = peak;
    bar.value = day[metric];
    bar.setAttribute('aria-label', day.date);
    row.append(bar, node('b', number(day[metric])));
    return row;
  }));
  for (const key of ['countries', 'cities', 'networks']) {
    const totals = new Map();
    for (const day of days) {
      for (const [label, count] of day[key]) totals.set(label, (totals.get(label) || 0) + count);
    }
    const rows = [...totals].sort((a,b) => b[1] - a[1]).map(([name, count]) => {
      const label = key === 'countries' && /^[A-Z]{2}$/.test(name) ? regions.of(name) : name;
      const row = node('div', label);
      row.className = 'row';
      row.append(node('b', number(count)));
      return row;
    });
    el(key).replaceChildren(...(rows.length ? rows : [node('p', 'No reportable opens yet')]));
  }
}

async function refresh() {
  el('refresh').disabled = true;
  el('status').textContent = 'Loading activity…';
  try {
    const response = await fetch('/api/stats', { cache: 'no-store' });
    if (!response.ok) throw new Error();
    data = await response.json();
    render();
    el('results').hidden = false;
    el('status').textContent = (data.partial ? 'Partial results · newest 8,000 events only · ' : '') +
      'Checked at ' + new Date().toISOString().slice(11, 19) + ' UTC · Counts may take a minute to appear.';
  } catch {
    el('status').textContent = 'Could not update usage. Please try refreshing in a moment.';
  } finally {
    el('refresh').disabled = false;
  }
}
el('range').onchange = el('metric').onchange = render;
el('refresh').onclick = refresh;
refresh();
