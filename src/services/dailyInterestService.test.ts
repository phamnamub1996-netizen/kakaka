import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyDailyInterestBatch,
  applyDailyInterestToUserRecord,
  computeDailyInterest,
  computeLockedProjectBalance,
  getTierForAvailableBalance,
  getVietnamTimeInfo,
} from './dailyInterestService';
import type { AdminUserRecord } from '../types';

function makeUser(overrides: Partial<AdminUserRecord> = {}): AdminUserRecord {
  return {
    id: 'u-test-1',
    fullName: 'NGUYỄN VĂN TEST',
    username: 'test.user',
    phone: '0901234567',
    passwordMask: '••••••',
    referralCode: 'V-ECU',
    registeredAt: '2026-12-01 09:00',
    memberCode: 'VC-10000001',
    avatarUrl: null,
    points: 100_000_000,
    availableBalance: 100_000_000,
    lockedProjectBalance: 0,
    totalProfitAccumulated: 0,
    lastInterestDate: null,
    dailyInterestEnabled: true,
    info: {
      birthday: '01/01/1995',
      gender: 'Nam',
      phone: '0901234567',
      cccd: '001095000001',
      email: 'test@example.com',
      address: 'Hà Nội',
      province: 'Hà Nội',
      occupation: 'Kỹ sư',
    },
    infoLocked: false,
    hasWithdrawPin: false,
    kyc: {
      status: 'verified',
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

// 08:30 GMT+7 = 01:30 UTC
const BEFORE_CUTOFF_DATE = new Date('2026-12-30T01:30:00.000Z');
// 09:00 GMT+7 = 02:00 UTC
const AT_CUTOFF_DATE = new Date('2026-12-30T02:00:00.000Z');
// 09:15 GMT+7 ngày hôm sau = 02:15 UTC
const NEXT_DAY_AFTER_CUTOFF = new Date('2026-12-31T02:15:00.000Z');

test('tính lãi suất chuẩn theo 4 hạng thẻ (Member 0.2%, Gold 0.4%, Platinum 0.8%, Diamond 1.2%)', () => {
  assert.deepEqual(computeDailyInterest(500_000_000), {
    tier: 'member',
    baseBalance: 500_000_000,
    rate: 0.2,
    amount: 1_000_000,
  });
  assert.deepEqual(computeDailyInterest(1_000_000_000), {
    tier: 'gold',
    baseBalance: 1_000_000_000,
    rate: 0.4,
    amount: 4_000_000,
  });
  assert.deepEqual(computeDailyInterest(3_000_000_000), {
    tier: 'platinum',
    baseBalance: 3_000_000_000,
    rate: 0.8,
    amount: 24_000_000,
  });
  assert.deepEqual(computeDailyInterest(8_000_000_000), {
    tier: 'diamond',
    baseBalance: 8_000_000_000,
    rate: 1.2,
    amount: 96_000_000,
  });
});

test('kiểm tra múi giờ Asia/Ho_Chi_Minh và mốc cutoff 09:00 sáng', () => {
  const before = getVietnamTimeInfo(BEFORE_CUTOFF_DATE);
  assert.equal(before.dateKey, '2026-12-30');
  assert.equal(before.hour, 8);
  assert.equal(before.isAfterCutoff, false);

  const atNine = getVietnamTimeInfo(AT_CUTOFF_DATE);
  assert.equal(atNine.dateKey, '2026-12-30');
  assert.equal(atNine.hour, 9);
  assert.equal(atNine.isAfterCutoff, true);
});

test('chặn tự động chốt lãi trước 09:00 GMT+7 nhưng cho phép Admin forceBeforeCutoff', () => {
  const user = makeUser({ points: 100_000_000, dailyInterestEnabled: true });

  const blocked = applyDailyInterestToUserRecord(user, {
    now: BEFORE_CUTOFF_DATE,
    triggeredBy: 'member_sync',
    forceBeforeCutoff: false,
  });
  assert.equal(blocked.changed, false);
  assert.equal(blocked.result.status, 'before_cutoff');
  assert.equal(blocked.user.points, 100_000_000);

  const forcedByAdmin = applyDailyInterestToUserRecord(user, {
    now: BEFORE_CUTOFF_DATE,
    triggeredBy: 'admin',
    forceBeforeCutoff: true,
  });
  assert.equal(forcedByAdmin.changed, true);
  assert.equal(forcedByAdmin.result.status, 'paid');
  assert.equal(forcedByAdmin.result.amount, 200_000);
  assert.equal(forcedByAdmin.user.points, 100_200_000);
  assert.ok(forcedByAdmin.notice);
});

test('chỉ tính lãi trên availableBalance, tuyệt đối không cộng lockedProjectBalance', () => {
  const user = makeUser({
    points: 200_000_000,
    availableBalance: 200_000_000,
    lockedProjectBalance: 5_000_000_000,
    investments: [
      {
        id: 'inv-1',
        projectId: 'proj-1',
        projectName: 'Vinhomes',
        brand: 'Vinhomes',
        amount: 5_000_000_000,
        profitRateStr: '8%/kỳ',
        expectedProfit: 400_000_000,
        durationText: '30 phút',
        startDate: '2026-12-30',
        maturityDate: '2026-12-30 10:00',
        status: 'active',
        contractCode: 'HD-001',
        reconciliationCode: 'DS-001',
        reconciliationStatus: 'reconciled',
        image: '',
        paymentMethod: 'vpoint',
        paymentTerms: '',
        signedAt: Date.now(),
      },
    ],
  });

  assert.equal(computeLockedProjectBalance(user.investments), 5_000_000_000);

  const outcome = applyDailyInterestToUserRecord(user, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'member_sync',
  });

  assert.equal(outcome.changed, true);
  assert.equal(outcome.result.tier, 'member');
  assert.equal(outcome.result.baseBalance, 200_000_000);
  assert.equal(outcome.result.amount, 400_000); // 0.2% của 200M, không tính trên 5B đang khóa
  assert.equal(outcome.user.points, 200_400_000);
  assert.equal(outcome.user.availableBalance, 200_400_000);
});

test('tôn trọng hạng thẻ do Admin ấn định (tierLockedByAdmin) và tự nâng hạng khi không khóa', () => {
  // User chỉ có 100M (Member) nhưng Admin khóa hạng Diamond (1.2%)
  const lockedDiamond = makeUser({
    points: 100_000_000,
    tier: 'diamond',
    tierLockedByAdmin: true,
    dailyInterestEnabled: true,
  });
  const resLocked = applyDailyInterestToUserRecord(lockedDiamond, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'admin',
  });
  assert.equal(resLocked.result.tier, 'diamond');
  assert.equal(resLocked.result.rate, 1.2);
  assert.equal(resLocked.result.amount, 1_200_000);
  assert.equal(resLocked.user.tier, 'diamond');

  // User có 999M (Member), sau khi cộng 0.2% = 1.998M -> 1.000.998.000 >= 1 tỷ -> tự nâng lên Gold
  const nearGold = makeUser({
    points: 999_000_000,
    tier: 'member',
    tierLockedByAdmin: false,
    dailyInterestEnabled: true,
  });
  const resAuto = applyDailyInterestToUserRecord(nearGold, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'cron',
  });
  assert.equal(resAuto.result.tier, 'member');
  assert.equal(resAuto.result.amount, 1_998_000);
  assert.equal(resAuto.user.points, 1_000_998_000);
  assert.equal(resAuto.user.tier, getTierForAvailableBalance(1_000_998_000));
  assert.equal(resAuto.user.tier, 'gold');
});

test('chống cộng trùng tuyệt đối trong cùng ngày (idempotency giữa User, Admin và Cron) và cộng lãi kép sang ngày mới', () => {
  const user = makeUser({ points: 100_000_000, dailyInterestEnabled: true });

  // Lần 1: luồng User chạy lúc 09:00
  const first = applyDailyInterestToUserRecord(user, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'member_sync',
  });
  assert.equal(first.changed, true);
  assert.equal(first.result.status, 'paid');
  assert.equal(first.user.points, 100_200_000);
  assert.equal(first.user.lastInterestDate, '2026-12-30');
  assert.equal(first.user.interestLogs?.length, 1);
  assert.equal(first.user.history.length, 1);

  // Lần 2: Admin bấm "Chốt lãi ngay" trong cùng ngày -> phải trả về already_processed, không cộng trùng
  const second = applyDailyInterestToUserRecord(first.user, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'admin',
    forceBeforeCutoff: true,
  });
  assert.equal(second.changed, false);
  assert.equal(second.result.status, 'already_processed');
  assert.equal(second.user.points, 100_200_000);
  assert.equal(second.user.interestLogs?.length, 1);

  // Lần 3: Ngày hôm sau (2026-12-31 sau 09:00) -> cộng lãi kép trên số dư mới 100.200.000
  const nextDay = applyDailyInterestToUserRecord(second.user, {
    now: NEXT_DAY_AFTER_CUTOFF,
    triggeredBy: 'cron',
  });
  assert.equal(nextDay.changed, true);
  assert.equal(nextDay.result.status, 'paid');
  assert.equal(nextDay.result.baseBalance, 100_200_000);
  assert.equal(nextDay.result.amount, 200_400);
  assert.equal(nextDay.user.points, 100_400_400);
  assert.equal(nextDay.user.totalProfitAccumulated, 400_400);
  assert.equal(nextDay.user.interestLogs?.length, 2);
});

test('tài khoản tắt hoặc chưa bật dailyInterestEnabled (false/undefined) đều bị bỏ qua nhất quán', () => {
  const disabledUser = makeUser({ id: 'u-off', dailyInterestEnabled: false });
  const undefinedUser = makeUser({ id: 'u-undef', dailyInterestEnabled: undefined });

  const r1 = applyDailyInterestToUserRecord(disabledUser, { now: AT_CUTOFF_DATE });
  const r2 = applyDailyInterestToUserRecord(undefinedUser, { now: AT_CUTOFF_DATE });
  assert.equal(r1.changed, false);
  assert.equal(r1.result.status, 'skipped');
  assert.equal(r2.changed, false);
  assert.equal(r2.result.status, 'skipped');
});

test('chốt lãi hàng loạt Admin (applyDailyInterestBatch) đồng bộ đúng nhiều hội viên và thông báo biến động số dư', () => {
  const users = [
    makeUser({ id: 'u-1', points: 100_000_000, dailyInterestEnabled: true }),
    makeUser({ id: 'u-2', points: 1_000_000_000, dailyInterestEnabled: true }),
    makeUser({ id: 'u-3', points: 500_000_000, dailyInterestEnabled: false }),
    makeUser({ id: 'u-4', points: 0, dailyInterestEnabled: true }),
  ];

  const batch = applyDailyInterestBatch(users, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'admin',
    forceBeforeCutoff: true,
  });

  assert.equal(batch.changed, true);
  assert.equal(batch.summary.totalUsers, 3); // chỉ 3 user bật lãi
  assert.equal(batch.summary.creditedCount, 2); // u-1 (+200k) và u-2 (+4M)
  assert.equal(batch.summary.skippedCount, 1); // u-4 có số dư 0
  assert.equal(batch.summary.alreadyProcessedCount, 0);
  assert.equal(batch.summary.totalInterestPaid, 4_200_000);
  assert.equal(batch.notices.length, 2);
  assert.equal(batch.users[0].points, 100_200_000);
  assert.equal(batch.users[1].points, 1_004_000_000);
  assert.equal(batch.users[2].points, 500_000_000); // tắt lãi -> giữ nguyên
  assert.equal(batch.users[3].lastInterestDate, '2026-12-30');

  // Chạy batch lần 2 trong cùng ngày -> idempotent 100%
  const replay = applyDailyInterestBatch(batch.users, {
    now: AT_CUTOFF_DATE,
    triggeredBy: 'admin',
    forceBeforeCutoff: true,
  });
  assert.equal(replay.changed, false);
  assert.equal(replay.summary.creditedCount, 0);
  assert.equal(replay.summary.alreadyProcessedCount, 3);
  assert.equal(replay.notices.length, 0);
});
