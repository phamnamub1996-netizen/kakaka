import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyBulkToggleToProjects,
  applyBulkUpdateToProjects,
  validateBulkProjectPatch,
} from './bulkProjectOps';
import type { InvestmentProject } from '../types';

function makeProject(id: string, overrides: Partial<InvestmentProject> = {}): InvestmentProject {
  return {
    id,
    brand: 'Vinhomes',
    name: `Dự án ${id}`,
    location: 'Hà Nội',
    scaleText: '100 ha',
    image: '/img.webp',
    badge: 'ĐANG MỞ ĐẦU TƯ • VINHOMES',
    profitRate: '12%',
    profitRateNum: 12,
    durationText: '10 phút',
    durationMinutes: 10,
    durationDays: 10,
    minInvestmentText: '1 Triệu',
    minInvestmentRaw: 1_000_000,
    maxInvestmentRaw: 500_000_000,
    projectValuation: '10.000 Tỷ',
    paymentTerms: 'Thanh toán gốc và lãi sau 10 phút',
    description: 'Mô tả',
    progressPercent: 45,
    isOpen: true,
    ...overrides,
  };
}

test('bật/tắt dự án hàng loạt chỉ ảnh hưởng đúng danh sách dự án đã chọn và cập nhật badge + projectStatuses', () => {
  const list = [
    makeProject('p1', { isOpen: true }),
    makeProject('p2', { isOpen: true }),
    makeProject('p3', { isOpen: false, badge: 'TẠM ĐÓNG • VINHOMES' }),
  ];
  const statuses = { p1: true, p2: true, p3: false };

  const closed = applyBulkToggleToProjects(list, statuses, ['p1', 'p2'], false, 1_000_000);
  assert.equal(closed.updatedCount, 2);
  assert.equal(closed.projects[0].isOpen, false);
  assert.equal(closed.projects[1].isOpen, false);
  assert.equal(closed.projectStatuses.p1, false);
  assert.equal(closed.projectStatuses.p2, false);
  assert.ok(closed.projects[0].badge.startsWith('TẠM ĐÓNG'));

  const opened = applyBulkToggleToProjects(
    closed.projects,
    closed.projectStatuses,
    ['p1', 'p3'],
    true,
    2_000_000,
  );
  assert.equal(opened.updatedCount, 2);
  assert.equal(opened.projects[0].isOpen, true);
  assert.equal(opened.projects[1].isOpen, false);
  assert.equal(opened.projects[2].isOpen, true);
  assert.ok(opened.projects[2].badge.startsWith('ĐANG MỞ ĐẦU TƯ'));
  assert.ok((opened.projects[2].autoCloseAt ?? 0) > 2_000_000);
});

test('sửa thông tin dự án hàng loạt chỉ cập nhật các trường được chỉ định và đồng bộ nhãn kỳ hạn / số tiền tối đa', () => {
  const list = [
    makeProject('p1', { location: 'Hà Nội', minInvestmentRaw: 1_000_000, maxInvestmentRaw: 5_000_000 }),
    makeProject('p2', { location: 'TP.HCM', minInvestmentRaw: 2_000_000, maxInvestmentRaw: 100_000_000 }),
  ];
  const statuses = { p1: true, p2: true };

  assert.equal(validateBulkProjectPatch({}).ok, false);
  assert.equal(validateBulkProjectPatch({ profitRateNum: 0 }).ok, false);
  assert.equal(
    validateBulkProjectPatch({ minInvestmentRaw: 20_000_000, maxInvestmentRaw: 10_000_000 }).ok,
    false,
  );

  const patch = {
    profitRateNum: 18.5,
    durationMinutes: 15,
    minInvestmentRaw: 10_000_000,
    progressPercent: 72,
  };
  assert.equal(validateBulkProjectPatch(patch).ok, true);

  const res = applyBulkUpdateToProjects(list, statuses, ['p1', 'p2'], patch, 3_000_000);
  assert.equal(res.updatedCount, 2);
  assert.equal(res.projects[0].profitRateNum, 18.5);
  assert.equal(res.projects[0].profitRate, '18,5%');
  assert.equal(res.projects[0].durationMinutes, 15);
  assert.equal(res.projects[0].durationText, '15 phút');
  assert.equal(res.projects[0].paymentTerms, 'Thanh toán gốc và lãi sau 15 phút');
  assert.equal(res.projects[0].minInvestmentRaw, 10_000_000);
  assert.equal(res.projects[0].minInvestmentText, '10 Triệu');
  // maxInvestmentRaw phải tự nâng lên >= minInvestmentRaw (10tr)
  assert.equal(res.projects[0].maxInvestmentRaw, 10_000_000);
  // location không nằm trong patch -> giữ nguyên theo từng dự án
  assert.equal(res.projects[0].location, 'Hà Nội');
  assert.equal(res.projects[1].location, 'TP.HCM');
  assert.equal(res.projects[1].progressPercent, 72);
});
