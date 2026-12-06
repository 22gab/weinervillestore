const Stripe = require('stripe');

const EU_COUNTRIES = [
  'AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IE',
  'IT','LV','LT','LU','MT','NL','PL','PT','RO','SK','SI','ES','SE'
];

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Metodo non consentito.' });
  }

  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) return res.status(500).json({ error: 'Configurazione pagamenti non completata.' });

  try {
    const { product, country, quantity } = req.body || {};

    if (product !== 'tribal-s') return res.status(400).json({ error: 'Prodotto non valido.' });
    if (!EU_COUNTRIES.includes(country)) return res.status(400).json({ error: 'Paese non supportato.' });

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 5) {
      return res.status(400).json({ error: 'Quantità non valida.' });
    }

    const stripe = new Stripe(secret);
    const isItaly = country === 'IT';
    const shippingAmount = isItaly ? 590 : 990;
    const shippingName = isItaly
      ? 'Spedizione Italia · 5–7 giorni lavorativi'
      : 'Spedizione UE · 5–7 giorni lavorativi';

    const origin = `https://${req.headers.host}`;

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{
        quantity: qty,
        price_data: {
          currency: 'eur',
          unit_amount: 2490,
          product_data: { name: 'Tribal long sleeve WEINERVILLE · Taglia S' }
        }
      }],
      shipping_address_collection: { allowed_countries: [country] },
      shipping_options: [{
        shipping_rate_data: {
          type: 'fixed_amount',
          fixed_amount: { amount: shippingAmount, currency: 'eur' },
          display_name: shippingName,
          delivery_estimate: {
            minimum: { unit: 'business_day', value: 5 },
            maximum: { unit: 'business_day', value: 7 }
          }
        }
      }],
      phone_number_collection: { enabled: true },
      success_url: `${origin}/?ordine=confermato&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?ordine=annullato`,
      metadata: { product: 'tribal-s', size: 'S', selected_country: country }
    });

    return res.status(200).json({ url: session.url });
  } catch (error) {
    console.error('Stripe Checkout error:', error.message);
    return res.status(500).json({ error: 'Errore durante la creazione del pagamento.' });
  }
};
