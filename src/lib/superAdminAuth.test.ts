import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ADMIN_LOGIN_USERNAME,
  hashAccountPassword,
  hasSuperAdminPrivilege,
  isReservedAdminUsername,
  isSuperAdminUsername,
  SUPER_ADMIN_PERMISSIONS,
  SUPER_ADMIN_ROLE,
  SUPER_ADMIN_USERNAME,
  validateAdminPasswordResetInput,
  validateRegistrationInput,
  verifyAccountPassword,
  verifySuperAdminCredentials,
} from './passwordAuth';

test('tài khoản Super Admin leo1102 được đăng ký duy nhất và không phân biệt hoa thường username', () => {
  assert.equal(SUPER_ADMIN_USERNAME, 'leo1102');
  assert.equal(ADMIN_LOGIN_USERNAME, 'leo1102');
  assert.equal(isSuperAdminUsername('leo1102'), true);
  assert.equal(isSuperAdminUsername('LEO1102'), true);
  assert.equal(isSuperAdminUsername('  Leo1102  '), true);
  assert.equal(isSuperAdminUsername('admin'), false);
  assert.equal(isReservedAdminUsername('leo1102'), true);
});

test('từ chối sai mật khẩu hoặc tài khoản không phải Super Admin', async () => {
  assert.equal(await verifySuperAdminCredentials('leo1102', 'wrongpass'), false);
  assert.equal(await verifySuperAdminCredentials('leo1102', ''), false);
  assert.equal(await verifySuperAdminCredentials('admin', 'any-password'), false);
  assert.equal(await verifySuperAdminCredentials('nam.nguyen', '123456'), false);
});

test('hàm băm PBKDF2-SHA256 xác thực chính xác mật khẩu hợp lệ và từ chối mật khẩu sai', async () => {
  const sampleSecret = 'sample-pass-987654';
  const hashed = await hashAccountPassword(sampleSecret);
  assert.ok(hashed.startsWith('pbkdf2_sha256$'));
  assert.equal(await verifyAccountPassword(sampleSecret, hashed), true);
  assert.equal(await verifyAccountPassword('wrong-pass-000000', hashed), false);
});

test('chặn hội viên thường đăng ký trùng tên tài khoản Super Admin leo1102', () => {
  const res = validateRegistrationInput({
    fullName: 'Người Dùng Giả Mạo',
    username: 'leo1102',
    password: '123456',
    confirmPassword: '123456',
    referralCode: 'V-ECU',
  });
  assert.equal(res.ok, false);
});

test('Super Admin sở hữu toàn bộ quyền hạn tối cao trên hệ thống', () => {
  assert.equal(hasSuperAdminPrivilege(SUPER_ADMIN_ROLE, 'leo1102'), true);
  assert.equal(hasSuperAdminPrivilege('member', 'leo1102'), false);
  assert.equal(hasSuperAdminPrivilege(SUPER_ADMIN_ROLE, 'other_user'), false);

  const required = [
    'all',
    'approve_deposit',
    'reject_deposit',
    'approve_withdraw',
    'reject_withdraw',
    'adjust_balance',
    'manage_daily_interest',
    'run_daily_interest_batch',
    'manage_tiers',
    'manage_kyc',
    'manage_users',
    'reset_user_password',
    'delete_users',
    'lock_accounts',
    'lock_withdraw',
    'manage_projects',
    'manage_contracts',
    'manage_cskh',
    'send_broadcast',
    'manage_referral_codes',
    'view_audit_logs',
  ] as const;

  for (const perm of required) {
    assert.ok(SUPER_ADMIN_PERMISSIONS.includes(perm), `Thiếu quyền ${perm}`);
  }
});

test('kiểm tra hợp lệ & thay thế mật khẩu đăng nhập 6 chữ số của hội viên bởi Quản trị viên', async () => {
  assert.equal(
    validateAdminPasswordResetInput({ newPassword: '12345', confirmPassword: '12345' }).ok,
    false,
  );
  assert.equal(
    validateAdminPasswordResetInput({ newPassword: 'abcdef', confirmPassword: 'abcdef' }).ok,
    false,
  );
  assert.equal(
    validateAdminPasswordResetInput({ newPassword: '246810', confirmPassword: '135790' }).ok,
    false,
  );
  assert.equal(
    validateAdminPasswordResetInput({ newPassword: '246810', confirmPassword: '246810' }).ok,
    true,
  );

  const oldHash = await hashAccountPassword('112233');
  const newHash = await hashAccountPassword('246810');
  assert.notEqual(newHash, oldHash);
  assert.equal(await verifyAccountPassword('112233', newHash), false);
  assert.equal(await verifyAccountPassword('246810', newHash), true);
});
