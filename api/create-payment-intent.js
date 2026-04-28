export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { amount, dealId, email, contactName } = req.body;
    const amountInCents = Math.round(parseFloat(amount) * 100);
    const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;

    const params = new URLSearchParams();
    params.append('amount', amountInCents);
    params.append('currency', 'usd');
    params.append('payment_method_types[]', 'card');
    params.append('payment_method_types[]', 'us_bank_account');
    params.append('description', 'Paper Trails Implementation Fee');
    params.append('metadata[dealId]', dealId || '');
    params.append('metadata[contactEmail]', email || '');
    params.append('metadata[contactName]', contactName || '');
    if (email) params.append('receipt_email', email);

    const response = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(STRIPE_SECRET_KEY + ':').toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString()
    });

    const data = await response.json();

    if (data.error) {
      return res.status(400).json({ error: data.error.message });
    }

    return res.status(200).json({
      clientSecret: data.client_secret,
      paymentIntentId: data.id,
      amount: amountInCents
    });

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
