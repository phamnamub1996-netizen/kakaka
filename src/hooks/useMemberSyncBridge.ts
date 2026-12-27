import { useEffect, useRef } from 'react';
import type { Account } from './useAccount';
import {
  brandToPropertyType,
  formatUnmaskedBankNumber,
  getPrimaryCard,
} from '../components/admin-v2/vinclubAdapter';
import {
  propertyTypeToSyncChannel,
  userSyncBridge,
} from '../services/userSyncBridge';

/**
 * Kết nối ứng dụng hội viên (/) với kênh đồng bộ ANH_LEO_USER_SYNC_V1
 * (BroadcastChannel `anh_leo_estate_user_sync_v1` & `window.AnhLeoUserSync`)
 * song song với đồng bộ Firebase Realtime của `useAccount` (không gây ghi lặp).
 */
export function useMemberSyncBridge(account: Account, isAdminRoute: boolean) {
  const prevCskhCountRef = useRef(account.cskhMessages.length);
  const prevInvCountRef = useRef(account.investments.length);
  const prevActiveUserRef = useRef(account.activeUserId);

  useEffect(() => {
    if (isAdminRoute || !account.isAuthenticated) return undefined;

    const currentUser = account.admin.users.find((u) => u.id === account.activeUserId);
    if (!currentUser) return undefined;

    if (prevActiveUserRef.current !== account.activeUserId) {
      prevActiveUserRef.current = account.activeUserId;
      prevCskhCountRef.current = account.cskhMessages.length;
      prevInvCountRef.current = account.investments.length;

      const primaryCard = getPrimaryCard(currentUser);
      userSyncBridge.emitFromUserApp({
        channel: 'account',
        type: 'user:account:upsert',
        userCode: currentUser.memberCode,
        originApp: 'vinclub-member',
        payload: {
          userCode: currentUser.memberCode,
          userName: currentUser.fullName,
          userPhone: currentUser.phone,
          bankName: primaryCard?.bankFullName || primaryCard?.bank,
          bankAccountNumber: primaryCard ? formatUnmaskedBankNumber(primaryCard) : undefined,
          balance: currentUser.points,
          email: currentUser.info?.email,
          address: currentUser.info?.address,
          verified: currentUser.kyc.status === 'verified',
          tier: currentUser.tier,
          tierLockedByAdmin: Boolean(currentUser.tierLockedByAdmin),
          registeredAt: currentUser.registeredAt,
        },
      });
    }

    if (account.cskhMessages.length > prevCskhCountRef.current) {
      const latest = account.cskhMessages[account.cskhMessages.length - 1];
      if (latest && latest.from === 'user') {
        userSyncBridge.emitFromUserApp({
          channel: 'chat',
          type: 'user:chat:message_sent',
          userCode: currentUser.memberCode,
          originApp: 'vinclub-member',
          payload: {
            userName: currentUser.fullName,
            userPhone: currentUser.phone,
            text: latest.text || undefined,
            imageUrl: latest.images?.[0]?.url,
          },
        });
      }
    }
    prevCskhCountRef.current = account.cskhMessages.length;

    if (account.investments.length > prevInvCountRef.current) {
      const latestInv = account.investments[0];
      if (latestInv) {
        const channel = propertyTypeToSyncChannel(brandToPropertyType(latestInv.brand));
        userSyncBridge.emitFromUserApp({
          channel,
          type: 'user:catalog:item_interaction',
          userCode: currentUser.memberCode,
          originApp: 'vinclub-member',
          payload: {
            propertyId: latestInv.projectId,
            propertyTitle: latestInv.projectName,
            action: 'booked',
            userName: currentUser.fullName,
            detail: `Đầu tư gói ${latestInv.projectName} (${latestInv.durationText})`,
          },
        });
      }
    }
    prevInvCountRef.current = account.investments.length;

    return undefined;
  }, [
    isAdminRoute,
    account.isAuthenticated,
    account.activeUserId,
    account.cskhMessages,
    account.investments,
    account.admin.users,
  ]);
}
