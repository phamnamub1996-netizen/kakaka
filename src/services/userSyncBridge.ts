import type {
  AdminNotification,
  CatalogSyncChannelKey,
  ChatConversation,
  ChatMessage,
  PropertyItem,
  PropertyType,
  SyncChannelKey,
  UserHistoryEntry,
  UserMailItem,
} from '../components/admin-v2/types';
import type { CardTier } from '../types';

export const USER_SYNC_PROTOCOL = 'ANH_LEO_USER_SYNC_V1' as const;
export const USER_SYNC_BROADCAST_CHANNEL = 'anh_leo_estate_user_sync_v1';
const CONNECTOR_CONFIG_STORAGE_KEY = 'anh_leo_user_sync_config_v1';

export function propertyTypeToSyncChannel(
  category: PropertyType,
): CatalogSyncChannelKey {
  switch (category) {
    case 'house':
      return 'fund';
    case 'apartment':
      return 'apartment';
    case 'office':
      return 'complex';
    case 'land':
      return 'automotive';
  }
}

export function syncChannelToPropertyType(
  channel: CatalogSyncChannelKey,
): PropertyType {
  switch (channel) {
    case 'fund':
      return 'house';
    case 'apartment':
      return 'apartment';
    case 'complex':
      return 'office';
    case 'automotive':
      return 'land';
  }
}

export interface UserSyncConnectorConfig {
  /** Base URL của ứng dụng hội viên (mặc định tự nhận origin hiện tại) */
  userAppUrl: string;
  /** Optional REST/Webhook endpoint cho đồng bộ backend ngoài */
  apiEndpoint: string;
  /** Công tắc bật/tắt 9 kênh đồng bộ 2 chiều */
  channels: Record<SyncChannelKey, boolean>;
}

export const DEFAULT_SYNC_CONNECTOR_CONFIG: UserSyncConnectorConfig = {
  userAppUrl: '',
  apiEndpoint: '',
  channels: {
    chat: true,
    account: true,
    history: true,
    mailbox: true,
    fund: true,
    apartment: true,
    complex: true,
    automotive: true,
    notifications: true,
  },
};

export interface AccountSyncPayload {
  userCode: string;
  userName: string;
  userPhone: string;
  bankName?: string;
  bankAccountNumber?: string;
  balance?: number;
  accountDisabled?: boolean;
  verifiedTickActive?: boolean;
  email?: string;
  address?: string;
  verified?: boolean;
  tier?: CardTier;
  tierLockedByAdmin?: boolean;
  registeredAt?: string;
  propertyTitle?: string;
}

export interface HistorySyncPayload {
  userCode: string;
  registeredAt?: string;
  lastUpdated?: string;
  viewedPropertiesCount?: number;
  savedPropertiesCount?: number;
  entry?: UserHistoryEntry;
  entries?: UserHistoryEntry[];
}

export interface UserSyncSnapshot {
  userCode: string;
  conversationId: string;
  chat: {
    messages: ChatMessage[];
    unreadCount: number;
    status: ChatConversation['status'];
    lastUpdated: string;
  };
  account: AccountSyncPayload;
  history: {
    registeredAt: string;
    lastUpdated: string;
    viewedPropertiesCount: number;
    savedPropertiesCount: number;
    entries: UserHistoryEntry[];
  };
  mailbox: UserMailItem[];
}

/** Outbound events emitted from Admin -> User App */
export type AdminToUserSyncEvent =
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'chat';
      type: 'admin:chat:message_sent';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: { message: ChatMessage };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'chat';
      type: 'admin:chat:marked_read';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: { unreadCount: 0 };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'account';
      type: 'admin:account:synced';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: AccountSyncPayload;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'history';
      type: 'admin:history:synced';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: HistorySyncPayload;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'mailbox';
      type: 'admin:mailbox:letter_sent';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: { mail: UserMailItem };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'mailbox';
      type: 'admin:mailbox:letter_deleted';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: { mailId: string };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'all';
      type: 'admin:sync:snapshot';
      userCode: string;
      conversationId: string;
      timestamp: string;
      payload: UserSyncSnapshot;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: CatalogSyncChannelKey;
      type: 'admin:catalog:item_upserted';
      timestamp: string;
      payload: { item: PropertyItem };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: CatalogSyncChannelKey;
      type: 'admin:catalog:item_deleted';
      timestamp: string;
      payload: { propertyId: string; category: PropertyType };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: CatalogSyncChannelKey | 'all';
      type: 'admin:catalog:snapshot';
      timestamp: string;
      payload: { items: PropertyItem[] };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'notifications';
      type: 'admin:notification:synced';
      timestamp: string;
      payload: { notification: AdminNotification };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'notifications';
      type: 'admin:notifications:snapshot';
      timestamp: string;
      payload: { notifications: AdminNotification[] };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'admin_to_user';
      channel: 'all';
      type: 'admin:quick_toggle:changed';
      timestamp: string;
      payload: { slot: string; enabled: boolean };
    };

/** Inbound events sent from User App -> Admin */
export type UserToAdminSyncEvent =
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'chat';
      type: 'user:chat:message_sent';
      userCode?: string;
      originApp?: string;
      timestamp?: string;
      payload: {
        userName: string;
        userPhone: string;
        propertyTitle?: string;
        text?: string;
        imageUrl?: string;
      };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'account';
      type: 'user:account:upsert';
      userCode: string;
      originApp?: string;
      timestamp?: string;
      payload: AccountSyncPayload;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'history';
      type: 'user:history:append';
      userCode: string;
      originApp?: string;
      timestamp?: string;
      payload: HistorySyncPayload;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'mailbox';
      type: 'user:mailbox:letter_read';
      userCode: string;
      originApp?: string;
      timestamp?: string;
      payload: { mailId: string };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: CatalogSyncChannelKey;
      type: 'user:catalog:item_upserted';
      userCode?: string;
      originApp?: string;
      timestamp?: string;
      payload: {
        item: PropertyItem;
        userName?: string;
      };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: CatalogSyncChannelKey;
      type: 'user:catalog:item_interaction';
      userCode?: string;
      originApp?: string;
      timestamp?: string;
      payload: {
        propertyId?: string;
        propertyTitle: string;
        action: 'viewed' | 'saved' | 'inquired' | 'booked';
        userName: string;
        detail?: string;
      };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: CatalogSyncChannelKey | 'all';
      type: 'user:catalog:request_snapshot';
      originApp?: string;
      timestamp?: string;
      payload?: { category?: CatalogSyncChannelKey };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'notifications';
      type: 'user:notification:push';
      userCode?: string;
      originApp?: string;
      timestamp?: string;
      payload: Omit<AdminNotification, 'id' | 'read'> & { read?: boolean };
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'notifications';
      type: 'user:notifications:request_snapshot';
      originApp?: string;
      timestamp?: string;
    }
  | {
      protocol: typeof USER_SYNC_PROTOCOL;
      direction: 'user_to_admin';
      channel: 'all';
      type: 'user:sync:request_snapshot';
      userCode?: string;
      originApp?: string;
      timestamp?: string;
      payload?: { userPhone?: string };
    };

export interface ExternalSyncAdapter {
  name: string;
  send: (event: AdminToUserSyncEvent) => void | Promise<void>;
}

type InboundHandler = (event: UserToAdminSyncEvent) => void;
type OutboundHandler = (event: AdminToUserSyncEvent) => void;
type SnapshotProvider = (userCodeOrPhone?: string) => UserSyncSnapshot | UserSyncSnapshot[] | null;
type CatalogSnapshotProvider = (channel?: CatalogSyncChannelKey) => PropertyItem[];
type NotificationsSnapshotProvider = () => AdminNotification[];

export function loadSyncConnectorConfig(): UserSyncConnectorConfig {
  const defaultOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  try {
    const raw = localStorage.getItem(CONNECTOR_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserSyncConnectorConfig>;
      return {
        userAppUrl:
          typeof parsed.userAppUrl === 'string' && parsed.userAppUrl.trim()
            ? parsed.userAppUrl
            : defaultOrigin,
        apiEndpoint: typeof parsed.apiEndpoint === 'string' ? parsed.apiEndpoint : '',
        channels: {
          chat: parsed.channels?.chat ?? true,
          account: parsed.channels?.account ?? true,
          history: parsed.channels?.history ?? true,
          mailbox: parsed.channels?.mailbox ?? true,
          fund: parsed.channels?.fund ?? true,
          apartment: parsed.channels?.apartment ?? true,
          complex: parsed.channels?.complex ?? true,
          automotive: parsed.channels?.automotive ?? true,
          notifications: parsed.channels?.notifications ?? true,
        },
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    ...DEFAULT_SYNC_CONNECTOR_CONFIG,
    userAppUrl: defaultOrigin,
  };
}

export function saveSyncConnectorConfig(config: UserSyncConnectorConfig): void {
  try {
    localStorage.setItem(CONNECTOR_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function buildUserSyncSnapshot(conversation: ChatConversation): UserSyncSnapshot {
  return {
    userCode: conversation.profile.userCode,
    conversationId: conversation.id,
    chat: {
      messages: conversation.messages,
      unreadCount: conversation.unreadCount,
      status: conversation.status,
      lastUpdated: conversation.lastUpdated,
    },
    account: {
      userCode: conversation.profile.userCode,
      userName: conversation.userName,
      userPhone: conversation.userPhone,
      bankName: conversation.profile.bankName,
      bankAccountNumber: conversation.profile.bankAccountNumber,
      balance: conversation.profile.balance ?? 0,
      accountDisabled: conversation.profile.accountDisabled ?? false,
      verifiedTickActive: conversation.profile.verifiedTickActive ?? false,
      email: conversation.profile.email,
      address: conversation.profile.address,
      verified: conversation.profile.verified,
      registeredAt: conversation.profile.registeredAt,
      propertyTitle: conversation.propertyTitle,
    },
    history: {
      registeredAt: conversation.profile.registeredAt,
      lastUpdated: conversation.lastUpdated,
      viewedPropertiesCount: conversation.profile.viewedPropertiesCount,
      savedPropertiesCount: conversation.profile.savedPropertiesCount,
      entries: conversation.profile.historyEntries ?? [],
    },
    mailbox: conversation.profile.mailbox ?? [],
  };
}

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type UserToAdminSyncEventInput = DistributiveOmit<
  UserToAdminSyncEvent,
  'protocol' | 'direction'
>;

class UserSyncBridge {
  private config: UserSyncConnectorConfig = loadSyncConnectorConfig();
  private broadcast: BroadcastChannel | null = null;
  private inboundHandlers = new Set<InboundHandler>();
  private outboundHandlers = new Set<OutboundHandler>();
  private externalAdapters = new Set<ExternalSyncAdapter>();
  private snapshotProvider: SnapshotProvider | null = null;
  private catalogSnapshotProvider: CatalogSnapshotProvider | null = null;
  private notificationsSnapshotProvider: NotificationsSnapshotProvider | null = null;
  private listening = false;

  constructor() {
    this.initTransports();
  }

  private initTransports() {
    if (typeof window === 'undefined' || this.listening) return;
    this.listening = true;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.broadcast = new BroadcastChannel(USER_SYNC_BROADCAST_CHANNEL);
        this.broadcast.onmessage = (evt: MessageEvent) => {
          this.handleIncomingRaw(evt.data);
        };
      } catch {
        this.broadcast = null;
      }
    }

    window.addEventListener('message', (evt: MessageEvent) => {
      if (this.config.userAppUrl) {
        try {
          const allowedOrigin = new URL(this.config.userAppUrl).origin;
          if (evt.origin !== allowedOrigin && evt.origin !== window.location.origin) {
            return;
          }
        } catch {
          if (evt.origin !== window.location.origin) return;
        }
      } else if (evt.origin !== window.location.origin) {
        return;
      }
      this.handleIncomingRaw(evt.data);
    });

    (window as unknown as Record<string, unknown>).AnhLeoUserSync = {
      protocol: USER_SYNC_PROTOCOL,
      broadcastChannel: USER_SYNC_BROADCAST_CHANNEL,
      pushFromUserApp: (event: UserToAdminSyncEventInput) =>
        this.receiveFromUserApp({
          ...event,
          protocol: USER_SYNC_PROTOCOL,
          direction: 'user_to_admin',
        } as UserToAdminSyncEvent),
      registerAdapter: (adapter: ExternalSyncAdapter) => this.registerAdapter(adapter),
      getSnapshot: (userCodeOrPhone?: string) => this.getSnapshot(userCodeOrPhone),
      getCatalogSnapshot: (channel?: CatalogSyncChannelKey) =>
        this.getCatalogSnapshot(channel),
      getNotificationsSnapshot: () => this.getNotificationsSnapshot(),
      getConfig: () => this.getConfig(),
    };
  }

  private handleIncomingRaw(raw: unknown) {
    if (!raw || typeof raw !== 'object') return;
    const candidate = raw as Partial<UserToAdminSyncEvent | AdminToUserSyncEvent>;
    if (candidate.protocol !== USER_SYNC_PROTOCOL || !candidate.type) {
      return;
    }
    if (candidate.direction === 'user_to_admin') {
      this.receiveFromUserApp(candidate as UserToAdminSyncEvent);
    } else if (candidate.direction === 'admin_to_user') {
      this.outboundHandlers.forEach((handler) => {
        try {
          handler(candidate as AdminToUserSyncEvent);
        } catch {
          // Isolate listener errors
        }
      });
    }
  }

  getConfig(): UserSyncConnectorConfig {
    return this.config;
  }

  updateConfig(next: UserSyncConnectorConfig): void {
    this.config = next;
    saveSyncConnectorConfig(next);
  }

  setSnapshotProvider(provider: SnapshotProvider | null): void {
    this.snapshotProvider = provider;
  }

  setCatalogSnapshotProvider(provider: CatalogSnapshotProvider | null): void {
    this.catalogSnapshotProvider = provider;
  }

  setNotificationsSnapshotProvider(
    provider: NotificationsSnapshotProvider | null,
  ): void {
    this.notificationsSnapshotProvider = provider;
  }

  getSnapshot(userCodeOrPhone?: string): UserSyncSnapshot | UserSyncSnapshot[] | null {
    return this.snapshotProvider ? this.snapshotProvider(userCodeOrPhone) : null;
  }

  getCatalogSnapshot(channel?: CatalogSyncChannelKey): PropertyItem[] {
    return this.catalogSnapshotProvider ? this.catalogSnapshotProvider(channel) : [];
  }

  getNotificationsSnapshot(): AdminNotification[] {
    return this.notificationsSnapshotProvider
      ? this.notificationsSnapshotProvider()
      : [];
  }

  registerAdapter(adapter: ExternalSyncAdapter): () => void {
    this.externalAdapters.add(adapter);
    return () => {
      this.externalAdapters.delete(adapter);
    };
  }

  subscribeInbound(handler: InboundHandler): () => void {
    this.inboundHandlers.add(handler);
    return () => {
      this.inboundHandlers.delete(handler);
    };
  }

  subscribeAdminEvents(handler: OutboundHandler): () => void {
    this.outboundHandlers.add(handler);
    return () => {
      this.outboundHandlers.delete(handler);
    };
  }

  /** Used by Member App tab to broadcast User -> Admin events on anh_leo_estate_user_sync_v1 */
  emitFromUserApp(event: UserToAdminSyncEventInput): void {
    const full = {
      ...event,
      protocol: USER_SYNC_PROTOCOL,
      direction: 'user_to_admin',
      timestamp: event.timestamp ?? new Date().toISOString(),
    } as UserToAdminSyncEvent;
    try {
      this.broadcast?.postMessage(full);
    } catch {
      // Ignore closed channel errors
    }
  }

  receiveFromUserApp(event: UserToAdminSyncEvent): void {
    if (event.channel !== 'all' && !this.config.channels[event.channel]) {
      return;
    }
    this.inboundHandlers.forEach((handler) => {
      try {
        handler(event);
      } catch {
        // Isolate subscriber errors
      }
    });
  }

  emit(event: AdminToUserSyncEvent): void {
    if (event.channel !== 'all' && !this.config.channels[event.channel]) {
      return;
    }

    try {
      this.broadcast?.postMessage(event);
    } catch {
      // Ignore closed channel errors
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('anhleo:user-sync', { detail: event }));

      let targetOrigin = window.location.origin;
      if (this.config.userAppUrl) {
        try {
          targetOrigin = new URL(this.config.userAppUrl).origin;
        } catch {
          targetOrigin = window.location.origin;
        }
      }

      if (window.parent && window.parent !== window) {
        try {
          window.parent.postMessage(event, targetOrigin);
        } catch {
          // Ignore cross-origin frame restrictions
        }
      }
      if (window.opener && window.opener !== window) {
        try {
          window.opener.postMessage(event, targetOrigin);
        } catch {
          // Ignore opener restrictions
        }
      }
    }

    if (this.config.apiEndpoint.trim()) {
      const endpoint = this.config.apiEndpoint.trim();
      if (/^https?:\/\//i.test(endpoint)) {
        void fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(event),
          keepalive: true,
        }).catch(() => {
          // Non-blocking best-effort webhook delivery
        });
      }
    }

    this.externalAdapters.forEach((adapter) => {
      try {
        void adapter.send(event);
      } catch {
        // Isolate adapter errors
      }
    });
  }

  emitChatMessage(userCode: string, conversationId: string, message: ChatMessage) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'chat',
      type: 'admin:chat:message_sent',
      userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload: { message },
    });
  }

  emitChatRead(userCode: string, conversationId: string) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'chat',
      type: 'admin:chat:marked_read',
      userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload: { unreadCount: 0 },
    });
  }

  emitAccountSynced(conversationId: string, payload: AccountSyncPayload) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'account',
      type: 'admin:account:synced',
      userCode: payload.userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload,
    });
  }

  emitHistorySynced(conversationId: string, payload: HistorySyncPayload) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'history',
      type: 'admin:history:synced',
      userCode: payload.userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload,
    });
  }

  emitMailboxLetterSent(userCode: string, conversationId: string, mail: UserMailItem) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'mailbox',
      type: 'admin:mailbox:letter_sent',
      userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload: { mail },
    });
  }

  emitMailboxLetterDeleted(userCode: string, conversationId: string, mailId: string) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'mailbox',
      type: 'admin:mailbox:letter_deleted',
      userCode,
      conversationId,
      timestamp: new Date().toISOString(),
      payload: { mailId },
    });
  }

  emitSnapshot(snapshot: UserSyncSnapshot) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'all',
      type: 'admin:sync:snapshot',
      userCode: snapshot.userCode,
      conversationId: snapshot.conversationId,
      timestamp: new Date().toISOString(),
      payload: snapshot,
    });
  }

  emitCatalogItemUpserted(item: PropertyItem) {
    const channel = propertyTypeToSyncChannel(item.category);
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel,
      type: 'admin:catalog:item_upserted',
      timestamp: new Date().toISOString(),
      payload: { item },
    });
  }

  emitCatalogItemDeleted(propertyId: string, category: PropertyType) {
    const channel = propertyTypeToSyncChannel(category);
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel,
      type: 'admin:catalog:item_deleted',
      timestamp: new Date().toISOString(),
      payload: { propertyId, category },
    });
  }

  emitCatalogSnapshot(items: PropertyItem[], channel: CatalogSyncChannelKey | 'all' = 'all') {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel,
      type: 'admin:catalog:snapshot',
      timestamp: new Date().toISOString(),
      payload: { items },
    });
  }

  emitNotificationSynced(notification: AdminNotification) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'notifications',
      type: 'admin:notification:synced',
      timestamp: new Date().toISOString(),
      payload: { notification },
    });
  }

  emitNotificationsSnapshot(notifications: AdminNotification[]) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'notifications',
      type: 'admin:notifications:snapshot',
      timestamp: new Date().toISOString(),
      payload: { notifications },
    });
  }

  emitQuickToggleChanged(slot: string, enabled: boolean) {
    this.emit({
      protocol: USER_SYNC_PROTOCOL,
      direction: 'admin_to_user',
      channel: 'all',
      type: 'admin:quick_toggle:changed',
      timestamp: new Date().toISOString(),
      payload: { slot, enabled },
    });
  }
}

export const userSyncBridge = new UserSyncBridge();
