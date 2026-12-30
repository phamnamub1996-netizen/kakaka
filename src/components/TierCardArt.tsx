import { getTier } from '../data/tiers.js';
import type { Member } from '../types';

/** Ảnh thẻ VinClub đầy đủ theo hạng, kèm tên chủ thẻ, mã hội viên và số dư khả dụng đồng bộ. */
export default function TierCardArt({
  member,
}: {
  member: Pick<Member, 'name' | 'tier'> & { balance?: string; memberCode?: string };
}) {
  const tier = getTier(member.tier);
  return (
    <div
      className="relative mx-auto aspect-[8/5] w-full max-w-[300px] overflow-hidden rounded-2xl shadow-lg shadow-brand-deep/20"
      style={{ color: tier.ink }}
    >
      <img src={tier.fullArt} alt={`Thẻ VinClub hạng ${tier.label}`} className="absolute inset-0 size-full object-cover" />
      <div
        className="absolute inset-0 rounded-2xl"
        style={{
          background: `linear-gradient(8deg, ${tier.scrim}f2 0%, ${tier.scrim}99 34%, transparent 56%)`,
          boxShadow: `inset 0 0 0 1px ${tier.rim}`,
        }}
      />
      <div className="absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2 sm:inset-x-4">
        <div className="min-w-0 flex-1">
          <span className="block truncate text-[clamp(0.76rem,3.3vw,0.875rem)] font-bold uppercase tracking-wide">
            {member.name}
          </span>
          {member.memberCode && (
            <span className="block truncate font-mono text-[10px] opacity-85 tabular-nums">
              {member.memberCode}
            </span>
          )}
        </div>
        {member.balance && (
          <div className="max-w-[52%] shrink-0 text-right tabular-nums">
            <span className="block truncate text-[9.5px] opacity-80">Số dư khả dụng</span>
            <span className="block truncate text-[clamp(0.74rem,3.2vw,0.84rem)] leading-tight font-bold">
              {member.balance}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
