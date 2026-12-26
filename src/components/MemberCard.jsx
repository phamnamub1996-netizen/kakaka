import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff, HandCoins, Repeat2 } from 'lucide-react';
import { getCard3DTheme } from '../data/card3dConfig';
import { copyText } from '../lib/copyText.js';
import TierBadge from './TierBadge.jsx';

const THEME_WAVE_ART = '/assets/aistudio/0B1E7CB3-9131-453B-8E4D-CC8333EAD6C7_4205455e.jpeg';

const initials = (name) => name.trim().split(/\s+/).slice(-2).map((word) => word[0]).join('');

const actions = [
  { label: 'Nạp tiền', icon: HandCoins },
  { label: 'Rút tiền', icon: Repeat2 },
];

const iconButton =
  'grid size-9 place-items-center rounded-full text-white/80 transition hover:text-white active:scale-90 focus-visible:outline-white';

export default function MemberCard({ member, defaultHidden = false, onAction, onNotify, onInspectCard }) {
  const [visible, setVisible] = useState(!defaultHidden);
  const [copied, setCopied] = useState(false);
  const [justUpdated, setJustUpdated] = useState(false);
  const prevBalanceRef = useRef(member.balance);
  const prevCodeRef = useRef(member.memberCode);
  const cardTheme = getCard3DTheme(member.tier);

  useEffect(() => {
    setVisible(!defaultHidden);
  }, [defaultHidden]);

  useEffect(() => {
    if (prevCodeRef.current !== member.memberCode) {
      prevCodeRef.current = member.memberCode;
      prevBalanceRef.current = member.balance;
      setJustUpdated(false);
      return undefined;
    }
    if (prevBalanceRef.current !== member.balance) {
      prevBalanceRef.current = member.balance;
      setVisible(true);
      setJustUpdated(true);
      const timer = setTimeout(() => setJustUpdated(false), 4000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [member.balance, member.memberCode]);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async (event) => {
    event.stopPropagation();
    const ok = await copyText(member.balance);
    setCopied(ok);
    onNotify(ok ? 'Đã sao chép số dư' : 'Không sao chép được. Hãy cho phép truy cập bộ nhớ tạm.');
  };

  return (
    <section
      aria-label="Thẻ thành viên"
      className="relative z-10 mx-auto -mt-12 w-[calc(100%-2rem)] max-w-4xl overflow-hidden rounded-2xl bg-ocean-gradient text-white shadow-lg shadow-brand-deep/25 sm:w-[calc(100%-3rem)] lg:-mt-14"
      style={{ boxShadow: `inset 0 0 0 1px ${cardTheme.rimColor}` }}
    >
      <img
        src={THEME_WAVE_ART}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 size-full object-cover object-center opacity-90"
      />
      {/* Lớp phủ tối nhẹ để chữ trắng luôn đủ tương phản trên hoạ tiết sóng biển. */}
      <div className="pointer-events-none absolute inset-0 bg-linear-to-br from-[#083a56]/74 via-[#065f75]/44 to-[#099fb0]/25" />

      <div
        onClick={() => onInspectCard?.()}
        className={`relative px-3.5 pt-3.5 pb-2.5 sm:px-4 ${onInspectCard ? 'cursor-pointer' : ''}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-mint text-sm font-semibold text-brand ring-2 ring-white/50 sm:size-10">
              {member.avatarUrl ? (
                <img src={member.avatarUrl} alt="" className="size-full object-cover" />
              ) : (
                initials(member.name)
              )}
            </span>
            <h1 className="min-w-0 truncate text-[clamp(0.875rem,3.8vw,0.975rem)] font-semibold">
              {member.name}
            </h1>
            <span className="shrink-0">
              <TierBadge tier={member.tier} onDark />
            </span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="shrink-0 text-[clamp(0.75rem,3.3vw,0.875rem)] text-white/85">
              Số dư khả dụng:
            </span>
            <span
              className={`min-w-0 truncate rounded-md text-[clamp(0.875rem,3.9vw,1rem)] font-bold tabular-nums transition-all duration-300 ${
                justUpdated ? 'bg-emerald-400/25 px-1.5 py-0.5 text-emerald-100 ring-1 ring-emerald-300/60' : ''
              }`}
              aria-live="polite"
            >
              {visible ? member.balance : <span aria-label="Đang ẩn">*********</span>}
            </span>
            {justUpdated && (
              <span className="shrink-0 rounded-full bg-emerald-400/25 px-1.5 py-0.5 text-[10px] font-bold text-emerald-100">
                Mới cập nhật
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              aria-label={visible ? 'Ẩn số dư' : 'Hiện số dư'}
              onClick={(event) => {
                event.stopPropagation();
                setVisible((v) => !v);
              }}
              className={iconButton}
            >
              {visible ? <EyeOff size={17} strokeWidth={1.75} /> : <Eye size={17} strokeWidth={1.75} />}
            </button>
            <button type="button" aria-label="Sao chép số dư" onClick={handleCopy} className={iconButton}>
              {copied ? <Check size={16} strokeWidth={1.75} /> : <Copy size={16} strokeWidth={1.75} />}
            </button>
          </div>
        </div>
      </div>

      <div className="relative grid grid-cols-2 divide-x divide-white/25 border-t border-white/20 bg-[#083a56]/60 backdrop-blur-[2px]">
        {actions.map(({ label, icon: Icon }) => (
          <button
            key={label}
            type="button"
            onClick={() => onAction(label)}
            className="flex min-h-[44px] h-11 min-w-0 items-center justify-center gap-1.5 px-2 text-[clamp(0.8125rem,3.5vw,0.875rem)] font-medium transition-colors hover:bg-white/10 active:bg-white/20 focus-visible:-outline-offset-4 focus-visible:outline-white sm:gap-2"
          >
            <Icon size={17} strokeWidth={1.75} className="shrink-0" />
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
