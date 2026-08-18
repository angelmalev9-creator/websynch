import { discoverAll } from '../lib/scrape.js';
import { allowed } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    if (!allowed(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    const result = await discoverAll();
    res.status(200).json({
      ok: true,
      source: 'multi',
      count: result.items.length,
      counts: result.counts,
      errors: result.errors,
      items: result.items.map(({ url, source }) => ({ url, source })),
      // backwards-compatible field
      products: result.items.map(x => x.url)
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}
