/* Static HISAB AI host and optional server-side OpenAI-compatible proxy. */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { URL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);
const API_BASE = String(process.env.OPENAI_API_BASE || 'https://api.openai.com/v1').replace(/\/+$/, '');
const API_KEY = process.env.OPENAI_API_KEY || '';
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const TRUST_PROXY = process.env.TRUST_PROXY === 'true';
const MAX_BODY = 18000;
const RATE_LIMIT = 12;
const RATE_WINDOW = 60 * 1000;
const clients = new Map();
const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.apk': 'application/vnd.android.package-archive'
};
const SYSTEM_PROMPT = 'You are HISAB AI, a concise and trustworthy calculator assistant. Answer in the user\'s language. Explain arithmetic and proportional product-price calculations clearly. Never invent saved financial records or claim an action happened unless the client confirms it. Say when you do not know. Do not provide regulated financial advice.';

function json(res, status, payload) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  });
  res.end(JSON.stringify(payload));
}

function getClientKey(req) {
  if (TRUST_PROXY) {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function allowChatRequest(req) {
  const now = Date.now();
  const key = getClientKey(req);
  const entry = clients.get(key);
  if (!entry || now - entry.start >= RATE_WINDOW) {
    clients.set(key, { start: now, count: 1 });
    if (clients.size > 2000) {
      for (const [client, state] of clients) if (now - state.start >= RATE_WINDOW) clients.delete(client);
    }
    return true;
  }
  if (entry.count >= RATE_LIMIT) return false;
  entry.count += 1;
  return true;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', chunk => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY) {
        tooLarge = true;
        reject(new Error('payload_too_large'));
      } else chunks.push(chunk);
    });
    req.on('end', () => { if (!tooLarge) resolve(Buffer.concat(chunks).toString('utf8')); });
    req.on('error', reject);
  });
}

async function handleChat(req, res) {
  if (!API_KEY) return json(res, 503, { error: 'Optional AI is not configured on this server.' });
  if (!allowChatRequest(req)) return json(res, 429, { error: 'AI request limit reached. Try again in a minute.' });
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) return json(res, 413, { error: 'Request is too large.' });

  let input;
  try { input = JSON.parse(await readBody(req)); }
  catch (error) { return json(res, error.message === 'payload_too_large' ? 413 : 400, { error: 'Invalid AI request body.' }); }

  const messages = Array.isArray(input?.messages) ? input.messages.slice(-12) : [];
  const safeMessages = messages
    .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string' && item.content.trim())
    .map(item => ({ role: item.role, content: item.content.trim().slice(0, 3000) }));
  if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== 'user') {
    return json(res, 400, { error: 'A user message is required.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const upstream = await fetch(`${API_BASE}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${API_KEY}`, 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: 700,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...safeMessages]
      })
    });
    if (!upstream.ok) return json(res, 502, { error: 'AI provider request failed. Check server configuration and provider usage limits.' });
    const data = await upstream.json().catch(() => null);
    const answer = data?.choices?.[0]?.message?.content?.trim();
    if (!answer) return json(res, 502, { error: 'AI provider returned no answer.' });
    return json(res, 200, { answer, model: data.model || MODEL });
  } catch (error) {
    return json(res, error.name === 'AbortError' ? 504 : 502, { error: 'AI provider could not be reached.' });
  } finally {
    clearTimeout(timeout);
  }
}

async function serveStatic(req, res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { return json(res, 400, { error: 'Invalid URL path.' }); }
  const relative = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const segments = relative.split(path.sep);
  if (segments[0] === 'server' || segments.some(segment => segment.startsWith('.'))) return json(res, 404, { error: 'Not found.' });
  const filename = path.resolve(ROOT, relative);
  if (filename !== ROOT && !filename.startsWith(`${ROOT}${path.sep}`)) return json(res, 403, { error: 'Forbidden.' });

  try {
    const stats = await fs.promises.stat(filename);
    if (!stats.isFile()) return json(res, 404, { error: 'Not found.' });
    res.writeHead(200, {
      'content-type': MIME_TYPES[path.extname(filename).toLowerCase()] || 'application/octet-stream',
      'content-length': stats.size,
      'cache-control': path.extname(filename) === '.apk' ? 'public, max-age=3600' : 'no-cache',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'x-frame-options': 'DENY',
      'permissions-policy': 'microphone=(self), camera=()'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filename).pipe(res);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return json(res, 404, { error: 'Not found.' });
    return json(res, 500, { error: 'File could not be served.' });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/ai-status') {
    if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
    return json(res, 200, { configured: Boolean(API_KEY), model: API_KEY ? MODEL : null });
  }
  if (url.pathname === '/api/ai-chat') {
    if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed.' });
    return handleChat(req, res);
  }
  if (!['GET', 'HEAD'].includes(req.method)) return json(res, 405, { error: 'Method not allowed.' });
  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => console.log(`HISAB AI server listening on http://localhost:${PORT}`));
