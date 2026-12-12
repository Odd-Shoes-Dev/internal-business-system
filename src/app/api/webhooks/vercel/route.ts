import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

// Relays Vercel's own webhook events (deployment succeeded/failed, etc.) into a Slack
// channel. Vercel's payload isn't shaped for Slack, so this just reformats it into a plain
// { text } message and forwards it to a Slack Incoming Webhook URL - no changes to this repo's
// own data, nothing auth-gated, just a one-way relay. Configure in Vercel's dashboard under
// Webhooks with this route's deployed URL, and set SLACK_WEBHOOK_URL (and optionally
// VERCEL_WEBHOOK_SECRET, from the same Vercel webhook screen) as env vars.

function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha1', secret).update(rawBody).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

function describeEvent(type: string, payload: any): string | null {
  const projectName = payload?.project?.name || payload?.deployment?.name || 'a project';
  const target = payload?.deployment?.target || payload?.target || 'production';
  const url = payload?.deployment?.url ? `https://${payload.deployment.url}` : payload?.url;
  const link = url ? ` — ${url}` : '';

  switch (type) {
    case 'deployment.succeeded':
      return `:white_check_mark: Deployment succeeded for *${projectName}* (${target})${link}`;
    case 'deployment.error':
      return `:x: Deployment *failed* for *${projectName}* (${target})${link}`;
    case 'deployment.canceled':
      return `:no_entry_sign: Deployment canceled for *${projectName}* (${target})`;
    case 'deployment.checks.failed':
      return `:warning: Checks failed for *${projectName}* (${target})${link}`;
    case 'alerts.triggered':
      return `:rotating_light: Vercel alert triggered for *${projectName}*: ${payload?.alert?.message || 'see Vercel dashboard'}`;
    case 'firewall.attack':
      return `:shield: Vercel Firewall blocked an attack on *${projectName}*`;
    default:
      return null;
  }
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  const webhookSecret = process.env.VERCEL_WEBHOOK_SECRET;
  if (webhookSecret) {
    const signature = request.headers.get('x-vercel-signature');
    if (!verifySignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }
  }

  const slackWebhookUrl = process.env.SLACK_WEBHOOK_URL;
  if (!slackWebhookUrl) {
    console.error('Vercel webhook received but SLACK_WEBHOOK_URL is not configured');
    return NextResponse.json({ received: true });
  }

  try {
    const event = JSON.parse(rawBody);
    const text = describeEvent(event?.type, event?.payload);

    if (text) {
      await fetch(slackWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
    }
  } catch (err: any) {
    console.error('Failed to relay Vercel webhook to Slack:', err?.message || err);
  }

  return NextResponse.json({ received: true });
}
