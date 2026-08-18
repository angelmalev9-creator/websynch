import { allowed } from '../lib/auth.js';
import { discoverMmaChunk } from '../lib/scrape.js';
import { szFighters } from '../lib/sources/szfighters.js';
import { kmSport } from '../lib/sources/kmsport.js';
import { leaderFitness } from '../lib/sources/leaderfitness.js';

export const maxDuration = 120;

export default async function handler(req, res) {
  try {
    if (!allowed(req)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
    const source = String(req.query?.source || '').trim();
    const cursor = Math.max(0, Number(req.query?.cursor || 0) || 0);
    const requestedLimit = Math.max(20, Math.min(100, Number(req.query?.limit || 50) || 50));
    let result;
    if (source === 'mma.bg') {
      result = await discoverMmaChunk(cursor, 1);
      return res.status(200).json({
        ok: true, source,
        items: result.items.map(x => ({ url: x.url, source })),
        nextCursor: result.nextCursor,
        done: result.done,
        totalUnits: result.totalUnits,
        errors: result.errors || []
      });
    }
    if (source === 'kmsport.bg') {
      result = await kmSport.discoverChunk(cursor, 1);
    } else if (source === 'szfighters.com') {
      result = await szFighters.discoverChunk(cursor, requestedLimit);
    } else if (source === 'leaderfitness.net') {
      result = await leaderFitness.discoverChunk(cursor, requestedLimit);
    } else {
      return res.status(400).json({ ok: false, error: 'Unknown source' });
    }
    return res.status(200).json({
      ok: true, source,
      items: (result.urls || []).map(url => ({ url, source })),
      nextCursor: result.nextCursor,
      done: Boolean(result.done),
      totalUnits: result.totalUnits || 0,
      errors: []
    });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message });
  }
}
