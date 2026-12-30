import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  prepareStateForCloudSync,
  TELEGRAM_BOT_URL,
  TELEGRAM_BOT_USERNAME,
  VINCLUB_SYNC_ENDPOINT,
} from './cloudSyncApi';
import type { VinClubSharedState } from '../data/adminSeed';

test('cấu hình endpoint đồng bộ đa thiết bị và Telegram bot không chứa token nhạy cảm', () => {
  assert.equal(TELEGRAM_BOT_USERNAME, 'troli44444_bot');
  assert.equal(TELEGRAM_BOT_URL, 'https://t.me/troli44444_bot');
  assert.ok(VINCLUB_SYNC_ENDPOINT.includes('/functions/v1/vinclub-sync'));
  assert.equal(/\d{8,}:[A-Za-z0-9_-]{20,}/.test(VINCLUB_SYNC_ENDPOINT), false);
});

test('prepareStateForCloudSync nén giới hạn ảnh quá lớn để tối ưu mạng di động 4G/5G', () => {
  const hugeImg = `data:image/jpeg;base64,${'A'.repeat(300_000)}`;
  const smallImg = 'data:image/jpeg;base64,SMALLOK';
  const mockState = {
    activeUserId: 'u-1',
    users: [
      {
        id: 'u-1',
        history: [
          { id: 'h-1', receiptImage: hugeImg },
          { id: 'h-2', receiptImage: smallImg },
        ],
      },
    ],
    cskhMessages: [
      {
        id: 'm-1',
        userId: 'u-1',
        from: 'user',
        senderName: 'Test',
        text: 'hello',
        timestamp: 1,
        timeLabel: '09:00',
        images: [
          { id: 'i-1', url: hugeImg },
          { id: 'i-2', url: smallImg },
        ],
      },
    ],
    directMessages: [],
    adminAuditLogs: [],
  } as unknown as VinClubSharedState;

  const slim = prepareStateForCloudSync(mockState);
  assert.equal(slim.users[0].history[0].receiptImage, undefined);
  assert.equal(slim.users[0].history[1].receiptImage, smallImg);
  assert.equal(slim.cskhMessages[0].images?.length, 1);
  assert.equal(slim.cskhMessages[0].images?.[0].url, smallImg);
});
