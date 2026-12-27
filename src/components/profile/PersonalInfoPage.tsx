import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BadgeCheck,
  Camera,
  ChevronRight,
  Copy,
  Headset,
  Lock,
  Pencil,
  ScanLine,
  Trash2,
} from 'lucide-react';
import { copyText } from '../../lib/copyText.js';
import { initials } from '../../lib/format';
import { compressAvatarImage } from '../../lib/imageCompress';
import type { KycState, Member, PersonalInfo } from '../../types';
import SubPage from './SubPage';

const PROVINCES = [
  'Hà Nội',
  'TP. Hồ Chí Minh',
  'Đà Nẵng',
  'Hải Phòng',
  'Cần Thơ',
  'Quảng Ninh',
  'Bình Dương',
  'Đồng Nai',
  'Khánh Hòa',
  'Nghệ An',
  'Thanh Hóa',
  'Thừa Thiên Huế',
  'Bà Rịa - Vũng Tàu',
  'Bắc Ninh',
  'Hải Dương',
  'Lâm Đồng',
];

interface PersonalInfoPageProps {
  member: Member;
  info: PersonalInfo;
  infoLocked: boolean;
  hasWithdrawPin: boolean;
  kyc: KycState;
  onSave: (changes: Partial<PersonalInfo> & { name?: string }) => void;
  onAvatarChange: (url: string | null) => void;
  onOpenWallet: () => void;
  onOpenKyc: () => void;
  onNotify: (text: string) => void;
  onOpenChat: () => void;
  onBack: () => void;
  isOnline?: boolean;
}

function Row({ label, value, verified }: { label: string; value: string; verified?: boolean }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-1.5 text-right font-medium text-ink">
        <span className="min-w-0 break-words">{value}</span>
        {verified && (
          <BadgeCheck
            size={18}
            strokeWidth={1.75}
            role="img"
            aria-label="Đã xác thực"
            className="shrink-0 fill-[#0891b2] text-white"
          />
        )}
      </dd>
    </div>
  );
}

const group = 'shrink-0 rounded-2xl bg-white px-4 py-3.5 shadow-sm';
const field = 'mt-1 h-11 w-full rounded-xl bg-canvas px-3 text-[15px] text-ink ring-1 ring-brand/15';

export default function PersonalInfoPage({
  member,
  info,
  infoLocked,
  hasWithdrawPin,
  kyc,
  onSave,
  onAvatarChange,
  onOpenWallet,
  onOpenKyc,
  onNotify,
  onOpenChat,
  onBack,
  isOnline = true,
}: PersonalInfoPageProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [avatarError, setAvatarError] = useState('');

  // Tính mức độ hoàn thiện hồ sơ dựa trên dữ liệu thực tế hiện có.
  const isFilled = (val?: string) => Boolean(val && val.trim() && val.trim() !== 'Chưa cập nhật');
  const completionChecks = [
    Boolean(member.avatarUrl),
    Boolean(member.name),
    isFilled(info.birthday),
    isFilled(info.gender),
    Boolean(info.phone),
    Boolean(info.email),
    Boolean(isFilled(info.address) && info.province),
    kyc.status === 'verified',
    Boolean(info.occupation?.trim()),
  ];
  const completedCount = completionChecks.filter(Boolean).length;
  const completionPercent = Math.round((completedCount / completionChecks.length) * 100);
  const missingItems = [
    !member.avatarUrl ? 'ảnh đại diện' : null,
    kyc.status !== 'verified' ? 'định danh CCCD' : null,
    !info.occupation?.trim() ? 'nghề nghiệp' : null,
  ].filter(Boolean) as string[];

  const handleAvatarChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Vui lòng chọn tệp hình ảnh hợp lệ.');
      return;
    }
    try {
      const compressed = await compressAvatarImage(file);
      if (member.avatarUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(member.avatarUrl);
      }
      setAvatarError('');
      onAvatarChange(compressed.dataUrl);
      onNotify(`Đã cập nhật ảnh đại diện (${compressed.compressedSizeKb} KB)`);
    } catch (err) {
      setAvatarError(
        err instanceof Error ? err.message : 'Không thể xử lý ảnh đại diện. Vui lòng thử ảnh khác.',
      );
    }
  };

  const handleRemoveAvatar = () => {
    if (member.avatarUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(member.avatarUrl);
    }
    onAvatarChange(null);
    onNotify('Đã gỡ ảnh đại diện');
  };

  const handleCopyCode = async () => {
    const ok = await copyText(member.memberCode);
    onNotify(ok ? `Đã sao chép mã ${member.memberCode}` : `Mã thành viên: ${member.memberCode}`);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const fullName = read('fullName');
    const phone = read('phone');
    const cccd = read('cccd');
    const email = read('email');
    const rawAddress = read('address');

    if (fullName.length < 2) {
      setError('Vui lòng nhập họ và tên hợp lệ');
      return;
    }
    if (!phone) {
      setError('Vui lòng nhập số điện thoại');
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Email chưa đúng định dạng, ví dụ: ten@example.com');
      return;
    }

    onSave({
      name: fullName,
      phone,
      cccd: cccd || info.cccd,
      gender: read('gender'),
      email,
      address: rawAddress || 'Chưa cập nhật',
      province: read('province'),
      occupation: read('occupation'),
    });
    setEditing(false);
    setError('');
    onNotify('Đã cập nhật thông tin cá nhân & đồng bộ hợp đồng');
  };

  return (
    <SubPage
      title="Thông tin cá nhân"
      onBack={onBack}
      action={
        !editing && (
          <button
            type="button"
            aria-label="Chỉnh sửa thông tin"
            onClick={() => {
              setError('');
              setEditing(true);
            }}
            className="grid size-11 place-items-center rounded-full transition active:bg-white/15 focus-visible:outline-white"
          >
            <Pencil size={20} strokeWidth={1.75} />
          </button>
        )
      }
    >
      {/* Ảnh đại diện và mã thành viên */}
      <div className="flex shrink-0 flex-col items-center py-2 text-center">
        <div className="relative">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Đổi ảnh đại diện"
            className={`group relative grid size-22 place-items-center overflow-hidden rounded-full bg-white text-2xl font-semibold text-brand transition-all duration-300 active:scale-95 ${
              isOnline
                ? 'shadow-[0_0_18px_rgba(16,185,129,0.55)] ring-[2.5px] ring-emerald-400'
                : 'shadow-md ring-2 ring-brand/15'
            }`}
          >
            {member.avatarUrl ? (
              <img src={member.avatarUrl} alt="Ảnh đại diện" className="size-full object-cover" />
            ) : (
              initials(member.name)
            )}
          </button>
          {isOnline && (
            <span
              aria-label="Đang hoạt động"
              className="pointer-events-none absolute top-0.5 right-0.5 flex size-3.5"
            >
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-80" />
              <span className="relative inline-flex size-3.5 rounded-full bg-[#22c55e] ring-2 ring-canvas shadow-[0_0_8px_rgba(34,197,94,0.95)]" />
            </span>
          )}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Chọn ảnh từ thiết bị"
            className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full bg-brand text-white shadow-md ring-2 ring-canvas transition active:scale-90"
          >
            <Camera size={15} strokeWidth={2} />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleAvatarChange}
            className="hidden"
            aria-hidden="true"
          />
        </div>

        {member.avatarUrl && (
          <button
            type="button"
            onClick={handleRemoveAvatar}
            className="mt-2 inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium text-muted transition hover:text-red-600"
          >
            <Trash2 size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>Gỡ ảnh</span>
          </button>
        )}

        {avatarError && (
          <p role="alert" className="mt-1.5 text-[12px] text-red-600">
            {avatarError}
          </p>
        )}

        <p className="mt-2 text-lg leading-7 font-semibold text-ink">{member.name}</p>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="mt-0.5 inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[13px] text-muted transition hover:text-brand active:scale-95"
        >
          <span className="tabular-nums">Mã thành viên: {member.memberCode}</span>
          <Copy size={13} strokeWidth={1.9} aria-hidden="true" />
        </button>
      </div>

      {/* Mức độ hoàn thiện hồ sơ */}
      {!editing && (
        <section aria-label="Tiến độ hoàn thiện hồ sơ" className={group}>
          <div className="flex items-baseline justify-between gap-2 text-[13.5px]">
            <h2 className="font-semibold text-ink">Mức độ hoàn thiện hồ sơ</h2>
            <span className="font-semibold text-brand tabular-nums">{completionPercent}%</span>
          </div>
          <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-mint">
            <div
              className="h-full rounded-full bg-brand transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>
          <p className="mt-2 text-[12.5px] leading-snug text-muted">
            {missingItems.length > 0
              ? `Bổ sung thêm ${missingItems.join(', ')} để hoàn tất hồ sơ thành viên.`
              : 'Hồ sơ thành viên của bạn đã đầy đủ.'}
          </p>
        </section>
      )}

      {editing ? (
        <form onSubmit={handleSubmit} noValidate className={`${group} flex flex-col gap-3.5 text-sm text-muted`}>
          <h2 className="text-[15px] font-semibold text-ink">Chỉnh sửa thông tin</h2>

          <label>
            Họ và tên (hiển thị trên hợp đồng)
            <input
              name="fullName"
              defaultValue={member.name}
              placeholder="Nhập họ và tên đầy đủ"
              onChange={() => setError('')}
              className={field}
            />
          </label>

          <label>
            Số CCCD / CMND
            <input
              name="cccd"
              defaultValue={info.cccd ?? ''}
              placeholder="Nhập số CCCD (12 số)"
              onChange={() => setError('')}
              className={field}
            />
          </label>

          <label>
            Số điện thoại
            <input
              name="phone"
              type="tel"
              defaultValue={info.phone}
              placeholder="Nhập số điện thoại"
              onChange={() => setError('')}
              className={field}
            />
          </label>

          <label>
            Giới tính
            <select
              name="gender"
              defaultValue={
                ['Nam', 'Nữ', 'Khác', 'Không muốn nêu'].includes(info.gender) ? info.gender : 'Nam'
              }
              className={field}
            >
              <option>Nam</option>
              <option>Nữ</option>
              <option>Khác</option>
              <option>Không muốn nêu</option>
            </select>
          </label>

          <label>
            Email (không bắt buộc)
            <input
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={info.email}
              placeholder="Ví dụ: ten@example.com"
              aria-invalid={Boolean(error)}
              onChange={() => setError('')}
              className={field}
            />
          </label>

          <label>
            Địa chỉ (Số nhà, phường/xã, quận/huyện)
            <input
              name="address"
              autoComplete="street-address"
              defaultValue={info.address === 'Chưa cập nhật' ? '' : info.address}
              placeholder="Nhập địa chỉ hiện tại"
              className={field}
            />
          </label>

          <label>
            Tỉnh / Thành phố
            <select name="province" defaultValue={info.province || 'Hà Nội'} className={field}>
              {PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </label>

          <label>
            Nghề nghiệp
            <input
              name="occupation"
              defaultValue={info.occupation ?? ''}
              placeholder="Ví dụ: Kỹ sư, Kinh doanh..."
              className={field}
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">
              {error}
            </p>
          )}

          <div className="mt-1 grid grid-cols-2 gap-3 font-semibold">
            <button
              type="button"
              onClick={() => {
                setError('');
                setEditing(false);
              }}
              className="h-12 rounded-full bg-mint text-brand transition active:scale-[0.98]"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="h-12 rounded-full bg-brand text-white transition active:scale-[0.98]"
            >
              Lưu thay đổi
            </button>
          </div>
        </form>
      ) : (
        <>
          <section className={group}>
            <h2 className="font-semibold text-ink">Thông tin cơ bản</h2>
            <dl className="divide-y divide-brand/10">
              <Row label="Họ và tên" value={member.name} />
              <Row label="Số CCCD" value={info.cccd || 'Chưa cập nhật'} verified={kyc.status === 'verified'} />
              <Row label="Ngày sinh" value={info.birthday || 'Chưa cập nhật'} />
              <Row label="Giới tính" value={info.gender || 'Chưa cập nhật'} />
              <Row label="Nghề nghiệp" value={info.occupation || 'Chưa cập nhật'} />
            </dl>
          </section>

          <section className={group}>
            <h2 className="font-semibold text-ink">Thông tin liên hệ</h2>
            <dl className="divide-y divide-brand/10">
              <Row label="Điện thoại" value={info.phone || 'Chưa cập nhật'} verified={Boolean(info.phone)} />
              <Row label="Email" value={info.email || 'Chưa cập nhật'} />
              <Row
                label="Địa chỉ"
                value={
                  [isFilled(info.address) ? info.address : '', info.province].filter(Boolean).join(', ') ||
                  'Chưa cập nhật'
                }
              />
            </dl>
          </section>

          <section className={group}>
            <h2 className="font-semibold text-ink">Định danh & Bảo mật</h2>

            {kyc.status === 'verified' ? (
              <div className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 border-t border-brand/10 pt-2 text-sm">
                <span className="flex items-center gap-2 text-muted">
                  <ScanLine size={16} strokeWidth={1.85} className="text-brand" aria-hidden="true" />
                  <span>Định danh CCCD (2 mặt)</span>
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <BadgeCheck size={18} strokeWidth={1.9} className="fill-emerald-600 text-white" aria-hidden="true" />
                  <span>Đã xác thực</span>
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenKyc}
                className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 border-t border-brand/10 pt-2 text-left text-sm"
              >
                <span className="flex items-center gap-2 text-muted">
                  <ScanLine size={16} strokeWidth={1.85} className="text-brand" aria-hidden="true" />
                  <span>Định danh CCCD (2 mặt)</span>
                </span>
                <span className="flex items-center gap-1 font-medium">
                  <span className={kyc.status === 'pending' ? 'text-muted' : 'text-brand'}>
                    {kyc.status === 'pending' ? 'Đang chờ xét duyệt' : 'Xác thực ngay'}
                  </span>
                  <ChevronRight size={16} strokeWidth={1.8} className="text-muted" aria-hidden="true" />
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenWallet}
              className="flex min-h-12 w-full items-center justify-between gap-3 border-t border-brand/10 pt-2.5 text-left text-sm"
            >
              <span className="flex items-center gap-2 text-muted">
                <Lock size={16} strokeWidth={1.85} className="text-brand" aria-hidden="true" />
                <span>Mật khẩu rút tiền</span>
              </span>
              <span className="flex items-center gap-1 font-medium text-ink">
                <span className={hasWithdrawPin ? 'text-brand' : 'text-muted'}>
                  {hasWithdrawPin ? 'Đã đăng ký' : 'Thiết lập ngay'}
                </span>
                <ChevronRight size={16} strokeWidth={1.8} className="text-muted" aria-hidden="true" />
              </span>
            </button>
          </section>

          <button
            type="button"
            onClick={() => {
              setError('');
              setEditing(true);
            }}
            className="flex h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-brand text-sm font-semibold text-white transition active:scale-[0.98]"
          >
            <Pencil size={17} strokeWidth={1.85} aria-hidden="true" />
            <span>{infoLocked ? 'Chỉnh sửa thông tin cá nhân' : 'Cập nhật thông tin cá nhân'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenChat}
            className="flex shrink-0 items-center gap-3 rounded-2xl bg-mint px-4 py-3 text-left text-sm leading-5 text-brand transition active:scale-[0.99]"
          >
            <Headset size={20} strokeWidth={1.75} className="shrink-0" />
            Mọi thay đổi thông tin tại đây sẽ tự động cập nhật trên hợp đồng điện tử của bạn.
          </button>
        </>
      )}
    </SubPage>
  );
}
