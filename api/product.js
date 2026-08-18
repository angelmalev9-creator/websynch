import { scrapeOne } from '../lib/scrape.js';
import { allowed } from '../lib/auth.js';

export default async function handler(req, res) {
  try {
    if (!allowed(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    const url = Array.isArray(req.query.url) ? req.query.url[0] : req.query.url;
    const source = Array.isArray(req.query.source) ? req.query.source[0] : req.query.source;
    if (!url) return res.status(400).json({ ok: false, error: 'Липсва ?url=' });
    const product = await scrapeOne(url, source || null);
    res.status(200).json({ ok: true, product });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}
