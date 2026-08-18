import { fetchHtml } from './http.js';
import { mmaBg } from './sources/mma-bg.js';
import { szFighters } from './sources/szfighters.js';
import { kmSport } from './sources/kmsport.js';
import { leaderFitness } from './sources/leaderfitness.js';
import { sourceForUrl } from './sources/index.js';

export async function discoverAll() {
  const items = [];
  const counts = {};
  const errors = [];

  const mmaRows = [];
  const PAGE_CONCURRENCY = 4;
  const SEED_CONCURRENCY = 6;
  const MAX_PAGES_PER_CATEGORY = 100;

  let dynamicSeeds = [];
  for (const seedSource of [
    { url: mmaBg.indexUrl, label: 'shop-index' },
    { url: mmaBg.sitemapUrl, label: 'site-map' }
  ]) {
    try {
      const html = await fetchHtml(seedSource.url);
      dynamicSeeds.push(...mmaBg.categorySeeds(html, seedSource.url));
    } catch (e) {
      errors.push({ source: mmaBg.id, category: seedSource.label, message: e.message });
    }
  }
  const seedMap = new Map();
  for (const seed of [...dynamicSeeds, ...mmaBg.seeds]) {
    if (seed?.url && !seedMap.has(seed.url)) seedMap.set(seed.url, seed);
  }
  const mmaSeeds = [...seedMap.values()];

  async function crawlSeed(seed) {
    const rows = [];
    const localErrors = [];
    const childSeeds = [];
    const pending = [seed.url];
    const visited = new Set();
    while (pending.length && visited.size < MAX_PAGES_PER_CATEGORY) {
      const batch = [];
      while (pending.length && batch.length < PAGE_CONCURRENCY && visited.size + batch.length < MAX_PAGES_PER_CATEGORY) {
        const pageUrl = pending.shift();
        if (!pageUrl || visited.has(pageUrl) || batch.includes(pageUrl)) continue;
        batch.push(pageUrl);
      }
      if (!batch.length) break;
      const pageResults = await Promise.all(batch.map(async pageUrl => {
        try { return { pageUrl, html: await fetchHtml(pageUrl), error: null }; }
        catch (error) { return { pageUrl, html: '', error }; }
      }));
      for (const result of pageResults) {
        visited.add(result.pageUrl);
        if (result.error) {
          localErrors.push({ source: mmaBg.id, category: seed.category, page: result.pageUrl, message: result.error.message });
          continue;
        }
        for (const url of mmaBg.discover(result.html, seed)) rows.push({ url, source: mmaBg.id, seed });
        for (const child of mmaBg.categorySeeds(result.html, result.pageUrl)) childSeeds.push(child);
        for (const pageUrl of mmaBg.pagination(result.html, seed)) if (!visited.has(pageUrl) && !pending.includes(pageUrl)) pending.push(pageUrl);
      }
    }
    return { rows, errors: localErrors, childSeeds };
  }

  let cursor = 0;
  async function seedWorker() {
    while (cursor < mmaSeeds.length) {
      const seed = mmaSeeds[cursor++];
      const result = await crawlSeed(seed);
      mmaRows.push(...result.rows);
      errors.push(...result.errors);
      for (const child of result.childSeeds || []) {
        if (child?.url && !seedMap.has(child.url)) {
          seedMap.set(child.url, child);
          mmaSeeds.push(child);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(SEED_CONCURRENCY, mmaSeeds.length || 1) }, () => seedWorker()));
  const mmaUnique = [...new Map(mmaRows.map(x => [x.url, x])).values()];
  items.push(...mmaUnique);
  counts[mmaBg.id] = mmaUnique.length;

  for (const source of [szFighters, kmSport, leaderFitness]) {
    try {
      const urls = await source.discover();
      counts[source.id] = urls.length;
      items.push(...urls.map(url => ({ url, source: source.id })));
    } catch (e) {
      errors.push({ source: source.id, message: e.message });
      counts[source.id] = 0;
    }
  }

  const unique = [...new Map(items.map(x => [`${x.source}|${x.url}`, x])).values()];
  return { items: unique, counts, errors };
}

export async function scrapeOne(url, sourceHint = null, seed = null) {
  const source = sourceHint ? [mmaBg, szFighters, kmSport, leaderFitness].find(x => x.id === sourceHint) : sourceForUrl(url);
  if (!source) throw new Error('Неподдържан source URL');

  const html = await fetchHtml(url);
  let product;
  if (source.id === mmaBg.id) {
    const selectedSeed = seed || mmaBg.seeds.filter(s => url.startsWith(s.url.replace(/\/$/, '') + '/')).sort((a,b) => b.url.length - a.url.length)[0] || mmaBg.seeds[0];
    product = mmaBg.parseProduct(html, url, selectedSeed);
  } else {
    product = source.parseProduct(html, url);
  }
  if (!product?.title) throw new Error('Не е намерено име на продукта');
  return product;
}


function withLimit100(value) {
  try {
    const u = new URL(value);
    if (!u.searchParams.has('limit')) u.searchParams.set('limit', '100');
    return u.href;
  } catch { return value; }
}

async function buildMmaSeedList() {
  const errors = [];
  const seedMap = new Map();
  const seedSources = [
    { url: mmaBg.indexUrl, label: 'shop-index' },
    { url: mmaBg.sitemapUrl, label: 'site-map' }
  ];
  const seedResults = await Promise.all(seedSources.map(async src => {
    try {
      const html = await fetchHtml(src.url, 25000);
      return { rows: mmaBg.categorySeeds(html, src.url), error: null, src };
    } catch (error) {
      return { rows: [], error, src };
    }
  }));
  for (const result of seedResults) {
    if (result.error) errors.push({ source: mmaBg.id, category: result.src.label, message: result.error.message });
    for (const seed of result.rows || []) if (seed?.url && !seedMap.has(seed.url)) seedMap.set(seed.url, seed);
  }
  for (const seed of mmaBg.seeds) if (seed?.url && !seedMap.has(seed.url)) seedMap.set(seed.url, seed);
  return { seeds: [...seedMap.values()], errors };
}

async function crawlMmaSeedChunk(seed) {
  const rows = [];
  const errors = [];
  const baseSeed = { ...seed, url: withLimit100(seed.url) };
  const pending = [baseSeed.url];
  const visited = new Set();
  const MAX_PAGES = 45;
  const PAGE_CONCURRENCY = 4;
  while (pending.length && visited.size < MAX_PAGES) {
    const batch = [];
    while (pending.length && batch.length < PAGE_CONCURRENCY && visited.size + batch.length < MAX_PAGES) {
      const pageUrl = pending.shift();
      if (!pageUrl || visited.has(pageUrl) || batch.includes(pageUrl)) continue;
      batch.push(pageUrl);
    }
    if (!batch.length) break;
    const results = await Promise.all(batch.map(async pageUrl => {
      try { return { pageUrl, html: await fetchHtml(pageUrl, 22000), error: null }; }
      catch (error) { return { pageUrl, html: '', error }; }
    }));
    for (const result of results) {
      visited.add(result.pageUrl);
      if (result.error) {
        errors.push({ source: mmaBg.id, category: seed.category, page: result.pageUrl, message: result.error.message });
        continue;
      }
      const parseSeed = { ...seed, url: result.pageUrl };
      for (const url of mmaBg.discover(result.html, parseSeed)) rows.push({ url, source: mmaBg.id });
      for (const next of mmaBg.pagination(result.html, parseSeed)) {
        const pageUrl = withLimit100(next);
        if (!visited.has(pageUrl) && !pending.includes(pageUrl)) pending.push(pageUrl);
      }
    }
  }
  return { rows, errors };
}

export async function discoverMmaChunk(cursor = 0, chunkSize = 1) {
  const { seeds, errors } = await buildMmaSeedList();
  const raw = Math.max(0, Number(cursor) || 0);
  const seedIndex = Math.floor(raw / 1000);
  const pageIndex = raw % 1000; // 0 => page 1
  if (seedIndex >= seeds.length) {
    return { items: [], nextCursor: null, done: true, totalUnits: seeds.length, errors };
  }

  const seed = seeds[seedIndex];
  const page = pageIndex + 1;
  let pageUrl;
  try {
    const u = new URL(seed.url);
    u.searchParams.set('limit', '100');
    if (page > 1) u.searchParams.set('page', String(page));
    else u.searchParams.delete('page');
    pageUrl = u.href;
  } catch {
    pageUrl = withLimit100(seed.url);
  }

  const chunkErrors = [...errors];
  let html = '';
  try {
    html = await fetchHtml(pageUrl, 22000);
  } catch (error) {
    chunkErrors.push({ source: mmaBg.id, category: seed.category, page: pageUrl, message: error.message });
    // Move on instead of freezing forever on one category page.
    const nextCursor = (seedIndex + 1) * 1000;
    return {
      items: [],
      nextCursor: seedIndex + 1 < seeds.length ? String(nextCursor) : null,
      done: seedIndex + 1 >= seeds.length,
      totalUnits: seeds.length,
      errors: chunkErrors
    };
  }

  const parseSeed = { ...seed, url: pageUrl };
  const rows = mmaBg.discover(html, parseSeed).map(url => ({ url, source: mmaBg.id }));
  const pages = mmaBg.pagination(html, parseSeed);
  let hasNext = false;
  for (const nextUrl of pages) {
    try {
      const u = new URL(nextUrl);
      const p = Number(u.searchParams.get('page') || 0);
      if (p > page) { hasNext = true; break; }
    } catch {}
  }
  // With limit=100 a full page is a safe signal that another page may exist.
  if (rows.length >= 100) hasNext = true;

  const nextCursor = hasNext ? (seedIndex * 1000 + pageIndex + 1) : ((seedIndex + 1) * 1000);
  return {
    items: [...new Map(rows.map(x => [x.url, x])).values()],
    nextCursor: (hasNext || seedIndex + 1 < seeds.length) ? String(nextCursor) : null,
    done: !hasNext && seedIndex + 1 >= seeds.length,
    totalUnits: seeds.length,
    errors: chunkErrors
  };
}
