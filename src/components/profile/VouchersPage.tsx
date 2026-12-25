import { useState } from 'react';
import { Copy } from 'lucide-react';
import { gifts } from '../../data/account';
import { copyText } from '../../lib/copyText.js';
import { formatDate, formatVnd } from '../../lib/format';
import type { Gift, Voucher } from '../../types';
import ConfirmSheet from '../ConfirmSheet';
import SubPage, { Segmented } from './SubPage';

interface VouchersPageProps {
  vouchers: Voucher[];
  points: number;
  onRedeem: (gift: Gift) => void;
  onNotify: (text: string) => void;
  onBack: () => void;
}

type View = 'mine' | 'gifts';

const item = 'rounded-2xl bg-white p-3 shadow-sm';

export default function VouchersPage({ vouchers, points, onRedeem, onNotify, onBack }: VouchersPageProps) {
  const [view, setView] = useState<View>('mine');
  const [openCode, setOpenCode] = useState<string | null>(null);
  const [pending, setPending] = useState<Gift | null>(null);
  const total = vouchers.reduce((sum, voucher) => sum + voucher.quantity, 0);

  const copyCode = async (code: string) => {
    const ok = await copyText(code);
    onNotify(ok ? 'Đã sao chép mã voucher' : 'Không sao chép được. Hãy cho phép truy cập bộ nhớ tạm.');
  };

  return (
    <SubPage title="Kho Voucher & Đổi quà" onBack={onBack}>
      <Segmented<View>
        label="Chọn danh sách"
        options={[
          { value: 'mine', label: `Voucher của tôi (${total})` },
          { value: 'gifts', label: 'Đổi quà' },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'mine' ? (
        <ul className="flex flex-col gap-3">
          {vouchers.map((voucher) => (
            <li key={voucher.id} className={item}>
              <div className="flex items-center gap-3">
                <img src={voucher.image} alt="" className="size-14 shrink-0 rounded-[18%]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-5 font-semibold">{voucher.title}</p>
                  <p className="text-xs leading-5 text-muted">{voucher.brand}, còn {voucher.quantity} voucher</p>
                  <p className="text-xs leading-5 text-muted">Hạn dùng {formatDate(voucher.expires)}</p>
                </div>
                <button
                  type="button"
                  aria-expanded={openCode === voucher.id}
                  aria-label={`${openCode === voucher.id ? 'Ẩn mã' : 'Xem mã'} ${voucher.title}`}
                  onClick={() => setOpenCode((id) => (id === voucher.id ? null : voucher.id))}
                  className="h-11 shrink-0 rounded-full bg-mint px-3.5 text-[13px] font-semibold text-brand transition active:scale-95"
                >
                  {openCode === voucher.id ? 'Ẩn mã' : 'Xem mã'}
                </button>
              </div>
              {openCode === voucher.id && (
                <div className="mt-3 flex items-center justify-between rounded-xl border border-dashed border-brand/40 bg-canvas pl-3">
                  <span className="font-semibold tracking-wide">{voucher.code}</span>
                  <button type="button" onClick={() => copyCode(voucher.code)} className="flex h-11 items-center gap-1.5 px-3 text-[13px] font-medium text-brand">
                    <Copy size={16} strokeWidth={1.75} />
                    Sao chép
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className="flex shrink-0 items-center justify-between text-sm text-muted">
            Số dư khả dụng
            <span className="text-base font-semibold text-ink tabular-nums" aria-live="polite">{formatVnd(points)}</span>
          </p>
          <ul className="flex flex-col gap-3">
            {gifts.map((gift) => {
              const enough = points >= gift.cost;
              return (
                <li key={gift.id} className={`${item} flex items-center gap-3`}>
                  <img src={gift.image} alt="" className="size-14 shrink-0 rounded-[18%]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-5 font-semibold">{gift.title}</p>
                    <p className="text-[13px] leading-5 font-medium text-brand tabular-nums">{formatVnd(gift.cost)}</p>
                    {!enough && <p className="text-xs leading-5 text-muted">Cần thêm {formatVnd(gift.cost - points)}</p>}
                  </div>
                  <button
                    type="button"
                    disabled={!enough}
                    aria-label={`Đổi ${gift.title}`}
                    onClick={() => setPending(gift)}
                    className="h-11 shrink-0 rounded-full bg-brand px-4 text-[13px] font-semibold text-white transition active:scale-95 disabled:bg-brand/15 disabled:text-muted"
                  >
                    Đổi quà
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {pending && (
        <ConfirmSheet
          title="Đổi quà này?"
          message={`Bạn dùng ${formatVnd(pending.cost)} để đổi "${pending.title}". Số dư còn lại là ${formatVnd(points - pending.cost)}.`}
          confirmLabel="Đổi quà"
          onConfirm={() => {
            onRedeem(pending);
            onNotify('Đã đổi quà. Xem mã trong Voucher của tôi.');
          }}
          onClose={() => setPending(null)}
        />
      )}
    </SubPage>
  );
}
