import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAdminServices } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TeamPushSchema = z.object({
  targetUserId: z.string().min(1).max(128),
  type: z.enum(['entry_created', 'entry_confirmed']),
  title: z.string().min(1).max(160),
  message: z.string().min(1).max(400),
  notifId: z.string().max(128).optional(),
  date: z.string().max(32).optional(),
});

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const STATIC_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'https://controle-de-donativos.vercel.app',
]);

function getCorsHeaders(req: NextRequest): Record<string, string> {
  const origin = req.headers.get('origin');
  const configuredOrigin = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, '');
  const vercelOrigin = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';

  let allowedOrigin = '';
  if (
    origin &&
    (STATIC_ALLOWED_ORIGINS.has(origin) ||
      (configuredOrigin && origin === configuredOrigin) ||
      (vercelOrigin && origin === vercelOrigin))
  ) {
    allowedOrigin = origin;
  }

  if (!allowedOrigin) {
    return { Vary: 'Origin' };
  }

  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonWithCors(req: NextRequest, body: unknown, status: number = 200) {
  return NextResponse.json(body, {
    status,
    headers: getCorsHeaders(req),
  });
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 204,
    headers: getCorsHeaders(req),
  });
}

export async function POST(req: NextRequest) {
  const admin = await getAdminServices();
  if (!admin) {
    return jsonWithCors(req, { error: 'Servidor de push não configurado' }, 503);
  }

  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!idToken) {
    return jsonWithCors(req, { error: 'Não autenticado' }, 401);
  }

  let callerUid: string;
  try {
    const decoded = await admin.auth.verifyIdToken(idToken);
    callerUid = decoded.uid;
  } catch {
    return jsonWithCors(req, { error: 'Token inválido' }, 401);
  }

  let bodyRaw: unknown;
  try {
    bodyRaw = await req.json();
  } catch {
    return jsonWithCors(req, { error: 'JSON inválido' }, 400);
  }

  const parsed = TeamPushSchema.safeParse(bodyRaw);
  if (!parsed.success) {
    return jsonWithCors(req, { error: 'Dados inválidos' }, 400);
  }

  const { targetUserId, type, title, message, notifId, date } = parsed.data;

  try {
    const settingsSnap = await admin.db
      .collection('users')
      .doc(targetUserId)
      .collection('settings')
      .doc('general')
      .get();

    const settingsData = settingsSnap.exists ? settingsSnap.data() : undefined;
    const configuredHelperId =
      typeof settingsData?.helperId === 'string'
        ? settingsData.helperId.trim()
        : '';

    let isAuthorizedHelper =
      configuredHelperId !== '' && configuredHelperId === callerUid;

    if (!isAuthorizedHelper && callerUid !== targetUserId) {
      const memberSnap = await admin.db
        .collection('users')
        .doc(callerUid)
        .collection('membership')
        .doc('team')
        .get();
      if (memberSnap.exists && memberSnap.data()?.secretaryId === targetUserId) {
        isAuthorizedHelper = true;
      }
    }

    const isSecretaryCaller = callerUid === targetUserId;
    if (!isSecretaryCaller && !isAuthorizedHelper) {
      return jsonWithCors(req, { error: 'Acesso negado' }, 403);
    }

    const recipientUid = isSecretaryCaller ? configuredHelperId : targetUserId;
    if (!recipientUid || recipientUid === callerUid) {
      return jsonWithCors(req, { ok: true, sent: 0, reason: 'no_recipient' }, 200);
    }

    const tokensSnap = await admin.db
      .collection('users')
      .doc(recipientUid)
      .collection('fcmTokens')
      .get();

    if (tokensSnap.empty) {
      return jsonWithCors(req, { ok: true, sent: 0, reason: 'no_tokens' }, 200);
    }

    const tokenDocs: Array<{ token: string; ref: FirebaseFirestore.DocumentReference }> = [];
    const seenTokens = new Set<string>();

    tokensSnap.forEach((docSnap) => {
      const tokenVal = docSnap.data()?.token;
      if (typeof tokenVal === 'string' && tokenVal.length > 0 && !seenTokens.has(tokenVal)) {
        seenTokens.add(tokenVal);
        tokenDocs.push({ token: tokenVal, ref: docSnap.ref });
      }
    });

    if (tokenDocs.length === 0) {
      return jsonWithCors(req, { ok: true, sent: 0, reason: 'no_tokens' }, 200);
    }

    const tag = notifId
      ? `team-${notifId}`
      : `team-${type}-${date || Date.now()}`;

    const multicastResponse = await admin.messaging.sendEachForMulticast({
      tokens: tokenDocs.map((item) => item.token),
      data: {
        title,
        body: message,
        url: '/',
        tag,
        source: 'team',
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '86400',
        },
        fcmOptions: {
          link: '/',
        },
      },
    });

    const staleDeletions: Promise<unknown>[] = [];
    multicastResponse.responses.forEach((resp, idx) => {
      if (!resp.success && resp.error?.code && INVALID_TOKEN_CODES.has(resp.error.code)) {
        staleDeletions.push(tokenDocs[idx].ref.delete().catch(() => {}));
      }
    });

    if (staleDeletions.length > 0) {
      await Promise.all(staleDeletions);
    }

    return jsonWithCors(
      req,
      {
        ok: true,
        sent: multicastResponse.successCount,
        failed: multicastResponse.failureCount,
      },
      200
    );
  } catch (err) {
    console.error('Erro ao enviar Web Push da equipe:', err);
    return jsonWithCors(req, { error: 'Falha interna ao enviar notificação' }, 500);
  }
}
