import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CSKH_AUTO_CLEAR_MS,
  evaluateCskhAutoClear,
  markUserEnteredCskh,
  markUserLeftCskh,
  readCskhAutoClearState,
} from './cskhAutoClear';
import { mapUserToConversation } from '../components/admin-v2/vinclubAdapter';
import type { AdminUserRecord, CskhChatMessage } from '../types';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

function makeUser(overrides: Partial<AdminUserRecord> = {}): AdminUserRecord {
  return {
    id: 'u-1767000000000',
    fullName: 'LÊ THỊ HỘI VIÊN',
    username: 'hoivien01',
    phone: '0988112233',
    passwordMask: '••••••',
    referralCode: 'V-ECU',
    registeredAt: '2026-12-30 09:00',
    memberCode: 'VC-99001122',
    avatarUrl: null,
    points: 50_000_000,
    dailyInterestEnabled: false,
    info: {
      birthday: '10/10/1996',
      gender: 'Nữ',
      phone: '0988112233',
      cccd: '001196000001',
      email: 'hv@example.com',
      address: 'Hà Nội',
      province: 'Hà Nội',
      occupation: 'Kinh doanh',
    },
    infoLocked: false,
    hasWithdrawPin: false,
    kyc: {
      status: 'unverified',
      frontImage: null,
      backImage: null,
      submittedAt: null,
      approvedAt: null,
    },
    cards: [],
    vouchers: [],
    history: [],
    investments: [],
    interestLogs: [],
    signature: null,
    signedContractIds: [],
    ...overrides,
  };
}

test('auto-clear 10 phút phía User giữ nguyên phản hồi mới của Admin gửi sau mốc 10 phút', () => {
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = { localStorage: createMemoryStorage() };

  try {
    const uid = 'u-autoclear-1';
    const tLeave = 1_700_000_000_000;
    const oldUserMsgTs = tLeave - 60_000; // 1 phút trước khi rời chat
    const adminReplyAfter15MinTs = tLeave + 15 * 60_000; // Admin trả lời phút thứ 15
    const userReturnAt20MinTs = tLeave + 20 * 60_000; // User mở lại chat ở phút thứ 20

    markUserLeftCskh(uid, tLeave);

    // Quay lại sau 5 phút (< 10 phút) -> không xóa tin cũ
    const withinWindow = evaluateCskhAutoClear(uid, tLeave + 5 * 60_000);
    assert.equal(withinWindow.clearedNow, false);
    assert.equal(withinWindow.state.clearedBeforeMs, 0);

    // Quay lại ở phút thứ 20 (>= 10 phút) -> mốc xóa chỉ dừng đúng tại tLeave + 10 phút
    const afterWindow = markUserEnteredCskh(uid, userReturnAt20MinTs);
    assert.equal(afterWindow.clearedNow, true);
    assert.equal(afterWindow.state.clearedBeforeMs, tLeave + CSKH_AUTO_CLEAR_MS);
    assert.equal(afterWindow.state.leftAt, null);

    // Tin cũ trước lúc rời chat bị ẩn 1 chiều phía User
    assert.equal(oldUserMsgTs > afterWindow.state.clearedBeforeMs, false);
    // Tin Admin trả lời sau mốc 10 phút VẪN HIỂN THỊ cho User
    assert.equal(adminReplyAfter15MinTs > afterWindow.state.clearedBeforeMs, true);
    assert.equal(readCskhAutoClearState(uid).clearedBeforeMs, tLeave + CSKH_AUTO_CLEAR_MS);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window: unknown }).window = prevWindow;
    }
  }
});

test('luồng 2 chiều User <-> Admin CSKH hiển thị đủ tin cho cả tài khoản đăng ký mới và tài khoản không bắt đầu bằng u-', () => {
  const customIdUser = makeUser({ id: 'member-custom-99', dailyInterestEnabled: undefined });
  const messages: CskhChatMessage[] = [
    {
      id: 'm1',
      userId: 'member-custom-99',
      from: 'user',
      senderName: customIdUser.fullName,
      text: 'Xin hỗ trợ nạp tiền',
      timestamp: 1000,
      timeLabel: '09:01',
      delivery: undefined,
    },
    {
      id: 'm2',
      userId: 'member-custom-99',
      from: 'admin',
      senderName: 'CSKH VinClub (Admin)',
      text: 'Chào bạn, Admin đang kiểm tra ngay ạ.',
      timestamp: 2000,
      timeLabel: '09:02',
      delivery: undefined,
    },
    {
      id: 'm-other',
      userId: 'u-other',
      from: 'user',
      senderName: 'Người khác',
      text: 'Không được lộ sang phòng này',
      timestamp: 1500,
      timeLabel: '09:01',
      delivery: undefined,
    },
  ];

  const conv = mapUserToConversation(
    customIdUser,
    messages,
    [],
    1,
    { featuredIds: [], savedIds: [], userNotes: {}, deletedMailIds: [], letterMetaById: {} },
  );

  assert.equal(conv.messages.length, 2);
  assert.deepEqual(
    conv.messages.map((m) => [m.id, m.sender, m.text]),
    [
      ['m1', 'user', 'Xin hỗ trợ nạp tiền'],
      ['m2', 'admin', 'Chào bạn, Admin đang kiểm tra ngay ạ.'],
    ],
  );
  assert.equal(conv.unreadCount, 1);
  assert.equal(conv.needsSupport, true);
  // Đồng nhất tuyệt đối với engine tính lãi: undefined phải hiển thị là Tắt (false)
  assert.equal(conv.profile.dailyInterestEnabled, false);
});
