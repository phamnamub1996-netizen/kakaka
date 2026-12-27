import {
  BadgeCheck,
  Coins,
  Download,
  FileCheck2,
  LayoutGrid,
  LayoutList,
  PlusCircle,
  QrCode,
} from 'lucide-react';
import type { AppLanguage, HomeLayoutMode } from './types';
import { COPY } from './i18n';
import { BottomSheet } from './BottomSheet';

export interface QuickBlueChecksState {
  slot1: boolean;
  slot2: boolean;
}

interface QuickMenuSheetProps {
  open: boolean;
  onClose: () => void;
  layoutMode: HomeLayoutMode;
  onToggleLayout: (mode: HomeLayoutMode) => void;
  onAddProperty: () => void;
  onOpenQrStudio?: () => void;
  onOpenLayerStudio?: () => void;
  onExportCsv: () => void;
  onRunDailyInterest?: () => void;
  onRunContractPayouts?: () => void;
  interestBusy?: boolean;
  blueChecks: QuickBlueChecksState;
  onToggleBlueCheck: (slot: keyof QuickBlueChecksState) => void;
  language: AppLanguage;
}

export function QuickMenuSheet({
  open,
  onClose,
  layoutMode,
  onToggleLayout,
  onAddProperty,
  onOpenQrStudio,
  onExportCsv,
  onRunDailyInterest,
  onRunContractPayouts,
  interestBusy,
  blueChecks,
  onToggleBlueCheck,
  language,
}: QuickMenuSheetProps) {
  const t = COPY[language];
  const isVi = language === 'vi';

  const blueCheckItems: {
    slot: keyof QuickBlueChecksState;
    hookId: string;
    label: string;
  }[] = [
    {
      slot: 'slot1',
      hookId: 'blue_check_1',
      label: isVi ? 'Bật tích xanh 1' : 'Blue Check 1',
    },
    {
      slot: 'slot2',
      hookId: 'blue_check_2',
      label: isVi ? 'Bật tích xanh 2' : 'Blue Check 2',
    },
  ];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t.quickActionsTitle}
      subtitle={t.quickActionsSubtitle}
    >
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            onClose();
            onAddProperty();
          }}
          className="w-full min-h-[84px] p-4 rounded-[22px] bg-[#584CF4] hover:bg-[#665BFF] active:scale-[0.98] text-white flex items-center gap-3.5 text-left transition-all cursor-pointer touch-manipulation shadow-lg shadow-[#584CF4]/25"
        >
          <span className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <PlusCircle className="w-6 h-6" />
          </span>
          <div className="min-w-0">
            <p className="text-base font-bold">{t.addProperty}</p>
            <p className="text-xs text-white/80 mt-0.5">
              {isVi
                ? 'Thêm gói dự án mới vào Quỹ VinGroup, Vinhomes, Vinpearl hoặc VinFast'
                : 'Add a new package to Fund, Vinhomes, Vinpearl, or VinFast'}
            </p>
          </div>
        </button>

        {onOpenQrStudio && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenQrStudio();
            }}
            className="w-full min-h-[72px] p-4 rounded-[22px] bg-[#272846] hover:bg-[#31335A] active:scale-[0.98] border border-white/8 text-white flex items-center gap-3.5 text-left transition-all cursor-pointer touch-manipulation"
          >
            <span className="w-11 h-11 rounded-2xl bg-[#1BB97D]/18 text-[#1BB97D] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold">
                {isVi ? 'Quét & Thay mã QR vào ảnh' : 'QR Scanner & Card Studio'}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                {isVi
                  ? 'Quét camera, thay mã vào ảnh nền, chỉnh chữ và xuất PNG'
                  : 'Scan via camera, replace QR on templates, and export PNG'}
              </p>
            </div>
          </button>
        )}

        {/* Quick VinClub Financial Operations */}
        {(onRunDailyInterest || onRunContractPayouts) && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {onRunDailyInterest && (
              <button
                type="button"
                disabled={interestBusy}
                onClick={() => {
                  onClose();
                  onRunDailyInterest();
                }}
                className="min-h-[54px] px-3.5 rounded-2xl bg-[#272846] hover:bg-[#31335A] disabled:opacity-50 text-left flex items-center gap-2.5 cursor-pointer touch-manipulation"
              >
                <span className="w-9 h-9 rounded-xl bg-[#1BB97D]/20 text-[#1BB97D] flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {isVi ? 'Chốt lãi 09:00 ngay' : 'Run 09:00 Interest'}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {isVi ? 'Cộng lãi theo hạng thẻ' : 'Credit daily tier yield'}
                  </p>
                </div>
              </button>
            )}
            {onRunContractPayouts && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRunContractPayouts();
                }}
                className="min-h-[54px] px-3.5 rounded-2xl bg-[#272846] hover:bg-[#31335A] text-left flex items-center gap-2.5 cursor-pointer touch-manipulation"
              >
                <span className="w-9 h-9 rounded-xl bg-[#38BDF8]/20 text-[#38BDF8] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">
                    {isVi ? 'Tất toán HĐ đến hạn' : 'Settle Matured'}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    {isVi ? 'Trả gốc + lãi kỳ hạn phút' : 'Auto-payout matured'}
                  </p>
                </div>
              </button>
            )}
          </div>
        )}

        {/* Two Green Checkmark Toggles (ANH_LEO_USER_SYNC_V1 quickToggles) */}
        <div className="rounded-[22px] bg-[#272846] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-300">
              {isVi ? 'Nút xanh · Bật tích xanh' : 'Green Standby Switches'}
            </p>
            <span className="text-[11px] text-[#1BB97D] font-medium">
              {isVi ? 'Đồng bộ ANH_LEO_USER_SYNC_V1' : 'Synced'}
            </span>
          </div>

          <div className="divide-y divide-white/8">
            {blueCheckItems.map((item) => {
              const enabled = blueChecks[item.slot];
              return (
                <button
                  key={item.slot}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  data-quick-hook={item.hookId}
                  onClick={() => onToggleBlueCheck(item.slot)}
                  className="w-full min-h-[58px] py-2.5 first:pt-1 last:pb-0.5 flex items-center justify-between gap-3 text-left cursor-pointer touch-manipulation group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        enabled
                          ? 'bg-[#1BB97D]/20 text-[#1BB97D]'
                          : 'bg-[#1E1F38] text-[#1BB97D]/70 group-hover:text-[#1BB97D]'
                      }`}
                    >
                      <BadgeCheck className="w-5 h-5" />
                    </span>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                        <span
                          className={
                            enabled
                              ? 'text-[#1BB97D] font-semibold'
                              : 'text-slate-400'
                          }
                        >
                          {enabled
                            ? isVi
                              ? 'Đang bật'
                              : 'Enabled'
                            : isVi
                              ? 'Đang tắt'
                              : 'Off'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate font-mono text-[10px]">
                          {item.hookId}
                        </span>
                      </p>
                    </div>
                  </div>

                  <span
                    aria-hidden="true"
                    className={`relative inline-flex items-center w-12 h-7 rounded-full transition-colors shrink-0 ${
                      enabled
                        ? 'bg-[#1BB97D] shadow-[0_0_16px_rgba(27,185,125,0.45)]'
                        : 'bg-[#1A1B33] ring-1 ring-[#1BB97D]/35'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform ${
                        enabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Layout Style Switcher */}
        <div className="rounded-[22px] bg-[#272846] p-4 space-y-3">
          <p className="text-xs font-semibold text-slate-300">
            {isVi ? 'Chế độ hiển thị trang chủ' : 'Dashboard Card Layout'}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                onToggleLayout('overview');
                onClose();
              }}
              className={`min-h-[48px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation transition-colors ${
                layoutMode === 'overview'
                  ? 'bg-[#F46B5B] text-white'
                  : 'bg-[#1E1F38] text-slate-300 hover:bg-[#31335A]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
              <span>{t.layoutOverview}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onToggleLayout('feed');
                onClose();
              }}
              className={`min-h-[48px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation transition-colors ${
                layoutMode === 'feed'
                  ? 'bg-[#F46B5B] text-white'
                  : 'bg-[#1E1F38] text-slate-300 hover:bg-[#31335A]'
              }`}
            >
              <LayoutList className="w-4 h-4" />
              <span>{t.layoutFeed}</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            onExportCsv();
            onClose();
          }}
          className="w-full min-h-[48px] px-4 rounded-2xl bg-[#272846] hover:bg-[#31335A] text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
        >
          <Download className="w-4 h-4 text-[#38BDF8]" />
          <span>{t.exportCsv}</span>
        </button>
      </div>
    </BottomSheet>
  );
}
