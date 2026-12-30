import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Building2,
  Car,
  Check,
  Cloud,
  Coins,
  Copy,
  Globe,
  History,
  KeyRound,
  Landmark,
  LayoutGrid,
  LayoutList,
  Link2,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Trash2,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { formatVnd } from '../../lib/format';
import { fetchCloudStatus, VINCLUB_SYNC_ENDPOINT, type CloudStatusResponse } from '../../lib/cloudSyncApi';
import type { ReferralConfig } from '../../types';
import type {
  AppLanguage,
  HomeLayoutMode,
  ServerCronStatus,
  SyncChannelKey,
} from './types';
import { ADMIN_AVATAR_URL, ADMIN_NAME, COPY } from './i18n';
import {
  USER_SYNC_BROADCAST_CHANNEL,
  USER_SYNC_PROTOCOL,
  type UserSyncConnectorConfig,
} from '../../services/userSyncBridge';

interface SettingsViewProps {
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  layoutMode: HomeLayoutMode;
  onChangeLayoutMode: (mode: HomeLayoutMode) => void;
  totalMembers: number;
  totalProjects: number;
  totalWalletBalance: number;
  syncConfig: UserSyncConnectorConfig;
  onUpdateSyncConfig: (next: UserSyncConnectorConfig) => void;
  referralConfig: ReferralConfig;
  onUpdateReferralConfig: (next: ReferralConfig) => Promise<void> | void;
  serverCronStatus?: ServerCronStatus | null;
  onRunDailyInterest?: () => Promise<void> | void;
  interestBusy?: boolean;
  isFirebaseAdmin: boolean;
  onConnectGoogleAdmin: () => Promise<void> | void;
  onSwitchToMemberApp: () => void;
  onLogout?: () => void;
}

export function SettingsView({
  language,
  onChangeLanguage,
  layoutMode,
  onChangeLayoutMode,
  totalMembers,
  totalProjects,
  totalWalletBalance,
  syncConfig,
  onUpdateSyncConfig,
  referralConfig,
  onUpdateReferralConfig,
  serverCronStatus,
  onRunDailyInterest,
  interestBusy,
  isFirebaseAdmin,
  onConnectGoogleAdmin,
  onSwitchToMemberApp,
  onLogout,
}: SettingsViewProps) {
  const t = COPY[language];
  const isVi = language === 'vi';
  const [copiedContract, setCopiedContract] = useState(false);
  const [newReferralCode, setNewReferralCode] = useState('');
  const [savingReferral, setSavingReferral] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudStatusResponse | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);

  const refreshCloudStatus = async () => {
    setCloudLoading(true);
    try {
      setCloudStatus(await fetchCloudStatus());
    } finally {
      setCloudLoading(false);
    }
  };

  useEffect(() => {
    void refreshCloudStatus();
  }, []);

  const syncChannels: {
    key: SyncChannelKey;
    labelVi: string;
    labelEn: string;
    events: string;
    icon: typeof MessageSquare;
  }[] = [
    {
      key: 'fund',
      labelVi: 'Quỹ VinGroup',
      labelEn: 'Fund (Quỹ VinGroup)',
      events: 'admin:catalog:item_upserted ↔ user:catalog:item_interaction',
      icon: Wallet,
    },
    {
      key: 'apartment',
      labelVi: 'Căn hộ (Vinhomes)',
      labelEn: 'Apartment (Vinhomes)',
      events: 'admin:catalog:item_upserted ↔ user:catalog:item_interaction',
      icon: Building2,
    },
    {
      key: 'complex',
      labelVi: 'Quần thể (Vinpearl)',
      labelEn: 'Complex (Vinpearl)',
      events: 'admin:catalog:item_upserted ↔ user:catalog:item_interaction',
      icon: Landmark,
    },
    {
      key: 'automotive',
      labelVi: 'Ô tô (VinFast)',
      labelEn: 'Automotive (VinFast)',
      events: 'admin:catalog:item_upserted ↔ user:catalog:item_interaction',
      icon: Car,
    },
    {
      key: 'notifications',
      labelVi: 'Thông báo',
      labelEn: 'Notifications',
      events: 'admin:notification:synced ↔ user:notification:push',
      icon: Bell,
    },
    {
      key: 'chat',
      labelVi: 'Khung chat CSKH',
      labelEn: 'Support Chat',
      events: 'admin:chat:message_sent ↔ user:chat:message_sent',
      icon: MessageSquare,
    },
    {
      key: 'account',
      labelVi: 'Tài khoản & Ngân hàng',
      labelEn: 'Registered Account',
      events: 'admin:account:synced ↔ user:account:upsert',
      icon: UserCheck,
    },
    {
      key: 'history',
      labelVi: 'Lịch sử & Nạp/Rút',
      labelEn: 'Activity History',
      events: 'admin:history:synced ↔ user:history:append',
      icon: History,
    },
    {
      key: 'mailbox',
      labelVi: 'Hòm thư & Hợp đồng',
      labelEn: 'Mailbox & Contracts',
      events: 'admin:mailbox:letter_sent ↔ user:mailbox:letter_read',
      icon: Mail,
    },
  ];

  const handleToggleChannel = (key: SyncChannelKey) => {
    onUpdateSyncConfig({
      ...syncConfig,
      channels: {
        ...syncConfig.channels,
        [key]: !syncConfig.channels[key],
      },
    });
  };

  const handleCopyContract = async () => {
    const resolvedOrigin =
      syncConfig.userAppUrl ||
      (typeof window !== 'undefined' ? window.location.origin : '<YOUR_USER_APP_URL>');
    const contract = {
      protocol: USER_SYNC_PROTOCOL,
      broadcastChannel: USER_SYNC_BROADCAST_CHANNEL,
      windowBridge: 'window.AnhLeoUserSync',
      userAppUrl: resolvedOrigin,
      apiEndpoint: syncConfig.apiEndpoint || '<OPTIONAL_SYNC_API_URL>',
      channels: {
        fund: {
          enabled: syncConfig.channels.fund,
          category: 'house',
          domHook: '[data-sync-hook="fund"]',
          outbound: ['admin:catalog:item_upserted', 'admin:catalog:item_deleted', 'admin:catalog:snapshot'],
          inbound: ['user:catalog:item_upserted', 'user:catalog:item_interaction', 'user:catalog:request_snapshot'],
        },
        apartment: {
          enabled: syncConfig.channels.apartment,
          category: 'apartment',
          domHook: '[data-sync-hook="apartment"]',
          outbound: ['admin:catalog:item_upserted', 'admin:catalog:item_deleted', 'admin:catalog:snapshot'],
          inbound: ['user:catalog:item_upserted', 'user:catalog:item_interaction', 'user:catalog:request_snapshot'],
        },
        complex: {
          enabled: syncConfig.channels.complex,
          category: 'office',
          domHook: '[data-sync-hook="complex"]',
          outbound: ['admin:catalog:item_upserted', 'admin:catalog:item_deleted', 'admin:catalog:snapshot'],
          inbound: ['user:catalog:item_upserted', 'user:catalog:item_interaction', 'user:catalog:request_snapshot'],
        },
        automotive: {
          enabled: syncConfig.channels.automotive,
          category: 'land',
          domHook: '[data-sync-hook="automotive"]',
          outbound: ['admin:catalog:item_upserted', 'admin:catalog:item_deleted', 'admin:catalog:snapshot'],
          inbound: ['user:catalog:item_upserted', 'user:catalog:item_interaction', 'user:catalog:request_snapshot'],
        },
        notifications: {
          enabled: syncConfig.channels.notifications,
          domHook: '[data-sync-hook="notifications"]',
          outbound: ['admin:notification:synced', 'admin:notifications:snapshot'],
          inbound: ['user:notification:push', 'user:notifications:request_snapshot'],
        },
        chat: {
          enabled: syncConfig.channels.chat,
          domHook: '[data-sync-hook="chat"]',
          outbound: ['admin:chat:message_sent', 'admin:chat:marked_read'],
          inbound: ['user:chat:message_sent'],
        },
        account: {
          enabled: syncConfig.channels.account,
          domHook: '[data-sync-hook="account"]',
          fields: ['userCode', 'userName', 'userPhone', 'bankName', 'bankAccountNumber', 'email', 'address', 'verified'],
          outbound: ['admin:account:synced'],
          inbound: ['user:account:upsert'],
        },
        history: {
          enabled: syncConfig.channels.history,
          domHook: '[data-sync-hook="history"]',
          outbound: ['admin:history:synced'],
          inbound: ['user:history:append'],
        },
        mailbox: {
          enabled: syncConfig.channels.mailbox,
          domHook: '[data-sync-hook="mailbox"]',
          outbound: ['admin:mailbox:letter_sent', 'admin:mailbox:letter_deleted'],
          inbound: ['user:mailbox:letter_read'],
        },
        quickToggles: {
          domHooks: ['[data-quick-hook="blue_check_1"]', '[data-quick-hook="blue_check_2"]'],
          outbound: ['admin:quick_toggle:changed'],
        },
        snapshot: {
          request: 'user:sync:request_snapshot',
          response: 'admin:sync:snapshot',
        },
      },
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(contract, null, 2));
      setCopiedContract(true);
      window.setTimeout(() => setCopiedContract(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleAddReferralCode = async () => {
    const clean = newReferralCode.trim().toUpperCase();
    if (!clean || savingReferral) return;
    if (referralConfig.codes.includes(clean)) {
      setNewReferralCode('');
      return;
    }
    setSavingReferral(true);
    try {
      await onUpdateReferralConfig({
        ...referralConfig,
        codes: [...referralConfig.codes, clean],
      });
      setNewReferralCode('');
    } finally {
      setSavingReferral(false);
    }
  };

  const handleRemoveReferralCode = async (code: string) => {
    if (referralConfig.codes.length <= 1 || savingReferral) return;
    setSavingReferral(true);
    try {
      await onUpdateReferralConfig({
        ...referralConfig,
        codes: referralConfig.codes.filter((c) => c !== code),
      });
    } finally {
      setSavingReferral(false);
    }
  };

  return (
    <section className="space-y-4 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-white">{t.settingsTitle}</h2>
        <p className="text-xs text-slate-400 mt-0.5">{t.settingsSubtitle}</p>
      </div>

      {/* Admin Profile Summary Card */}
      <div className="rounded-[24px] bg-[#252642] p-4 flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={ADMIN_AVATAR_URL}
            alt={ADMIN_NAME}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover ring-2 ring-[#584CF4] shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-lg font-bold text-white truncate">{ADMIN_NAME}</h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#584CF4]/25 text-[#B4AEFF] border border-[#584CF4]/40">
                Super Admin
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1BB97D]/20 text-[#1BB97D]">
                {isVi ? 'Đồng bộ đa thiết bị' : 'Cloud Sync'}
              </span>
            </div>
            <p className="text-xs text-slate-400">{t.adminRole}</p>
            <p className="text-xs font-mono tabular-nums text-[#1BB97D] mt-1">
              {totalMembers} {isVi ? 'hội viên' : 'members'} · {totalProjects}{' '}
              {isVi ? 'dự án' : 'projects'} · {formatVnd(totalWalletBalance)}
            </p>
          </div>
        </div>
      </div>

      {/* Cross-Device Supabase Cloud Sync Card */}
      <div className="rounded-[24px] bg-[#252642] border border-[#38BDF8]/30 p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Cloud className="w-4 h-4 text-[#38BDF8] shrink-0" />
              <span className="text-sm font-bold text-white">
                {isVi
                  ? 'Đồng bộ đám mây Supabase'
                  : 'Supabase Cloud Sync'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  cloudStatus?.ok
                    ? 'bg-[#1BB97D]/20 text-[#1BB97D]'
                    : 'bg-[#F46B5B]/20 text-[#F46B5B]'
                }`}
              >
                {cloudStatus?.ok
                  ? isVi ? 'Đang hoạt động' : 'Connected'
                  : isVi ? 'Chưa kết nối' : 'Disconnected'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isVi
                ? 'Dữ liệu hội viên, số dư và lịch sử nạp/rút được đồng bộ trực tiếp qua Supabase. Telegram đã ngắt kết nối.'
                : 'Member data, balances and deposit/withdraw history sync directly through Supabase. Telegram is disconnected.'}
            </p>
          </div>
          <button
            type="button"
            disabled={cloudLoading}
            onClick={() => void refreshCloudStatus()}
            aria-label="Refresh Supabase status"
            className="w-9 h-9 rounded-xl bg-[#1C1D35] hover:bg-[#2F3154] text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Cloud className={`w-4 h-4 ${cloudLoading ? 'animate-pulse text-[#38BDF8]' : ''}`} />
          </button>
        </div>
        <div className="rounded-2xl bg-[#1C1D35] border border-white/8 p-3 space-y-1.5 text-xs text-slate-300">
          <p className="font-semibold text-white">
            {isVi ? 'Endpoint' : 'Endpoint'}
          </p>
          <p className="break-all font-mono text-[11px]">{VINCLUB_SYNC_ENDPOINT}</p>
          {cloudStatus && (
            <p className={cloudStatus.ok ? 'text-[#1BB97D]' : 'text-[#F46B5B]'}>
              {cloudStatus.ok
                ? `${isVi ? 'Trạng thái' : 'Status'}: OK · Revision ${cloudStatus.revision ?? 0}`
                : cloudStatus.error || (isVi ? 'Không thể kết nối Supabase.' : 'Could not connect to Supabase.')}
            </p>
          )}
        </div>
      </div>

      {/* Referral Codes Config (e.g. V-ECU) */}
      <div className="rounded-[24px] bg-[#252642] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <KeyRound className="w-4 h-4 text-[#FFA56B]" />
            <span>{isVi ? 'Mã giới thiệu đăng ký hội viên' : 'Member Referral Codes'}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={referralConfig.required}
            onClick={() =>
              void onUpdateReferralConfig({
                ...referralConfig,
                required: !referralConfig.required,
              })
            }
            className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
              referralConfig.required
                ? 'bg-[#1BB97D]/20 text-[#1BB97D]'
                : 'bg-[#1C1D35] text-slate-400'
            }`}
          >
            {referralConfig.required
              ? isVi
                ? 'Bắt buộc nhập mã'
                : 'Required'
              : isVi
                ? 'Tùy chọn'
                : 'Optional'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {referralConfig.codes.map((code) => (
            <span
              key={code}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1C1D35] border border-white/10 font-mono text-xs font-bold text-white"
            >
              <span>{code}</span>
              {referralConfig.codes.length > 1 && (
                <button
                  type="button"
                  onClick={() => void handleRemoveReferralCode(code)}
                  aria-label={`Remove ${code}`}
                  className="text-slate-400 hover:text-[#F46B5B] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={newReferralCode}
            onChange={(e) => setNewReferralCode(e.target.value)}
            placeholder={isVi ? 'Thêm mã mới (VD: V-ECU)...' : 'Add referral code...'}
            className="flex-1 h-10 px-3 rounded-xl bg-[#191930] text-xs font-mono uppercase text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
          />
          <button
            type="button"
            disabled={!newReferralCode.trim() || savingReferral}
            onClick={() => void handleAddReferralCode()}
            className="h-10 px-4 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-45 text-white text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isVi ? 'Thêm mã' : 'Add'}</span>
          </button>
        </div>
      </div>

      {/* Daily 09:00 Interest Auto Cron Card */}
      <div className="rounded-[24px] bg-[#252642] p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Coins className="w-4 h-4 text-[#1BB97D]" />
            <span>{isVi ? 'Chốt lãi tự động 09:00 (GMT+7)' : 'Daily 09:00 Auto Interest'}</span>
          </div>
          {onRunDailyInterest && (
            <button
              type="button"
              disabled={interestBusy}
              onClick={() => void onRunDailyInterest()}
              className="h-9 px-3.5 rounded-xl bg-[#1BB97D] hover:bg-[#22CE8C] disabled:opacity-50 text-[#0E1726] text-xs font-bold cursor-pointer shrink-0"
            >
              {interestBusy ? 'Đang chạy...' : isVi ? 'Chốt lãi ngay' : 'Run Now'}
            </button>
          )}
        </div>
        <p className="text-xs text-slate-400">
          {serverCronStatus?.lastRunDate
            ? `Lần chốt gần nhất trên máy chủ: ${serverCronStatus.lastRunDate}${
                serverCronStatus.lastSummary
                  ? ` · Cộng lãi ${serverCronStatus.lastSummary.creditedCount} tài khoản (+${formatVnd(serverCronStatus.lastSummary.totalInterestPaid)})`
                  : ''
              }`
            : isVi
              ? 'Hệ thống tự động cộng lãi theo hạng thẻ Member (0.2%), Gold (0.4%), Platinum (0.8%), Diamond (1.2%) lúc 09:00 hàng ngày.'
              : 'Automatically credits daily tier yield at 09:00 Vietnam time.'}
        </p>
      </div>

      {/* 9-Channel User App Sync Connectors (ANH_LEO_USER_SYNC_V1) */}
      <div className="rounded-[24px] bg-[#252642] p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <Link2 className="w-4 h-4 text-[#38BDF8]" />
              <span>
                {isVi
                  ? 'Móc nối đồng bộ 2 chiều (ANH_LEO_USER_SYNC_V1)'
                  : 'User Page Sync Connectors'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {isVi
                ? 'Đã kết nối đồng bộ đa thiết bị thời gian thực qua Supabase Cloud + BroadcastChannel.'
                : 'Connected live across all devices via Supabase Cloud + BroadcastChannel.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyContract()}
            className="h-9 px-3 rounded-xl bg-[#1C1D35] hover:bg-[#2F3154] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            {copiedContract ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#1BB97D]" />
                <span>{isVi ? 'Đã chép' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{isVi ? 'Chép cấu hình' : 'Copy Spec'}</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {syncChannels.map(({ key, labelVi, labelEn, events, icon: Icon }) => {
            const enabled = syncConfig.channels[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleToggleChannel(key)}
                className={`p-3 rounded-2xl text-left border transition-colors cursor-pointer touch-manipulation ${
                  enabled
                    ? 'bg-[#1C1D35] border-[#584CF4]/50 text-white'
                    : 'bg-[#191930] border-white/6 text-slate-400'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        enabled ? 'text-[#38BDF8]' : 'text-slate-500'
                      }`}
                    />
                    <span className="text-xs font-bold truncate">
                      {isVi ? labelVi : labelEn}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-semibold shrink-0 ${
                      enabled ? 'text-[#1BB97D]' : 'text-slate-500'
                    }`}
                  >
                    {enabled ? (isVi ? 'Đã nối' : 'Active') : isVi ? 'Tắt' : 'Off'}
                  </span>
                </div>
                <p className="text-[10px] font-mono text-slate-400 truncate mt-1.5">
                  {events}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-300">
              {isVi ? 'Đường dẫn trang hội viên' : 'User App URL'}
            </label>
            <input
              type="url"
              value={syncConfig.userAppUrl}
              onChange={(e) =>
                onUpdateSyncConfig({ ...syncConfig, userAppUrl: e.target.value })
              }
              placeholder="https://vinclub.cloud.run"
              className="w-full h-10 px-3 rounded-xl bg-[#191930] text-xs text-white border border-white/10 focus:border-[#584CF4] focus:outline-none placeholder:text-slate-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-slate-300">
              {isVi ? 'API / Webhook đồng bộ (tùy chọn)' : 'Sync API Endpoint (optional)'}
            </label>
            <input
              type="url"
              value={syncConfig.apiEndpoint}
              onChange={(e) =>
                onUpdateSyncConfig({ ...syncConfig, apiEndpoint: e.target.value })
              }
              placeholder="https://api.domain.com/sync"
              className="w-full h-10 px-3 rounded-xl bg-[#191930] text-xs text-white border border-white/10 focus:border-[#584CF4] focus:outline-none placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Language Switcher */}
      <div className="rounded-[24px] bg-[#252642] p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Globe className="w-4 h-4 text-[#5D52FF]" />
          <span>{isVi ? 'Ngôn ngữ hiển thị' : 'Interface Language'}</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeLanguage('vi')}
            className={`min-h-[48px] rounded-2xl text-sm font-semibold cursor-pointer touch-manipulation transition-colors ${
              language === 'vi'
                ? 'bg-[#584CF4] text-white'
                : 'bg-[#1C1D35] text-slate-300 hover:bg-[#2F3154]'
            }`}
          >
            Tiếng Việt
          </button>
          <button
            type="button"
            onClick={() => onChangeLanguage('en')}
            className={`min-h-[48px] rounded-2xl text-sm font-semibold cursor-pointer touch-manipulation transition-colors ${
              language === 'en'
                ? 'bg-[#584CF4] text-white'
                : 'bg-[#1C1D35] text-slate-300 hover:bg-[#2F3154]'
            }`}
          >
            English
          </button>
        </div>
      </div>

      {/* Layout Mode Preference */}
      <div className="rounded-[24px] bg-[#252642] p-4 space-y-3">
        <p className="text-sm font-semibold text-white">
          {isVi ? 'Kiểu bố cục Trang chủ' : 'Default Home Layout Style'}
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => onChangeLayoutMode('overview')}
            className={`min-h-[48px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation transition-colors ${
              layoutMode === 'overview'
                ? 'bg-[#F46B5B] text-white'
                : 'bg-[#1C1D35] text-slate-300 hover:bg-[#2F3154]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            <span>{t.layoutOverview}</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeLayoutMode('feed')}
            className={`min-h-[48px] px-3 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation transition-colors ${
              layoutMode === 'feed'
                ? 'bg-[#F46B5B] text-white'
                : 'bg-[#1C1D35] text-slate-300 hover:bg-[#2F3154]'
            }`}
          >
            <LayoutList className="w-4 h-4" />
            <span>{t.layoutFeed}</span>
          </button>
        </div>
      </div>

      {/* Navigation & Logout Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onSwitchToMemberApp}
          className="min-h-[48px] px-4 rounded-2xl bg-[#252642] hover:bg-[#2E3054] text-slate-200 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
        >
          <ArrowLeft className="w-4 h-4 text-[#38BDF8]" />
          <span>{isVi ? 'Xem ứng dụng hội viên' : 'Open Member App'}</span>
        </button>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[48px] px-4 rounded-2xl bg-[#F46B5B]/15 hover:bg-[#F46B5B]/25 border border-[#F46B5B]/35 text-[#F46B5B] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <LogOut className="w-4 h-4" />
            <span>{isVi ? 'Đăng xuất Quản trị viên' : 'Sign Out Admin'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
