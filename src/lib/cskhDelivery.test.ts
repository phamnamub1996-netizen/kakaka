import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CskhChatMessage } from '../types';
import {
  markCskhDelivery,
  mergeRemoteCskhThread,
  recoverInterruptedCskh,
} from './cskhDelivery';

const msg = (id: string, timestamp: number, extra: Partial<CskhChatMessage> = {}): CskhChatMessage => ({
  id,
  userId: 'A',
  from: 'user',
  senderName: 'A',
  text: id,
  timestamp,
  timeLabel: '10:00',
  ...extra,
});

test('tin gửi lỗi vẫn còn trong phòng khi snapshot máy chủ không chứa tin đó', () => {
  const out = mergeRemoteCskhThread([msg('m1', 1), msg('m2', 2, { delivery: 'failed' })], 'A', [msg('m1', 1)]);
  assert.deepEqual(out.map((m) => [m.id, m.delivery]), [['m1', undefined], ['m2', 'failed']]);
});

test('tin đang gửi bị máy chủ từ chối (biến mất khỏi snapshot) chuyển thành lỗi', () => {
  const out = mergeRemoteCskhThread([msg('m2', 2, { delivery: 'sending' })], 'A', [], new Set(['m2']));
  assert.equal(out[0].delivery, 'failed');
});

test('snapshot đã xác nhận xóa trạng thái đang gửi và không nhân đôi tin', () => {
  const out = mergeRemoteCskhThread([msg('m2', 2, { delivery: 'sending' })], 'A', [msg('m2', 2)]);
  assert.equal(out.length, 1);
  assert.equal(out[0].delivery, undefined);
});

test('tin đã gửi bị quản trị viên xóa thì biến mất, phòng khác không đổi', () => {
  const other = msg('b1', 1, { userId: 'B' });
  const out = mergeRemoteCskhThread([msg('m1', 2), other], 'A', []);
  assert.deepEqual(out, [other]);
});

test('ảnh cục bộ được giữ khi bản máy chủ chưa có ảnh', () => {
  const images = [{ id: 'i', url: 'data:x', name: 'x' }];
  const out = mergeRemoteCskhThread([msg('m1', 1, { images })], 'A', [msg('m1', 1)]);
  assert.deepEqual(out[0].images, images);
});

test('đánh dấu trạng thái chỉ đúng tin được chọn', () => {
  const out = markCskhDelivery([msg('m1', 1), msg('m2', 2)], 'm2', 'failed');
  assert.deepEqual(out.map((m) => m.delivery), [undefined, 'failed']);
});

test('tin đang gửi dở khi tải lại trang chuyển thành lỗi để có thể gửi lại', () => {
  const out = recoverInterruptedCskh([msg('m1', 1), msg('m2', 2, { delivery: 'sending' })]);
  assert.deepEqual(out.map((m) => m.delivery), [undefined, 'failed']);
});
