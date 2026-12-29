// api/stub-log.js
// Relay for Stub, the Q&A assistant on Paper Trails quotes.
// The quote page can't post JSON straight to a HubSpot webhook (the browser
// blocks it), so it posts here and this function forwards the question to the
// "Stub question asked" workflow webhook in the format HubSpot expects.
//
// Optional environment variable in Vercel:
//   STUB_WEBHOOK_URL  the HubSpot webhook URL (defaults to the one below)

const DEFAULT_WEBHOOK =
  'https://api.hubapi.com/automation/v4/webhook-triggers/20636129/fqzMWj2';

function clip(value, max) {
  return String(value == null ? '' : value).trim().slice(0, max);
}

export default async function handler(req, res) {
  // The quote page sends a simple text/plain POST, so no preflight is needed,
  // but answer OPTIONS anyway in case a browser sends one.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  // Body arrives as a JSON string (text/plain) or an already-parsed object.
  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Invalid body' });
  }

  const dealId = clip(body.dealId, 20);
  const question = clip(body.question, 500);
  if (!/^\d+$/.test(dealId) || !question) {
    return res.status(400).json({ error: 'dealId and question are required' });
  }

  const payload = {
    dealId,
    question,
    matched: clip(body.matched, 300) || '(no match)',
    notifyRep: body.notifyRep === true || body.notifyRep === 'true',
    quoteUrl: clip(body.quoteUrl, 500),
    timestamp: clip(body.timestamp, 40) || new Date().toISOString()
  };

  try {
    const hs = await fetch(process.env.STUB_WEBHOOK_URL || DEFAULT_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!hs.ok) {
      console.error('Stub relay: HubSpot webhook returned', hs.status);
      return res.status(502).json({ error: 'Webhook rejected the event' });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Stub relay error:', err);
    return res.status(500).json({ error: 'Relay failed' });
  }
}
