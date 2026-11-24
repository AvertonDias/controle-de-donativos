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

export async function POST(req: NextRequest) {
  const admin = await getAdminServices();
  if (!admin) {
    return NextResponse.json(
      { error: 'Servidor de push não configurado' },
      { status: 503 }
    );
  }

  const authHeader = req.headers.get('authorization') || '';
  const idToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';

  if (!idToken) {
    return NextResponse.json({ error: 'Não autenticado' }, { status: 401 });
  }

  let callerUid: string;
  try {
    const decoded = await admin.auth.verifyIdToken(idToken);
    callerUid = decoded.uid;
  } catch {
    return NextResponse.json({ error: 'Token inválido' }, { status: 401 });
  }

  let bodyRaw: unknown;
  try {
    bodyRaw = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const parsed = TeamPushSchema.safeParse(bodyRaw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Dados inválidos' },
      { status: 400 }
    );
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
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
    }

    const recipientUid = isSecretaryCaller ? configuredHelperId : targetUserId;
    if (!recipientUid || recipientUid === callerUid) {
      return NextResponse.json({ ok: true, sent: 0, reason: 'no_recipient' });
    }

    const tokensSnap = await admin.db
      .collection('users')
      .doc(recipientUid)
      .collection('fcmTokens')
      .get();

    if (tokensSnap.empty) {
      return NextResponse.json({ ok: true, sent: 0, reason: 'no_tokens' });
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
      return NextResponse.json({ ok: true, sent: 0, reason: 'no_tokens' });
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

    return NextResponse.json({
      ok: true,
      sent: multicastResponse.successCount,
      failed: multicastResponse.failureCount,
    });
  } catch (err) {
    console.error('Erro ao enviar Web Push da equipe:', err);
    return NextResponse.json(
      { error: 'Falha interna ao enviar notificação' },
      { status: 500 }
    );
  }
}
