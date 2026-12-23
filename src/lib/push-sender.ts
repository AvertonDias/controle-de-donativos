import type { Messaging } from 'firebase-admin/messaging';

export const INVALID_TOKEN_CODES = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

export interface StoredTokenDoc {
  token: string;
  platform?: string;
  ref: FirebaseFirestore.DocumentReference;
}

export interface SendFcmSplitInput {
  messaging: Messaging;
  tokenDocs: StoredTokenDoc[];
  title: string;
  body: string;
  url?: string;
  tag: string;
  source: 'team' | 'cron';
  androidChannelId: string;
}

export interface SendFcmSplitResult {
  successCount: number;
  failureCount: number;
  staleRemoved: number;
}

const FCM_MULTICAST_LIMIT = 500;

function sanitizeRelativeUrl(raw?: string): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function isNativePlatform(platform?: string): boolean {
  if (!platform) return false;
  const normalized = platform.trim().toLowerCase();
  return normalized === 'android' || normalized === 'ios';
}

/**
 * Envia notificações FCM separando corretamente tokens Web (data + webpush para controle do SW)
 * e tokens nativos Android/iOS (notification + data + android/apns para entrega com o app fechado).
 */
export async function sendFcmMulticastSplit(
  input: SendFcmSplitInput
): Promise<SendFcmSplitResult> {
  const { messaging, tokenDocs, title, body, tag, source, androidChannelId } = input;
  const safeUrl = sanitizeRelativeUrl(input.url);

  const webDocs: StoredTokenDoc[] = [];
  const nativeDocs: StoredTokenDoc[] = [];

  for (const docItem of tokenDocs) {
    if (isNativePlatform(docItem.platform)) {
      nativeDocs.push(docItem);
    } else {
      webDocs.push(docItem);
    }
  }

  let successCount = 0;
  let failureCount = 0;
  const staleDeletions: Promise<unknown>[] = [];

  const handleResponses = (
    batch: StoredTokenDoc[],
    resp: Awaited<ReturnType<Messaging['sendEachForMulticast']>>
  ) => {
    successCount += resp.successCount;
    failureCount += resp.failureCount;
    resp.responses.forEach((item, idx) => {
      if (!item.success && item.error?.code && INVALID_TOKEN_CODES.has(item.error.code)) {
        staleDeletions.push(batch[idx].ref.delete().catch(() => {}));
      }
    });
  };

  for (const batch of chunkArray(webDocs, FCM_MULTICAST_LIMIT)) {
    const resp = await messaging.sendEachForMulticast({
      tokens: batch.map((t) => t.token),
      data: {
        title,
        body,
        url: safeUrl,
        tag,
        source,
      },
      webpush: {
        headers: {
          Urgency: 'high',
          TTL: '86400',
        },
        fcmOptions: {
          link: safeUrl,
        },
      },
    });
    handleResponses(batch, resp);
  }

  for (const batch of chunkArray(nativeDocs, FCM_MULTICAST_LIMIT)) {
    const resp = await messaging.sendEachForMulticast({
      tokens: batch.map((t) => t.token),
      notification: {
        title,
        body,
      },
      data: {
        title,
        body,
        url: safeUrl,
        tag,
        source,
      },
      android: {
        priority: 'high',
        notification: {
          channelId: androidChannelId,
          sound: 'default',
          tag,
          color: '#2563EB',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
          },
        },
      },
    });
    handleResponses(batch, resp);
  }

  if (staleDeletions.length > 0) {
    await Promise.all(staleDeletions);
  }

  return {
    successCount,
    failureCount,
    staleRemoved: staleDeletions.length,
  };
}
