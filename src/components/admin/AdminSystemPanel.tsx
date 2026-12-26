import { useMemo, useState, type FormEvent } from 'react';
import {
  Cloud,
  Download,
  History,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { downloadCsvFile } from '../../lib/csvExport';
import { formatDate } from '../../lib/format';
import { normalizeReferralCode } from '../../lib/passwordAuth';
import type { AdminAuditLogRecord, AdminUserRecord, ReferralConfig } from '../../types';

interface AdminSystemPanelProps {
  users: AdminUserRecord[];
  referralConfig: ReferralConfig;
  auditLogs: AdminAuditLogRecord[];
  isFirebaseAdmin: boolean;
  onUpdateReferralConfig: (next: ReferralConfig) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
  onNotify: (text: string) => void;
}

const ACTION_LABELS: Record<string, { label: string; badgeCls: string }> = {
  approve_tx: { label: 'Duyệt Nạp/Rút', badgeCls: 'bg-emerald-50 text-emerald-700' },
  reject_tx: { label: 'Từ chối Nạp/Rút', badgeCls: 'bg-rose-50 text-rose-700' },
  adjust_balance: { label: 'Điều chỉnh VNĐ', badgeCls: 'bg-cyan-50 text-[#083a56]' },
  approve_kyc: { label: 'Duyệt KYC', badgeCls: 'bg-emerald-50 text-emerald-700' },
  reject_kyc: { label: 'Từ chối KYC', badgeCls: 'bg-rose-50 text-rose-700' },
  settle_contract: { label: 'Tất toán HĐ', badgeCls: 'bg-indigo-50 text-indigo-700' },
  toggle_interest: { label: 'Bật/tắt lãi 09:00', badgeCls: 'bg-amber-50 text-amber-700' },
  run_interest_batch: { label: 'Chốt lãi 09:00', badgeCls: 'bg-amber-50 text-amber-700' },
  project_update: { label: 'Gói dự án', badgeCls: 'bg-sky-50 text-sky-700' },
  broadcast_message: { label: 'Gửi Thông báo', badgeCls: 'bg-purple-50 text-purple-700' },
  quick_replies_update: { label: 'Tin nhắn nhanh', badgeCls: 'bg-teal-50 text-teal-700' },
  referral_config_update: { label: 'Mã giới thiệu', badgeCls: 'bg-slate-100 text-slate-700' },
  update_tier: { label: 'Đổi hạng thẻ', badgeCls: 'bg-amber-50 text-amber-800' },
  toggle_account_lock: { label: 'Khóa/Mở tài khoản', badgeCls: 'bg-rose-50 text-rose-700' },
  toggle_withdraw_lock: { label: 'Khóa/Mở rút tiền', badgeCls: 'bg-orange-50 text-orange-700' },
};

function formatAuditTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export default function AdminSystemPanel({
  users,
  referralConfig,
  auditLogs,
  isFirebaseAdmin,
  onUpdateReferralConfig,
  onNotify,
}: AdminSystemPanelProps) {
  const [newCode, setNewCode] = useState('');
  const [savingRef, setSavingRef] = useState(false);
  const [logSearch, setLogSearch] = useState('');
  const [logActionFilter, setLogActionFilter] = useState<string>('all');

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (logActionFilter !== 'all' && log.action !== logActionFilter) return false;
      if (!q) return true;
      return (
        log.summary.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        (log.targetLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [auditLogs, logSearch, logActionFilter]);

  const handleAddCode = async (event: FormEvent) => {
    event.preventDefault();
    const cleaned = normalizeReferralCode(newCode);
    if (!cleaned || cleaned.length < 3 || cleaned.length > 32) {
      onNotify('Mã giới thiệu cần từ 3 đến 32 ký tự');
      return;
    }
    if (referralConfig.codes.includes(cleaned)) {
      onNotify(`Mã "${cleaned}" đã tồn tại trong danh sách`);
      return;
    }
    if (referralConfig.codes.length >= 20) {
      onNotify('Tối đa 20 mã giới thiệu hoạt động cùng lúc');
      return;
    }
    setSavingRef(true);
    try {
      const res = await onUpdateReferralConfig({
        ...referralConfig,
        codes: [...referralConfig.codes, cleaned],
      });
      if (res.ok) {
        setNewCode('');
        onNotify(
          res.synced
            ? `Đã thêm mã "${cleaned}" và đồng bộ Firestore`
            : `Đã thêm mã "${cleaned}" (lưu cục bộ)`,
        );
      } else if (res.error) {
        onNotify(res.error);
      }
    } finally {
      setSavingRef(false);
    }
  };

  const handleRemoveCode = async (code: string) => {
    if (referralConfig.codes.length <= 1) {
      onNotify('Cần giữ lại ít nhất 1 mã giới thiệu hợp lệ');
      return;
    }
    setSavingRef(true);
    try {
      const res = await onUpdateReferralConfig({
        ...referralConfig,
        codes: referralConfig.codes.filter((c) => c !== code),
      });
      if (res.ok) {
        onNotify(`Đã xóa mã giới thiệu "${code}"`);
      } else if (res.error) {
        onNotify(res.error);
      }
    } finally {
      setSavingRef(false);
    }
  };

  const handleToggleRequired = async () => {
    setSavingRef(true);
    try {
      const nextRequired = !referralConfig.required;
      const res = await onUpdateReferralConfig({
        ...referralConfig,
        required: nextRequired,
      });
      if (res.ok) {
        onNotify(
          nextRequired
            ? 'Đã bật bắt buộc nhập mã giới thiệu khi đăng ký'
            : 'Đã chuyển mã giới thiệu sang tùy chọn khi đăng ký',
        );
      } else if (res.error) {
        onNotify(res.error);
      }
    } finally {
      setSavingRef(false);
    }
  };

  const exportUsersCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadCsvFile(
      `vinclub-hoi-vien-${today}.csv`,
      [
        'Mã hội viên',
        'Họ và tên',
        'Tên tài khoản',
        'Số điện thoại',
        'Mã giới thiệu',
        'Số dư khả dụng (VNĐ)',
        'Vốn khóa dự án (VNĐ)',
        'Tổng lãi lũy kế (VNĐ)',
        'Trạng thái KYC',
        'Lãi 09:00',
        'Ngày đăng ký',
      ],
      users.map((u) => [
        u.memberCode,
        u.fullName,
        u.username,
        u.phone,
        u.referralCode ?? '',
        u.availableBalance ?? u.points,
        u.lockedProjectBalance ?? 0,
        u.totalProfitAccumulated ?? 0,
        u.kyc.status,
        u.dailyInterestEnabled ? 'Bật' : 'Tắt',
        u.registeredAt,
      ]),
    );
    onNotify(`Đã xuất danh sách ${users.length} hội viên ra tệp CSV`);
  };

  const exportTransactionsCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const rows: unknown[][] = [];
    users.forEach((u) => {
      u.history.forEach((h) => {
        rows.push([
          h.txCode ?? h.id,
          u.fullName,
          u.username,
          h.kind ?? 'other',
          h.title,
          h.points,
          h.status ?? 'completed',
          formatDate(h.date),
          h.time ?? '',
          h.channel ?? '',
          h.note ?? '',
        ]);
      });
    });
    downloadCsvFile(
      `vinclub-giao-dich-${today}.csv`,
      [
        'Mã GD',
        'Hội viên',
        'Tài khoản',
        'Loại',
        'Nội dung',
        'Số tiền (VNĐ)',
        'Trạng thái',
        'Ngày',
        'Giờ',
        'Kênh',
        'Ghi chú',
      ],
      rows,
    );
    onNotify(`Đã xuất ${rows.length} dòng lịch sử giao dịch ra tệp CSV`);
  };

  const exportContractsCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const rows: unknown[][] = [];
    users.forEach((u) => {
      u.investments.forEach((inv) => {
        rows.push([
          inv.contractCode,
          inv.reconciliationCode,
          u.fullName,
          u.username,
          inv.brand,
          inv.projectName,
          inv.amount,
          inv.expectedProfit,
          inv.profitRateStr,
          inv.startDate,
          inv.maturityDate,
          inv.status === 'completed' ? 'Đã tất toán' : 'Đang chạy',
        ]);
      });
    });
    downloadCsvFile(
      `vinclub-hop-dong-${today}.csv`,
      [
        'Mã hợp đồng',
        'Mã đối soát',
        'Hội viên',
        'Tài khoản',
        'Hệ sinh thái',
        'Dự án',
        'Vốn gốc (VNĐ)',
        'Lợi nhuận dự kiến (VNĐ)',
        'Tỷ suất',
        'Ngày bắt đầu',
        'Ngày đáo hạn',
        'Trạng thái',
      ],
      rows,
    );
    onNotify(`Đã xuất ${rows.length} hợp đồng đầu tư ra tệp CSV`);
  };

  return (
    <div className="space-y-5">
      {/* Hàng 1: Mã giới thiệu động & Xuất báo cáo CSV */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Quản lý mã giới thiệu động */}
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
                <KeyRound size={17} className="text-[#077d8e]" />
                <span>Quản lý Mã giới thiệu đăng ký</span>
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Hội viên đăng ký mới cần nhập một trong các mã hợp lệ bên dưới.
              </p>
            </div>
            {isFirebaseAdmin && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                <Cloud size={12} />
                Đồng bộ Cloud
              </span>
            )}
          </div>

          <div className="mt-3.5 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <p className="text-[13px] font-semibold text-slate-800">
                Bắt buộc nhập mã khi đăng ký
              </p>
              <p className="text-[11.5px] text-slate-500">
                {referralConfig.required
                  ? 'Chỉ cho phép đăng ký nếu khớp danh sách mã'
                  : 'Cho phép để trống mã giới thiệu khi đăng ký'}
              </p>
            </div>
            <button
              type="button"
              disabled={savingRef}
              onClick={() => void handleToggleRequired()}
              className={`h-8 rounded-lg px-3 text-[12px] font-semibold transition ${
                referralConfig.required
                  ? 'bg-[#077d8e] text-white hover:bg-[#083a56]'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              {referralConfig.required ? 'Đang bắt buộc' : 'Đang tùy chọn'}
            </button>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-2">
            {referralConfig.codes.map((code) => (
              <span
                key={code}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#077d8e]/25 bg-[#d7f3f6]/45 px-2.5 py-1.5 text-[12.5px] font-bold tracking-wide text-[#083a56]"
              >
                <span>{code}</span>
                {referralConfig.codes.length > 1 && (
                  <button
                    type="button"
                    disabled={savingRef}
                    aria-label={`Xóa mã ${code}`}
                    onClick={() => void handleRemoveCode(code)}
                    className="grid size-5 place-items-center rounded text-slate-500 transition hover:bg-red-100 hover:text-red-600"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </span>
            ))}
          </div>

          <form onSubmit={(e) => void handleAddCode(e)} className="mt-3.5 flex gap-2">
            <input
              type="text"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              maxLength={32}
              placeholder="Thêm mã mới (VD: VIP-2027)..."
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-[13px] font-semibold tracking-wide uppercase outline-none focus:border-[#077d8e]"
            />
            <button
              type="submit"
              disabled={savingRef || !newCode.trim()}
              className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg bg-[#077d8e] px-3.5 text-[13px] font-semibold text-white hover:bg-[#083a56] disabled:opacity-45"
            >
              <Plus size={15} />
              <span>Thêm mã</span>
            </button>
          </form>
        </section>

        {/* Xuất báo cáo đối soát CSV */}
        <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
              <Download size={17} className="text-[#077d8e]" />
              <span>Xuất báo cáo đối soát (Excel / CSV)</span>
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Tải nhanh dữ liệu chuẩn UTF-8 tiếng Việt phục vụ kiểm toán và kế toán nội bộ.
            </p>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={exportUsersCsv}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:border-[#077d8e]/40 hover:bg-[#d7f3f6]/30"
              >
                <div>
                  <p className="text-[13px] font-semibold text-slate-900">
                    Danh sách hội viên & Số dư VNĐ
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    {users.length} tài khoản · gồm KYC, số dư khả dụng, vốn khóa, lãi 09:00
                  </p>
                </div>
                <Download size={16} className="shrink-0 text-[#077d8e]" />
              </button>

              <button
                type="button"
                onClick={exportTransactionsCsv}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:border-[#077d8e]/40 hover:bg-[#d7f3f6]/30"
              >
                <div>
                  <p className="text-[13px] font-semibold text-slate-900">
                    Toàn bộ lịch sử Nạp / Rút & Giao dịch
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    {users.reduce((sum, u) => sum + u.history.length, 0)} bản ghi giao dịch
                  </p>
                </div>
                <Download size={16} className="shrink-0 text-[#077d8e]" />
              </button>

              <button
                type="button"
                onClick={exportContractsCsv}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition hover:border-[#077d8e]/40 hover:bg-[#d7f3f6]/30"
              >
                <div>
                  <p className="text-[13px] font-semibold text-slate-900">
                    Danh sách Hợp đồng dự án & Đáo hạn
                  </p>
                  <p className="text-[11.5px] text-slate-500 tabular-nums">
                    {users.reduce((sum, u) => sum + u.investments.length, 0)} hợp đồng đầu tư
                  </p>
                </div>
                <Download size={16} className="shrink-0 text-[#077d8e]" />
              </button>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[11.5px] text-slate-500">
            <ShieldCheck size={14} className="shrink-0 text-emerald-600" />
            <span>Tệp CSV được tạo trực tiếp trên trình duyệt, không gửi dữ liệu ra máy chủ thứ 3.</span>
          </div>
        </section>
      </div>

      {/* Hàng 2: Nhật ký thao tác Quản trị (Audit Log) */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-bold text-slate-900">
              <History size={17} className="text-[#077d8e]" />
              <span>Nhật ký thao tác Quản trị ({filteredLogs.length})</span>
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              Lưu vết bất biến các hành động duyệt nạp/rút, cộng/trừ VNĐ, KYC, tất toán và thay đổi cấu hình.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Tìm nội dung, hội viên..."
                className="h-9 w-48 rounded-lg border border-slate-200 bg-slate-50 pr-2.5 pl-8 text-[12.5px] outline-none focus:border-[#077d8e] focus:bg-white"
              />
            </div>
            <select
              value={logActionFilter}
              onChange={(e) => setLogActionFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-[12.5px] text-slate-700 outline-none focus:border-[#077d8e]"
            >
              <option value="all">Tất cả thao tác</option>
              {Object.entries(ACTION_LABELS).map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="px-5 py-10 text-center text-[13px] text-slate-500">
            Chưa có bản ghi nhật ký nào khớp điều kiện lọc. Mọi thao tác quản trị từ nay sẽ được tự động ghi nhận tại đây.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11.5px] font-semibold text-slate-500">
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-4 py-2.5">Loại thao tác</th>
                  <th className="px-4 py-2.5">Người thực hiện</th>
                  <th className="px-4 py-2.5">Đối tượng</th>
                  <th className="px-4 py-2.5">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.slice(0, 60).map((log) => {
                  const meta = ACTION_LABELS[log.action] ?? {
                    label: log.action,
                    badgeCls: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500 tabular-nums">
                        {formatAuditTime(log.timestamp)}
                      </td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-800">
                        {log.actorName}
                        {log.actorEmail && (
                          <span className="block text-[11px] font-normal text-slate-400">
                            {log.actorEmail}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-slate-700">
                        {log.targetLabel || 'Toàn hệ thống'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
