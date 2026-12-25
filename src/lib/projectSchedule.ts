import type {
  DirectInboxMessage,
  InvestmentProject,
  ProjectNotificationEventType,
} from '../types';
import { todayIso } from './format';

/** Tự động đóng gói dự án sau đúng 30 phút kể từ lúc mở */
export const AUTO_CLOSE_DURATION_MS = 30 * 60 * 1000;

export interface EffectiveProjectTiming {
  /** Trạng thái mở thực tế theo thời gian thực (ưu tiên mốc UTC epoch ms) */
  isEffectivelyOpen: boolean;
  /** Gói đang chờ đến giờ hẹn mở (scheduledOpenAt > nowMs) */
  isPendingScheduledOpen: boolean;
  /** Đã đến giờ hẹn mở nhưng Firestore chưa kịp cập nhật */
  isScheduledOpenDue: boolean;
  /** Đã vượt quá mốc autoCloseAt (30 phút) và cần khóa/đóng ngay */
  isAutoCloseExpired: boolean;
  /** Thời gian còn lại trước khi tự động đóng (ms), null nếu không có hẹn đóng */
  remainingOpenMs: number | null;
  /** Thời gian còn lại đến giờ hẹn mở (ms), null nếu không hẹn giờ */
  remainingUntilOpenMs: number | null;
  /** Mốc thời điểm mở thực tế (epoch ms) */
  effectiveOpenedAt: number | null;
  /** Mốc thời điểm tự động đóng thực tế (epoch ms) */
  effectiveAutoCloseAt: number | null;
}

/**
 * Đánh giá trạng thái đóng/mở gói dự án dựa trên UTC epoch ms (`scheduledOpenAt`, `autoCloseAt`).
 * Chạy đồng bộ tức thì trên cả Admin lẫn App Hội viên mà không phụ thuộc trình duyệt Admin có đang mở hay không.
 */
export function getEffectiveProjectTiming(
  project: InvestmentProject,
  nowMs = Date.now(),
): EffectiveProjectTiming {
  const scheduledOpenAt =
    typeof project.scheduledOpenAt === 'number' && project.scheduledOpenAt > 0
      ? project.scheduledOpenAt
      : null;
  const openedAt =
    typeof project.openedAt === 'number' && project.openedAt > 0 ? project.openedAt : null;
  const autoCloseAt =
    typeof project.autoCloseAt === 'number' && project.autoCloseAt > 0
      ? project.autoCloseAt
      : null;

  // Trường hợp 1: Gói có lịch hẹn mở
  if (scheduledOpenAt !== null) {
    if (nowMs < scheduledOpenAt) {
      // Chưa tới giờ hẹn mở -> giữ nguyên trạng thái hiện tại (nếu đang mở thì tính autoCloseAt nếu có)
      const currentlyOpen = project.isOpen !== false;
      if (currentlyOpen) {
        if (autoCloseAt !== null && nowMs >= autoCloseAt) {
          return {
            isEffectivelyOpen: false,
            isPendingScheduledOpen: true,
            isScheduledOpenDue: false,
            isAutoCloseExpired: true,
            remainingOpenMs: 0,
            remainingUntilOpenMs: scheduledOpenAt - nowMs,
            effectiveOpenedAt: openedAt,
            effectiveAutoCloseAt: autoCloseAt,
          };
        }
        return {
          isEffectivelyOpen: true,
          isPendingScheduledOpen: true,
          isScheduledOpenDue: false,
          isAutoCloseExpired: false,
          remainingOpenMs: autoCloseAt !== null ? Math.max(0, autoCloseAt - nowMs) : null,
          remainingUntilOpenMs: scheduledOpenAt - nowMs,
          effectiveOpenedAt: openedAt,
          effectiveAutoCloseAt: autoCloseAt,
        };
      }
      return {
        isEffectivelyOpen: false,
        isPendingScheduledOpen: true,
        isScheduledOpenDue: false,
        isAutoCloseExpired: false,
        remainingOpenMs: null,
        remainingUntilOpenMs: scheduledOpenAt - nowMs,
        effectiveOpenedAt: null,
        effectiveAutoCloseAt: null,
      };
    }

    // Đã tới hoặc vượt quá giờ hẹn mở!
    const computedAutoCloseAt = scheduledOpenAt + AUTO_CLOSE_DURATION_MS;
    if (nowMs < computedAutoCloseAt) {
      return {
        isEffectivelyOpen: true,
        isPendingScheduledOpen: false,
        isScheduledOpenDue: true,
        isAutoCloseExpired: false,
        remainingOpenMs: Math.max(0, computedAutoCloseAt - nowMs),
        remainingUntilOpenMs: 0,
        effectiveOpenedAt: scheduledOpenAt,
        effectiveAutoCloseAt: computedAutoCloseAt,
      };
    }

    // Đã qua luôn cả 30 phút sau giờ hẹn mở -> tự động đóng
    return {
      isEffectivelyOpen: false,
      isPendingScheduledOpen: false,
      isScheduledOpenDue: false,
      isAutoCloseExpired: true,
      remainingOpenMs: 0,
      remainingUntilOpenMs: null,
      effectiveOpenedAt: scheduledOpenAt,
      effectiveAutoCloseAt: computedAutoCloseAt,
    };
  }

  // Trường hợp 2: Gói đang mở (không có lịch hẹn chờ)
  if (project.isOpen !== false) {
    if (autoCloseAt !== null) {
      if (nowMs >= autoCloseAt) {
        return {
          isEffectivelyOpen: false,
          isPendingScheduledOpen: false,
          isScheduledOpenDue: false,
          isAutoCloseExpired: true,
          remainingOpenMs: 0,
          remainingUntilOpenMs: null,
          effectiveOpenedAt: openedAt,
          effectiveAutoCloseAt: autoCloseAt,
        };
      }
      return {
        isEffectivelyOpen: true,
        isPendingScheduledOpen: false,
        isScheduledOpenDue: false,
        isAutoCloseExpired: false,
        remainingOpenMs: Math.max(0, autoCloseAt - nowMs),
        remainingUntilOpenMs: null,
        effectiveOpenedAt: openedAt,
        effectiveAutoCloseAt: autoCloseAt,
      };
    }

    return {
      isEffectivelyOpen: true,
      isPendingScheduledOpen: false,
      isScheduledOpenDue: false,
      isAutoCloseExpired: false,
      remainingOpenMs: null,
      remainingUntilOpenMs: null,
      effectiveOpenedAt: openedAt,
      effectiveAutoCloseAt: null,
    };
  }

  // Trường hợp 3: Đang tạm đóng và không có lịch hẹn
  return {
    isEffectivelyOpen: false,
    isPendingScheduledOpen: false,
    isScheduledOpenDue: false,
    isAutoCloseExpired: false,
    remainingOpenMs: null,
    remainingUntilOpenMs: null,
    effectiveOpenedAt: openedAt,
    effectiveAutoCloseAt: null,
  };
}

/** Định dạng bộ đếm ngược dạng MM:SS (hoặc HH:MM:SS nếu >= 60 phút) */
export function formatCountdownMmSs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** Định dạng mốc thời gian hiển thị theo giờ địa phương thiết bị: HH:mm dd/MM/yyyy */
export function formatScheduleDateTime(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${hh}:${mm} · ${dd}/${mo}/${yyyy}`;
}

/** Định dạng ngắn gọn HH:mm dd/MM */
export function formatScheduleShort(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} ${dd}/${mo}`;
}

export const PROJECT_EVENT_META: Record<
  ProjectNotificationEventType,
  {
    label: string;
    shortLabel: string;
    badgeBg: string;
    badgeText: string;
    borderColor: string;
  }
> = {
  project_open: {
    label: 'Mở dự án',
    shortLabel: 'ĐANG MỞ DỰ ÁN',
    badgeBg: 'bg-[#e6f8f5]',
    badgeText: 'text-[#056b7a]',
    borderColor: 'border-[#0bb8c4]/30',
  },
  project_closing_soon: {
    label: 'Sắp đóng sau 30 phút',
    shortLabel: 'SẮP ĐÓNG (30 PHÚT)',
    badgeBg: 'bg-amber-50',
    badgeText: 'text-amber-800',
    borderColor: 'border-amber-200',
  },
  project_closed: {
    label: 'Đã đóng dự án',
    shortLabel: 'ĐÃ ĐÓNG DỰ ÁN',
    badgeBg: 'bg-slate-100',
    badgeText: 'text-slate-700',
    borderColor: 'border-slate-200',
  },
  general: {
    label: 'Thông báo chung',
    shortLabel: 'THÔNG BÁO',
    badgeBg: 'bg-[#eef6ff]',
    badgeText: 'text-[#0a5c8a]',
    borderColor: 'border-[#cfe2f3]',
  },
};

export function getProjectEventTemplate(
  project: InvestmentProject,
  eventType: Exclude<ProjectNotificationEventType, 'general'>,
  autoCloseAt?: number | null,
): { title: string; body: string } {
  const closeTimeHint = autoCloseAt ? ` (tự động đóng lúc ${formatScheduleShort(autoCloseAt)})` : '';
  if (eventType === 'project_open') {
    return {
      title: `Mở đầu tư: ${project.name} (${project.profitRate})`,
      body: `Gói dự án ${project.name} (${project.brand} · ${project.location}) đã chính thức MỞ nhận đăng ký với lợi nhuận ${project.profitRate}, kỳ hạn ${project.durationText}, vốn tối thiểu ${project.minInvestmentText}. Phiên mở kéo dài 30 phút${closeTimeHint} — hội viên vui lòng thao tác sớm để đảm bảo suất đầu tư.`,
    };
  }
  if (eventType === 'project_closing_soon') {
    return {
      title: `Sắp đóng sau 30 phút: ${project.name}`,
      body: `Phiên nhận đầu tư gói ${project.name} (${project.brand}) sẽ tự động đóng sau 30 phút kể từ lúc mở${closeTimeHint}. Lợi nhuận dự kiến ${project.profitRate} · Kỳ hạn ${project.durationText}. Các hợp đồng đã ký trước khi đóng vẫn giữ nguyên hiệu lực.`,
    };
  }
  return {
    title: `Đã đóng phiên: ${project.name}`,
    body: `Gói dự án ${project.name} (${project.brand}) đã kết thúc phiên mở 30 phút và tạm đóng nhận đăng ký mới. Toàn bộ hợp đồng đã ký trước thời điểm đóng vẫn được giữ nguyên hiệu lực và đối soát đúng kỳ hạn.`,
  };
}

/** Tạo bản ghi thông báo tự động có ID xác định (idempotent) kèm hình ảnh của gói dự án */
export function buildAutoProjectNotification(params: {
  project: InvestmentProject;
  eventType: 'project_open' | 'project_closed';
  eventEpochMs: number;
  autoCloseAt?: number | null;
}): DirectInboxMessage {
  const { project, eventType, eventEpochMs, autoCloseAt } = params;
  const d = new Date(eventEpochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const template = getProjectEventTemplate(project, eventType, autoCloseAt);
  const image = project.panoramaImage || project.image;

  return {
    id: `dm-auto-${eventType === 'project_open' ? 'open' : 'close'}-${project.id}-${Math.floor(eventEpochMs / 1000)}`.slice(
      0,
      120,
    ),
    kind: 'notification',
    targetUserId: 'all',
    targetUserName: 'Toàn bộ hội viên',
    title: template.title.slice(0, 160),
    body: template.body.slice(0, 2000),
    sender: 'Ban Quản trị Dự án VinClub',
    createdAt: eventEpochMs,
    date: todayIso(),
    time: `${hh}:${mm}`,
    readByUserIds: [],
    image: image && image.length <= 320_000 ? image : undefined,
    eventType,
    projectId: project.id,
    projectName: project.name,
  };
}
