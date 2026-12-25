import { getTier } from '../data/tiers.js';
import type { Member } from '../types';

/** Ảnh thẻ VinClub đầy đủ theo hạng, kèm tên chủ thẻ. */
export default function TierCardArt({ member }: { member: Pick<Member, 'name' | 'tier'> }) {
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
          background: `linear-gradient(8deg, ${tier.scrim}e6, transparent 38%)`,
          boxShadow: `inset 0 0 0 1px ${tier.rim}`,
        }}
      />
      <span className="absolute bottom-3 left-4 text-sm font-semibold">{member.name}</span>
    </div>
  );
}
