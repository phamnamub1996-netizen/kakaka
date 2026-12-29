import type { CskhChatMessage } from '../types';

/**
 * Trạng thái gửi tin CSKH chỉ tồn tại phía máy người gửi (không ghi lên Firestore):
 * - 'sending': đang chờ máy chủ xác nhận
 * - 'failed': máy chủ từ chối / chưa gửi được, có thể gửi lại
 * - undefined: máy chủ đã xác nhận
 */
export function markCskhDelivery(
  all: CskhChatMessage[],
  messageId: string,
  delivery: CskhChatMessage['delivery'],
): CskhChatMessage[] {
  return all.map((m) => (m.id === messageId ? { ...m, delivery } : m));
}

/**
 * Thay nội dung một phòng bằng snapshot máy chủ nhưng giữ lại tin chưa gửi được.
 * `removedIds`: các tin vừa biến mất khỏi snapshot — nếu còn đang gửi nghĩa là máy chủ đã từ chối.
 */
export function mergeRemoteCskhThread(
  all: CskhChatMessage[],
  uid: string,
  remote: CskhChatMessage[],
  removedIds: ReadonlySet<string> = new Set(),
): CskhChatMessage[] {
  const localById = new Map(all.filter((m) => m.userId === uid).map((m) => [m.id, m]));
  const remoteIds = new Set(remote.map((m) => m.id));
  const merged = remote.map((m) => ({
    ...m,
    images: m.images && m.images.length > 0 ? m.images : localById.get(m.id)?.images,
  }));
  const unsent = [...localById.values()]
    .filter((m) => m.delivery && !remoteIds.has(m.id))
    .map((m) => (removedIds.has(m.id) ? { ...m, delivery: 'failed' as const } : m));
  const others = all.filter((m) => m.userId !== uid);
  return [...others, ...merged, ...unsent].sort((a, b) => a.timestamp - b.timestamp);
}

/** Sau khi tải lại trang không còn ai chờ kết quả gửi; nếu tin vẫn nằm trong hàng đợi, snapshot sẽ khôi phục 'sending'. */
export function recoverInterruptedCskh(all: CskhChatMessage[]): CskhChatMessage[] {
  return all.map((m) => (m.delivery === 'sending' ? { ...m, delivery: 'failed' as const } : m));
}
