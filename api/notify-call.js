import webpush from 'web-push';

const VAPID_PUBLIC_KEY =
  process.env.VITE_VAPID_PUBLIC_KEY ||
  'BNfkmmfbUpL_v1_S3algTCF-_6WK8x8MeUVr8rZTx_IcX6S-D_BorEctwO9x1_RoNhrOAEpv0sJilhYnebBR5f4';

const VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY ||
  'qZS6D0Tr40DE2HxXIcS2JKfEzQ5n24RtvL5l8r8dmbM';

try {
  webpush.setVapidDetails(
    'mailto:support@whatsapp-video-call.vercel.app',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
} catch (e) {
  console.warn('VAPID setup warning:', e);
}

export default async function handler(req, res) {
  // CORS support
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch (e) {
        // ignore json parse error if already object
      }
    }

    const { subscriptions, callId, callerName } = body || {};

    if (!subscriptions || !Array.isArray(subscriptions) || subscriptions.length === 0) {
      return res.status(200).json({
        success: true,
        delivered: 0,
        message: 'No push subscriptions provided for callee',
      });
    }

    const payload = JSON.stringify({
      title: `📞 Incoming Call from ${callerName || 'Someone'}`,
      body: `${callerName || 'Someone'} is video calling you. Tap to answer!`,
      callerName: callerName || 'Someone',
      callId,
      url: `/call/${callId}`,
    });

    const sendPromises = subscriptions.map(async (sub) => {
      try {
        if (!sub || !sub.endpoint) return { success: false, reason: 'invalid_sub' };
        await webpush.sendNotification(sub, payload);
        return { success: true };
      } catch (err) {
        console.warn('Push delivery failed for subscription:', err.statusCode, err.message);
        return { success: false, statusCode: err.statusCode, error: err.message };
      }
    });

    const results = await Promise.all(sendPromises);
    const delivered = results.filter((r) => r.success).length;

    return res.status(200).json({
      success: true,
      delivered,
      total: subscriptions.length,
      results,
    });
  } catch (error) {
    console.error('Push notification dispatch error:', error);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}
