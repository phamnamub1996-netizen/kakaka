import { useEffect, useState } from 'react';
import { Check, Lock } from 'lucide-react';
import { benefits, TIER_LABELS_VI, TIER_ORDER, TIER_THRESHOLDS } from '../../data/account';
import { getTier } from '../../data/tiers.js';
import type { Member } from '../../types';
import TierCardArt from '../TierCardArt';
import SubPage, { Segmented } from './SubPage';

const rank = (tier: Member['tier']) => TIER_ORDER.indexOf(tier);
const options = TIER_ORDER.map((value) => ({ value, label: getTier(value).label }));

const formatRange = (tier: Member['tier']) => {
  const { min, max } = TIER_THRESHOLDS[tier];
  if (max === null) return `Từ ${min.toLocaleString('vi-VN')} đ trở lên`;
  return `${min.toLocaleString('vi-VN')} – dưới ${max.toLocaleString('vi-VN')} đ`;
};

export default function PrivilegesPage({ member, onBack }: { member: Member; onBack: () => void }) {
  const [selected, setSelected] = useState(member.tier);
  useEffect(() => {
    setSelected(member.tier);
  }, [member.tier]);
  const unlocked = rank(selected) <= rank(member.tier);
  const list = benefits.filter((benefit) => benefit.from === selected);
  const status =
    selected === member.tier
      ? 'Hạng hiện tại của bạn'
      : unlocked
        ? 'Bạn đã vượt qua hạng này'
        : 'Bạn chưa đạt hạng này';

  return (
    <SubPage title={`Ưu đãi đặc quyền ${getTier(member.tier).label}`} onBack={onBack}>
      <Segmented label="Chọn hạng thẻ" options={options} value={selected} onChange={setSelected} />
      <div className="shrink-0">
        <TierCardArt
          member={{
            name: member.name,
            memberCode: member.memberCode,
            tier: selected,
            balance: member.balance,
          }}
        />
      </div>
      <div className="text-center" aria-live="polite">
        <p className="text-sm font-medium text-brand">{status}</p>
        <p className="mt-0.5 text-[12.5px] text-muted tabular-nums">
          {selected === 'member' ? 'Đăng ký miễn phí · ' : ''}Mốc tích lũy: {formatRange(selected)}
        </p>
      </div>

      <section className="shrink-0 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-[14px] font-semibold text-ink">
          Quyền lợi hạng {TIER_LABELS_VI[selected]}
        </h2>
        <ul className="mt-2 divide-y divide-brand/10">
          {list.map((benefit) => {
            const owned = rank(benefit.from) <= rank(member.tier);
            const Icon = owned ? Check : Lock;
            return (
              <li key={`${benefit.from}-${benefit.title}`} className="flex gap-3 py-3">
                <span className={`grid size-8 shrink-0 place-items-center rounded-full ${owned ? 'bg-mint text-brand' : 'bg-canvas text-muted'}`}>
                  <Icon size={17} strokeWidth={1.75} role="img" aria-label={owned ? 'Đang có' : 'Chưa mở'} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{benefit.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-muted">{benefit.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="shrink-0 rounded-2xl bg-white p-4 shadow-sm">
        <h2 className="text-[14px] font-semibold text-ink">Quy tắc lên hạng thẻ</h2>
        <dl className="mt-1.5 divide-y divide-brand/10 text-[13px]">
          {TIER_ORDER.map((tierId) => {
            const isCurrent = tierId === member.tier;
            return (
              <div key={tierId} className="flex items-center justify-between gap-2 py-2.5">
                <dt className={`font-medium ${isCurrent ? 'text-brand' : 'text-ink'}`}>
                  {TIER_LABELS_VI[tierId]}
                  {isCurrent && (
                    <span className="ml-1.5 rounded-full bg-mint px-2 py-0.5 text-[11px] font-semibold text-brand">
                      Hiện tại
                    </span>
                  )}
                </dt>
                <dd className="shrink-0 text-right text-[12.5px] text-muted tabular-nums">
                  {formatRange(tierId)}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </SubPage>
  );
}
