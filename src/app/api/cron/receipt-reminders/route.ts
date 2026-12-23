import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getAdminServices } from '@/lib/firebase-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

interface SaoPauloNow {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

function getSaoPauloNow(date: Date = new Date()): SaoPauloNow {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const getNum = (type: Intl.DateTimeFormatPartTypes, fallback: number) => {
    const val = parts.find((p) => p.type === type)?.value;
    const parsed = val ? Number(val) : NaN;
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  let hour = getNum('hour', 11);
  if (hour === 24) hour = 0;

  return {
    year: getNum('year', date.getUTCFullYear()),
    month: getNum('month', date.getUTCMonth() + 1),
    day: getNum('day', date.getUTCDate()),
    hour,
    minute: getNum('minute', 0),
  };
}

function verifyCronSecret(req: NextRequest): { ok: boolean; status: number; error?: string } {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: 'CRON_SECRET não configurado' };
  }

  const authHeader = req.headers.get('authorization') || '';
  const expected = `Bearer ${secret}`;

  const authBuf = Buffer.from(authHeader, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');

  if (authBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(authBuf, expectedBuf)) {
    return { ok: false, status: 401, error: 'Não autorizado' };
  }

  return { ok: true, status: 200 };
}

async function handleCron(req: NextRequest) {
  try {
    const authCheck = verifyCronSecret(req);
    if (!authCheck.ok) {
      return NextResponse.json({ error: authCheck.error }, { status: authCheck.status });
    }

    const admin = await getAdminServices();
    if (!admin) {
      return NextResponse.json(
        { error: 'Servidor de push não configurado' },
        { status: 503 }
      );
    }
    const tokenGroupSnap = await admin.db.collectionGroup('fcmTokens').get();
    if (tokenGroupSnap.empty) {
      return NextResponse.json({ ok: true, usersChecked: 0, notificationsSent: 0 });
    }

    const tokensByUser = new Map<
      string,
      Array<{ token: string; ref: FirebaseFirestore.DocumentReference }>
    >();
    const seenTokenPerUser = new Map<string, Set<string>>();

    tokenGroupSnap.forEach((docSnap) => {
      const parentUserId = docSnap.ref.parent.parent?.id;
      const tokenVal = docSnap.data()?.token;
      if (!parentUserId || typeof tokenVal !== 'string' || !tokenVal) return;

      if (!tokensByUser.has(parentUserId)) {
        tokensByUser.set(parentUserId, []);
        seenTokenPerUser.set(parentUserId, new Set());
      }
      const userSeen = seenTokenPerUser.get(parentUserId)!;
      if (!userSeen.has(tokenVal)) {
        userSeen.add(tokenVal);
        tokensByUser.get(parentUserId)!.push({ token: tokenVal, ref: docSnap.ref });
      }
    });

    const spNow = getSaoPauloNow();
    const todayUtcEpoch = Date.UTC(spNow.year, spNow.month - 1, spNow.day);
    const spNowTotalMinutes = spNow.hour * 60 + spNow.minute;

    const settingsCache = new Map<string, FirebaseFirestore.DocumentData | null>();
    const entriesDatesCache = new Map<string, Set<string>>();

    const getCongregationSettings = async (targetUserId: string) => {
      if (settingsCache.has(targetUserId)) {
        return settingsCache.get(targetUserId) ?? null;
      }
      const snap = await admin.db
        .collection('users')
        .doc(targetUserId)
        .collection('settings')
        .doc('general')
        .get();
      const data = snap.exists ? snap.data() || null : null;
      settingsCache.set(targetUserId, data);
      return data;
    };

    const getMonthEntryDates = async (targetUserId: string, year: string, month: string) => {
      const cacheKey = `${targetUserId}:${year}-${month}`;
      if (entriesDatesCache.has(cacheKey)) {
        return entriesDatesCache.get(cacheKey)!;
      }
      const entriesSnap = await admin.db
        .collection('users')
        .doc(targetUserId)
        .collection('donations')
        .doc(year)
        .collection('months')
        .doc(month)
        .collection('entries')
        .get();

      const dates = new Set<string>();
      entriesSnap.forEach((d) => {
        const entryDate = d.data()?.date;
        if (typeof entryDate === 'string' && entryDate.trim()) {
          dates.add(entryDate.trim().slice(0, 10));
        }
      });
      entriesDatesCache.set(cacheKey, dates);
      return dates;
    };

    let notificationsSent = 0;
    let usersChecked = 0;

    for (const [subscriberUid, tokenDocs] of tokensByUser.entries()) {
      if (tokenDocs.length === 0) continue;
      usersChecked++;

      try {
        let targetUserId = subscriberUid;
        const memberSnap = await admin.db
          .collection('users')
          .doc(subscriberUid)
          .collection('membership')
          .doc('team')
          .get();

        if (memberSnap.exists) {
          const secId = memberSnap.data()?.secretaryId;
          if (typeof secId === 'string' && secId.trim() && secId.trim() !== subscriberUid) {
            const candidateSecId = secId.trim();
            const teamMemberSnap = await admin.db
              .collection('users')
              .doc(candidateSecId)
              .collection('teamMembers')
              .doc(subscriberUid)
              .get();

            if (teamMemberSnap.exists) {
              const tmData = teamMemberSnap.data();
              if (
                tmData?.status === 'active' &&
                tmData?.secretaryId === candidateSecId &&
                tmData?.helperId === subscriberUid
              ) {
                targetUserId = candidateSecId;
              }
            } else {
              // Compatibilidade com vínculos legados ainda sem doc teamMembers
              const secSettings = await getCongregationSettings(candidateSecId);
              if (secSettings?.helperId === subscriberUid) {
                targetUserId = candidateSecId;
              }
            }
          }
        }

        const settings = await getCongregationSettings(targetUserId);
        if (settings?.receiptRemindersEnabled === false) {
          continue;
        }

        const meetingDays: number[] = Array.isArray(settings?.meetingDays)
          ? settings.meetingDays.filter((d: unknown): d is number => typeof d === 'number')
          : [];
        if (meetingDays.length === 0) {
          continue;
        }

        let startDateStr: string | null = null;
        if (typeof settings?.acceptedTermsAt === 'string' && settings.acceptedTermsAt) {
          const parsedStart = new Date(settings.acceptedTermsAt);
          if (!Number.isNaN(parsedStart.getTime())) {
            const spStart = getSaoPauloNow(parsedStart);
            startDateStr = `${spStart.year}-${String(spStart.month).padStart(2, '0')}-${String(spStart.day).padStart(2, '0')}`;
          }
        }

        const reminderTimeStr =
          typeof settings?.reminderTime === 'string' ? settings.reminderTime : '11:00';
        const [parsedHour, parsedMinute] = reminderTimeStr.split(':').map(Number);
        const targetHour = Number.isFinite(parsedHour) ? parsedHour : 11;
        const targetMinute = Number.isFinite(parsedMinute) ? parsedMinute : 0;
        const targetTotalMinutes = targetHour * 60 + targetMinute;

        for (let offset = 1; offset <= 4; offset++) {
          const meetingDateUtc = new Date(todayUtcEpoch - offset * 24 * 60 * 60 * 1000);
          const dayOfWeek = meetingDateUtc.getUTCDay();
          if (!meetingDays.includes(dayOfWeek)) continue;

          // Se foi ontem (offset === 1), só dispara depois que passou o horário configurado no fuso de São Paulo
          if (offset === 1 && spNowTotalMinutes < targetTotalMinutes) {
            continue;
          }

          const y = String(meetingDateUtc.getUTCFullYear());
          const m = String(meetingDateUtc.getUTCMonth() + 1).padStart(2, '0');
          const d = String(meetingDateUtc.getUTCDate()).padStart(2, '0');
          const dateStr = `${y}-${m}-${d}`;

          if (startDateStr && dateStr < startDateStr) {
            continue;
          }

          const entryDates = await getMonthEntryDates(targetUserId, y, m);
          if (entryDates.has(dateStr)) {
            continue;
          }

          const sentMarkerRef = admin.db
            .collection('users')
            .doc(subscriberUid)
            .collection('sentReminders')
            .doc(dateStr);

          const sentMarkerSnap = await sentMarkerRef.get();
          if (sentMarkerSnap.exists) {
            continue;
          }

          const formattedDate = `${d}/${m}/${y}`;
          const title = '🔔 Recibo Pendente de Lançamento';
          const body = `Você tem recibos pendentes referentes à reunião de ${
            offset === 1 ? `ontem (${formattedDate})` : `dia ${formattedDate}`
          }. Por favor, verifique o Controle de Donativos.`;

          const multicastRes = await admin.messaging.sendEachForMulticast({
            tokens: tokenDocs.map((t) => t.token),
            data: {
              title,
              body,
              url: '/',
              tag: `meeting-${dateStr}`,
              source: 'cron',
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
          multicastRes.responses.forEach((resp, idx) => {
            if (!resp.success && resp.error?.code && INVALID_TOKEN_CODES.has(resp.error.code)) {
              staleDeletions.push(tokenDocs[idx].ref.delete().catch(() => {}));
            }
          });
          if (staleDeletions.length > 0) {
            await Promise.all(staleDeletions);
          }

          if (multicastRes.successCount > 0) {
            notificationsSent += multicastRes.successCount;
            await sentMarkerRef.set(
              {
                dateStr,
                targetUserId,
                sentAt: new Date().toISOString(),
              },
              { merge: true }
            );
          }
        }
      } catch (userErr) {
        console.warn(`Aviso ao processar lembretes para ${subscriberUid}:`, userErr);
      }
    }

    return NextResponse.json({
      ok: true,
      usersChecked,
      notificationsSent,
    });
  } catch (err) {
    console.error('Erro no cron de lembretes de recibo:', err);
    return NextResponse.json(
      { error: 'Falha ao processar lembretes agendados' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  return handleCron(req);
}

export async function POST(req: NextRequest) {
  return handleCron(req);
}
