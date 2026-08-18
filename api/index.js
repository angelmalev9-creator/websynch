export default async function handler(req, res) {
  res.status(200).json({
    ok: true,
    service: 'Product Sync Multi-Source Robot V8',
    sources: ['mma.bg', 'szfighters.com', 'kmsport.bg', 'leaderfitness.net'],
    mode: 'WordPress imports only unknown products',
    endpoints: {
      discover: '/api/discover',
      discoverChunk: '/api/discover-chunk?source=mma.bg&cursor=0',
      batch: 'POST /api/batch { items: [{url,source}] }',
      product: '/api/product?url=...'
    }
  });
}
