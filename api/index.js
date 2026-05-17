const https = require('https');
const http = require('http');
const { URL } = require('url');

// OG tag extraction from HTML
function extractOgTags(html, sourceUrl) {
  // Simple regex-based extraction (no heavy parser needed for OG tags)
  const getMeta = (property) => {
    const regex = new RegExp(
      `<meta[^>]+(?:property|name)=["']${property}["'][^>]+content=["']([^"']*)["']`,
      'i'
    );
    const match = html.match(regex);
    return match ? match[1] : null;
  };

  // Also try reversed attribute order
  const getMetaReverse = (property) => {
    const regex = new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${property}["']`,
      'i'
    );
    const match = html.match(regex);
    return match ? match[1] : null;
  };

  const og = (prop) => getMeta(`og:${prop}`) || getMetaReverse(`og:${prop}`);
  const twitter = (prop) => getMeta(`twitter:${prop}`) || getMetaReverse(`twitter:${prop}`);

  // Extract title fallback
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);

  // Favicon
  const faviconMatch = html.match(/<link[^>]+rel=["'](?:icon|shortcut icon)["'][^>]+href=["']([^"']*)["']/i);
  const appleIconMatch = html.match(/<link[^>]+rel=["']apple-touch-icon["'][^>]+href=["']([^"']*)["']/i);

  function resolveUrl(path) {
    if (!path) return null;
    if (path.startsWith('http')) return path;
    try {
      const base = new URL(sourceUrl);
      if (path.startsWith('//')) return base.protocol + path;
      if (path.startsWith('/')) return base.origin + path;
      return base.origin + '/' + path;
    } catch {
      return null;
    }
  }

  const ogImage = og('image');
  const twitterImage = twitter('image');

  return {
    title: og('title') || twitter('title') || (titleMatch ? titleMatch[1] : ''),
    description: og('description') || twitter('description') || getMetaReverse('description') || '',
    image: resolveUrl(ogImage || twitterImage || null),
    image_alt: og('image:alt') || twitter('image:alt') || null,
    image_width: og('image:width') || null,
    image_height: og('image:height') || null,
    url: og('url') || sourceUrl,
    site_name: og('site_name') || null,
    type: og('type') || 'website',
    locale: og('locale') || null,
    favicon: resolveUrl(
      faviconMatch ? faviconMatch[1] : 
      appleIconMatch ? appleIconMatch[1] : 
      `/favicon.ico`
    ) || `${new URL(sourceUrl).origin}/favicon.ico`,
    twitter_card: twitter('card') || null,
    twitter_site: twitter('site') || null,
    twitter_creator: twitter('creator') || null,
  };
}

// Fetch URL content
function fetchUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    const url = new URL(targetUrl);
    const client = url.protocol === 'https:' ? https : http;
    
    const req = client.get(targetUrl, {
      headers: {
        'User-Agent': 'OgImage-API/1.0 (boop-TAO)',
        'Accept': 'text/html,application/xhtml+xml',
      },
      timeout: 8000,
    }, (res) => {
      // Follow redirects (up to 3)
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        const redirectUrl = res.headers.location;
        res.resume();
        return fetchUrl(new URL(redirectUrl, targetUrl).href).then(resolve).catch(reject);
      }

      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode}`));
      }

      const contentType = res.headers['content-type'] || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        res.resume();
        return reject(new Error('Not an HTML page'));
      }

      let body = '';
      res.on('data', chunk => {
        body += chunk;
        // Cap at 500KB to avoid memory issues
        if (body.length > 500000) {
          req.destroy();
          resolve(body);
        }
      });
      res.on('end', () => resolve(body));
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

// Vercel serverless handler
module.exports = async (req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  // Health check
  if (req.method === 'GET' && req.url === '/') {
    return res.json({
      name: 'OgImage API',
      version: '1.0.0',
      docs: 'https://github.com/boop-TAO/ogimage-api',
      usage: 'POST /api/og with { "url": "https://example.com" }',
    });
  }

  // Main endpoint
  if (req.method === 'POST' || req.method === 'GET') {
    let targetUrl;
    
    if (req.method === 'POST') {
      try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
        targetUrl = body.url;
      } catch {
        return res.status(400).json({ error: 'Invalid JSON body' });
      }
    } else {
      // GET: ?url=https://...
      const parsed = new URL(req.url, 'http://localhost');
      targetUrl = parsed.searchParams.get('url');
    }

    if (!targetUrl) {
      return res.status(400).json({ 
        error: 'Missing "url" parameter',
        usage: 'POST /api/og with { "url": "https://example.com" } or GET /api/og?url=https://example.com'
      });
    }

    // Validate URL
    try {
      const parsed = new URL(targetUrl);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        return res.status(400).json({ error: 'Only HTTP and HTTPS URLs are supported' });
      }
    } catch {
      return res.status(400).json({ error: 'Invalid URL format' });
    }

    try {
      const html = await fetchUrl(targetUrl);
      const metadata = extractOgTags(html, targetUrl);
      
      return res.json({
        success: true,
        url: targetUrl,
        data: metadata,
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        error: err.message || 'Failed to fetch URL',
        url: targetUrl,
      });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
