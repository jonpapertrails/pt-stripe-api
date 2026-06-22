// /api/check-fee-status.js
//
// Reads the `implementation_fee_paid` property on a HubSpot deal server-side
// and returns { paid: true|false }. Keeps the HubSpot private-app token off
// the client. Deploy this alongside your existing create-payment-intent function
// in the same Vercel project.
//
// REQUIRED ENV VAR (set in Vercel project settings):
//   HUBSPOT_PRIVATE_APP_TOKEN  — a private app token with crm.objects.deals.read
//
// Your existing create-payment-intent function likely already uses a HubSpot or
// Stripe token from env vars; add HUBSPOT_PRIVATE_APP_TOKEN there the same way.

export default async function handler(req, res) {
  // ── CORS ──────────────────────────────────────────────────
  // Mirror whatever your create-payment-intent function uses. '*' is simplest;
  // tighten to your quote domain if you prefer.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  try {
    // Vercel parses JSON bodies automatically for most setups; guard either way.
    var body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    body = body || {};

    var dealId = (body.dealId || '').toString().trim();
    if (!dealId) {
      res.status(400).json({ error: 'Missing dealId' });
      return;
    }

    var token = process.env.HUBSPOT_PRIVATE_APP_TOKEN;
    if (!token) {
      // Fail OPEN intentionally: if we can't check, better to let the modal
      // decide via its other guards than to wrongly suppress a real payment.
      res.status(200).json({ paid: false, error: 'No token configured' });
      return;
    }

    var url = 'https://api.hubapi.com/crm/v3/objects/deals/' + encodeURIComponent(dealId)
      + '?properties=implementation_fee_paid';

    var hsRes = await fetch(url, {
      method: 'GET',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/json'
      }
    });

    if (!hsRes.ok) {
      // Fail OPEN — don't suppress the modal just because the lookup failed.
      res.status(200).json({ paid: false, error: 'HubSpot lookup failed (' + hsRes.status + ')' });
      return;
    }

    var data = await hsRes.json();
    var raw = data && data.properties ? data.properties.implementation_fee_paid : null;

    // `implementation_fee_paid` is a HubSpot "Multiple checkboxes" property.
    // The API returns selected options as a semicolon-delimited string, e.g.
    // "Yes", "No", or (if both were ever checked) "Yes;No". So we split on ';'
    // and treat the fee as PAID if "Yes" is among the selected options.
    // Internal option values are exactly "Yes" and "No".
    var paid = false;
    if (raw !== null && raw !== undefined) {
      var parts = raw.toString().split(';');
      for (var i = 0; i < parts.length; i++) {
        var v = parts[i].trim().toLowerCase();
        if (v === 'yes') { paid = true; break; }
      }
    }

    res.status(200).json({ paid: paid });

  } catch (err) {
    // Fail OPEN on any unexpected error.
    res.status(200).json({ paid: false, error: 'Unexpected error' });
  }
}
