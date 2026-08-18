import { scrapeOne } from '../lib/scrape.js';
import { allowed } from '../lib/auth.js';
import { sourceForUrl } from '../lib/sources/index.js';

async function mapWithConcurrency(items, concurrency, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, worker));
  return out;
}

export default async function handler(req, res) {
  try {
    if (!allowed(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Use POST' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});

    let selected = [];
    if (Array.isArray(body.items)) {
      selected = body.items.map(x => ({ url: x?.url, source: x?.source || null }));
    } else if (Array.isArray(body.urls)) {
      selected = body.urls.map(url => ({ url, source: sourceForUrl(url)?.id || null }));
    }

    selected = selected
      .filter(x => typeof x.url === 'string' && sourceForUrl(x.url))
      .filter((x, i, a) => a.findIndex(y => y.url === x.url) === i)
      .slice(0, 20);

    if (!selected.length) return res.status(400).json({ ok: false, error: 'Липсват поддържани продуктови URL адреси.' });

    const errors = [];
    const rows = await mapWithConcurrency(selected, 3, async item => {
      try { return await scrapeOne(item.url, item.source); }
      catch (error) { errors.push({ url: item.url, source: item.source, message: error.message }); return null; }
    });
    const products = rows.filter(Boolean);
    res.status(200).json({ ok: true, requested: selected.length, scraped: products.length, errors, products });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}
