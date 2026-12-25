import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  Clock,
  ImagePlus,
  Loader2,
  Send,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { compressProjectImage } from '../../lib/imageCompress';
import {
  AUTO_CLOSE_DURATION_MS,
  PROJECT_EVENT_META,
  formatCountdownMmSs,
  formatScheduleDateTime,
  getProjectEventTemplate,
} from '../../lib/projectSchedule';
import type {
  InvestmentProject,
  ProjectNotificationEventType,
} from '../../types';

function toLocalDateStr(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalTimeStr(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseLocalDateTime(dateStr: string, timeStr: string): number | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (
    !Number.isFinite(y) ||
    !Number.isFinite(m) ||
    !Number.isFinite(d) ||
    !Number.isFinite(hh) ||
    !Number.isFinite(mm)
  ) {
    return null;
  }
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  const ts = dt.getTime();
  return Number.isFinite(ts) ? ts : null;
}

/* ==================== 1. MODAL HẸN GIỜ MỞ DỰ ÁN ==================== */

interface ProjectScheduleModalProps {
  project: InvestmentProject;
  onClose: () => void;
  onSave: (
    scheduledOpenAt: number,
    autoNotifyOnToggle: boolean,
  ) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

export function ProjectScheduleModal({
  project,
  onClose,
  onSave,
}: ProjectScheduleModalProps) {
  const initialEpoch =
    typeof project.scheduledOpenAt === 'number' && project.scheduledOpenAt > Date.now() + 30_000
      ? project.scheduledOpenAt
      : Date.now() + 15 * 60 * 1000;

  const [dateStr, setDateStr] = useState(() => toLocalDateStr(initialEpoch));
  const [timeStr, setTimeStr] = useState(() => toLocalTimeStr(initialEpoch));
  const [autoNotify, setAutoNotify] = useState(project.autoNotifyOnToggle !== false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedEpoch = useMemo(
    () => parseLocalDateTime(dateStr, timeStr),
    [dateStr, timeStr],
  );
  const estimatedAutoClose = selectedEpoch ? selectedEpoch + AUTO_CLOSE_DURATION_MS : null;
  const deltaMs = selectedEpoch ? selectedEpoch - Date.now() : null;

  const applyQuickOffset = (minutes: number) => {
    const target = Date.now() + minutes * 60 * 1000;
    setDateStr(toLocalDateStr(target));
    setTimeStr(toLocalTimeStr(target));
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const epoch = parseLocalDateTime(dateStr, timeStr);
    if (!epoch) {
      setError('Vui lòng chọn ngày và giờ mở dự án hợp lệ.');
      return;
    }
    if (epoch <= Date.now() + 15_000) {
      setError('Thời điểm hẹn mở phải lớn hơn thời gian hiện tại.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSave(epoch, autoNotify);
      if (!res.ok) {
        setError(res.error || 'Không thể lưu lịch hẹn mở dự án.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Hẹn giờ mở gói ${project.name}`}
      className="fixed inset-0 z-85 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-5"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full animate-rise overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-w-lg"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#d7f3f6] text-[#077d8e]">
              <CalendarClock size={18} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15.5px] font-bold text-slate-900">
                Hẹn giờ mở dự án
              </h2>
              <p className="truncate text-[12px] text-slate-500">
                {project.brand} · {project.name}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </header>

        <div className="space-y-4 p-5">
          {/* Nút chọn nhanh */}
          <div>
            <span className="block text-[12px] font-semibold text-slate-700">
              Chọn nhanh thời điểm mở
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {[
                { label: '+15 phút', minutes: 15 },
                { label: '+30 phút', minutes: 30 },
                { label: '+1 giờ', minutes: 60 },
              ].map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => applyQuickOffset(preset.minutes)}
                  className="inline-flex h-9.5 items-center justify-center gap-1 rounded-lg border border-[#077d8e]/30 bg-[#d7f3f6]/45 text-[12.5px] font-bold text-[#083a56] transition hover:bg-[#d7f3f6]"
                >
                  <Clock size={13} className="text-[#077d8e]" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Chọn ngày và giờ cụ thể */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sched-date"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Ngày mở
              </label>
              <input
                id="sched-date"
                type="date"
                value={dateStr}
                min={toLocalDateStr(Date.now())}
                onChange={(e) => {
                  setDateStr(e.target.value);
                  setError(null);
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] font-semibold text-slate-900 outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label
                htmlFor="sched-time"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Giờ : Phút
              </label>
              <input
                id="sched-time"
                type="time"
                value={timeStr}
                onChange={(e) => {
                  setTimeStr(e.target.value);
                  setError(null);
                }}
                className="mt-1.5 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] font-semibold text-slate-900 outline-none focus:border-[#077d8e]"
              />
            </div>
          </div>

          {/* Tóm tắt khung giờ tự động mở & tự động đóng sau 30 phút */}
          {selectedEpoch && estimatedAutoClose && (
            <div className="rounded-xl border border-[#077d8e]/25 bg-[#eef9fb] p-3.5 text-[12.5px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">Tự động mở lúc:</span>
                <strong className="text-[#083a56] tabular-nums">
                  {formatScheduleDateTime(selectedEpoch)}
                </strong>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-slate-600">Tự động đóng (+30 phút):</span>
                <strong className="text-[#077d8e] tabular-nums">
                  {formatScheduleDateTime(estimatedAutoClose)}
                </strong>
              </div>
              {deltaMs !== null && deltaMs > 0 && (
                <p className="mt-2 border-t border-[#077d8e]/15 pt-2 text-[11.5px] text-[#083a56]/80 tabular-nums">
                  Còn <strong>{formatCountdownMmSs(deltaMs)}</strong> đến giờ mở · Phiên mở tự
                  động khóa nhận đầu tư mới sau đúng 30 phút (hợp đồng đã ký giữ nguyên).
                </p>
              )}
            </div>
          )}

          {/* Tùy chọn tự động gửi thông báo kèm ảnh */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <input
              type="checkbox"
              checked={autoNotify}
              onChange={(e) => setAutoNotify(e.target.checked)}
              className="mt-0.5 size-4 accent-[#077d8e]"
            />
            <span className="text-[12.5px] leading-snug text-slate-700">
              <strong className="block text-slate-900">
                Tự động gửi thông báo kèm ảnh cho hội viên
              </strong>
              Gửi ngay thông báo kèm ảnh 16:9 của gói khi tới giờ mở và khi gói tự động đóng sau
              30 phút.
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#077d8e] px-4 text-[13px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <CalendarClock size={15} />
            )}
            <span>{submitting ? 'Đang lưu...' : 'Xác nhận hẹn giờ mở'}</span>
          </button>
        </footer>
      </form>
    </div>
  );
}

/* ==================== 2. MODAL GỬI THÔNG BÁO DỰ ÁN KÈM HÌNH ẢNH ==================== */

type ImageSourceMode = 'panorama' | 'card' | 'custom' | 'none';

interface ProjectNotifyModalProps {
  projects: InvestmentProject[];
  initialProject?: InvestmentProject | null;
  initialEventType?: Exclude<ProjectNotificationEventType, 'general'>;
  onClose: () => void;
  onSend: (payload: {
    title: string;
    body: string;
    eventType: Exclude<ProjectNotificationEventType, 'general'>;
    projectId: string;
    projectName: string;
    image?: string;
    sender: string;
  }) => Promise<{ ok: boolean; synced: boolean; error?: string }>;
}

export function ProjectNotifyModal({
  projects,
  initialProject,
  initialEventType = 'project_open',
  onClose,
  onSend,
}: ProjectNotifyModalProps) {
  const defaultProject = initialProject ?? projects[0] ?? null;
  const [selectedProjectId, setSelectedProjectId] = useState(defaultProject?.id ?? '');
  const [eventType, setEventType] =
    useState<Exclude<ProjectNotificationEventType, 'general'>>(initialEventType);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? defaultProject,
    [projects, selectedProjectId, defaultProject],
  );

  const initialTpl = selectedProject
    ? getProjectEventTemplate(selectedProject, initialEventType, selectedProject.autoCloseAt)
    : { title: '', body: '' };

  const [title, setTitle] = useState(initialTpl.title);
  const [body, setBody] = useState(initialTpl.body);
  const [sender, setSender] = useState('Ban Quản trị Dự án VinClub');
  const [imageMode, setImageMode] = useState<ImageSourceMode>(
    defaultProject?.panoramaImage ? 'panorama' : defaultProject?.image ? 'card' : 'none',
  );
  const [customImage, setCustomImage] = useState<string>('');
  const [customMeta, setCustomMeta] = useState<string>('');
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const activeImage = useMemo(() => {
    if (imageMode === 'none') return undefined;
    if (imageMode === 'custom') return customImage || undefined;
    if (imageMode === 'panorama') {
      return selectedProject?.panoramaImage || selectedProject?.image;
    }
    return selectedProject?.image;
  }, [imageMode, customImage, selectedProject]);

  const applyTemplate = (
    proj: InvestmentProject | null,
    nextEvent: Exclude<ProjectNotificationEventType, 'general'>,
  ) => {
    if (!proj) return;
    const tpl = getProjectEventTemplate(proj, nextEvent, proj.autoCloseAt);
    setTitle(tpl.title);
    setBody(tpl.body);
  };

  const handleSelectProject = (nextId: string) => {
    setSelectedProjectId(nextId);
    const proj = projects.find((p) => p.id === nextId) ?? null;
    if (proj) {
      applyTemplate(proj, eventType);
      if (imageMode === 'panorama' && !proj.panoramaImage) {
        setImageMode('card');
      }
    }
  };

  const handleSelectEvent = (nextEvent: Exclude<ProjectNotificationEventType, 'general'>) => {
    setEventType(nextEvent);
    applyTemplate(selectedProject, nextEvent);
  };

  const handleUploadCustomImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setCompressing(true);
    try {
      const res = await compressProjectImage(file, {
        maxWidth: 1280,
        maxHeight: 720,
        maxChars: 240_000,
      });
      setCustomImage(res.dataUrl);
      setCustomMeta(`${res.width}×${res.height} · ${res.compressedSizeKb} KB`);
      setImageMode('custom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể nén tệp ảnh.');
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedProject) {
      setError('Vui lòng chọn gói dự án liên quan.');
      return;
    }
    if (!title.trim() || !body.trim()) {
      setError('Vui lòng nhập đầy đủ tiêu đề và nội dung thông báo.');
      return;
    }
    if (imageMode === 'custom' && !customImage) {
      setError('Vui lòng tải ảnh lên hoặc chọn sử dụng ảnh có sẵn của gói dự án.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await onSend({
        title: title.trim(),
        body: body.trim(),
        eventType,
        projectId: selectedProject.id,
        projectName: selectedProject.name,
        image: activeImage,
        sender: sender.trim() || 'Ban Quản trị Dự án VinClub',
      });
      if (!res.ok) {
        setError(res.error || 'Không thể gửi thông báo.');
        return;
      }
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const eventMeta = PROJECT_EVENT_META[eventType];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gửi thông báo dự án kèm hình ảnh"
      className="fixed inset-0 z-85 flex items-end justify-center bg-black/55 p-2 sm:items-center sm:p-5"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full animate-rise flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-w-3xl"
      >
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#d7f3f6] text-[#077d8e]">
              <Bell size={18} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[15.5px] font-bold text-slate-900">
                Gửi thông báo đóng / mở dự án kèm hình ảnh
              </h2>
              <p className="truncate text-[12px] text-slate-500">
                Hiển thị tức thì trong Trung tâm Thông báo &amp; Popup của App Hội viên
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </header>

        <div className="no-scrollbar grid flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[1.15fr_0.85fr]">
          {/* Cột trái: Form soạn thông báo */}
          <div className="space-y-3.5">
            <div>
              <span className="block text-[12px] font-semibold text-slate-700">
                Loại sự kiện dự án
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'project_open', label: 'Mở dự án' },
                    { id: 'project_closing_soon', label: 'Sắp đóng 30p' },
                    { id: 'project_closed', label: 'Đã đóng dự án' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectEvent(item.id)}
                    className={`h-9 rounded-lg border px-2 text-[12px] font-semibold transition ${
                      eventType === item.id
                        ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="pnotify-project"
                  className="block text-[12px] font-semibold text-slate-700"
                >
                  Gói dự án liên quan
                </label>
                <select
                  id="pnotify-project"
                  value={selectedProject?.id ?? ''}
                  onChange={(e) => handleSelectProject(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-[13px] font-medium text-slate-900 outline-none focus:border-[#077d8e]"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.brand}] {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="pnotify-sender"
                  className="block text-[12px] font-semibold text-slate-700"
                >
                  Đơn vị phát hành
                </label>
                <input
                  id="pnotify-sender"
                  type="text"
                  value={sender}
                  onChange={(e) => setSender(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13px] outline-none focus:border-[#077d8e]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="pnotify-title"
                  className="block text-[12px] font-semibold text-slate-700"
                >
                  Tiêu đề thông báo
                </label>
                <button
                  type="button"
                  onClick={() => applyTemplate(selectedProject, eventType)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#077d8e] hover:underline"
                >
                  <Sparkles size={12} />
                  <span>Gợi ý nội dung</span>
                </button>
              </div>
              <input
                id="pnotify-title"
                type="text"
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Mở đầu tư Vinhomes Global Gate — Phiên 30 phút"
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-[13.5px] outline-none focus:border-[#077d8e]"
              />
            </div>

            <div>
              <label
                htmlFor="pnotify-body"
                className="block text-[12px] font-semibold text-slate-700"
              >
                Nội dung chi tiết
              </label>
              <textarea
                id="pnotify-body"
                rows={4}
                maxLength={2000}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nhập thông tin đóng/mở gói dự án, lãi suất, thời gian tự đóng..."
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-3 text-[13px] outline-none focus:border-[#077d8e]"
              />
            </div>

            {/* Nguồn ảnh đính kèm */}
            <div>
              <span className="block text-[12px] font-semibold text-slate-700">
                Hình ảnh đính kèm (tỷ lệ 16:9)
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {selectedProject?.panoramaImage && (
                  <button
                    type="button"
                    onClick={() => setImageMode('panorama')}
                    className={`h-8.5 rounded-lg border px-2.5 text-[12px] font-semibold transition ${
                      imageMode === 'panorama'
                        ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Ảnh 360° (16:9) của gói
                  </button>
                )}
                {selectedProject?.image && (
                  <button
                    type="button"
                    onClick={() => setImageMode('card')}
                    className={`h-8.5 rounded-lg border px-2.5 text-[12px] font-semibold transition ${
                      imageMode === 'card'
                        ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Ảnh đại diện gói
                  </button>
                )}
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileRef.current?.click()}
                  className={`inline-flex h-8.5 items-center gap-1 rounded-lg border px-2.5 text-[12px] font-semibold transition ${
                    imageMode === 'custom'
                      ? 'border-[#077d8e] bg-[#d7f3f6] text-[#083a56]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {compressing ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Upload size={13} />
                  )}
                  <span>{compressing ? 'Đang nén...' : 'Tải ảnh từ máy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageMode('none')}
                  className={`h-8.5 rounded-lg border px-2.5 text-[12px] font-semibold transition ${
                    imageMode === 'none'
                      ? 'border-slate-700 bg-slate-800 text-white'
                      : 'border-slate-200 bg-white text-slate-500'
                  }`}
                >
                  Không kèm ảnh
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadCustomImage(e)}
                  className="hidden"
                />
              </div>
              {imageMode === 'custom' && customMeta && (
                <p className="mt-1 text-[11px] font-medium text-emerald-700">
                  Đã tự động nén ảnh tải lên ({customMeta}) để đồng bộ Firestore tức thì.
                </p>
              )}
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12.5px] text-red-700">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Cột phải: Xem trước thẻ thông báo trên App Hội viên */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <span className="text-[12px] font-bold text-slate-600">
              Xem trước trên App Hội viên
            </span>
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              {activeImage ? (
                <div className="relative aspect-video w-full overflow-hidden bg-[#083a56]">
                  <img
                    src={activeImage}
                    alt="Xem trước ảnh thông báo"
                    className="h-full w-full object-cover"
                  />
                  <span
                    className={`absolute top-2.5 left-2.5 rounded-md border px-2 py-0.5 text-[10.5px] font-bold shadow-xs ${eventMeta.badgeBg} ${eventMeta.badgeText} ${eventMeta.borderColor}`}
                  >
                    {eventMeta.shortLabel}
                  </span>
                </div>
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 bg-slate-100 text-slate-400">
                  <ImagePlus size={22} />
                  <span className="text-[11.5px]">Không đính kèm hình ảnh</span>
                </div>
              )}

              <div className="space-y-1.5 p-3.5">
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className="font-bold text-[#077d8e]">
                    {selectedProject?.brand ?? 'VinClub'}
                  </span>
                  <span className="text-slate-400">Vừa xong</span>
                </div>
                <p className="text-[13.5px] leading-snug font-bold text-slate-900">
                  {title.trim() || 'Tiêu đề thông báo dự án...'}
                </p>
                <p className="line-clamp-4 text-[12px] leading-relaxed text-slate-600">
                  {body.trim() || 'Nội dung thông báo đóng/mở dự án sẽ hiển thị tại đây...'}
                </p>
                <p className="pt-1 text-[11px] font-medium text-slate-400">
                  {sender.trim() || 'Ban Quản trị Dự án VinClub'}
                </p>
              </div>
            </div>
            <p className="text-[11.5px] leading-relaxed text-slate-500">
              Khi bấm gửi, thông báo sẽ được lưu lên Firestore và hiển thị ngay ở chuông thông báo
              lẫn popup trên màn hình ứng dụng hội viên.
            </p>
          </div>
        </div>

        <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 rounded-lg border border-slate-200 bg-white px-4 text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
          >
            Đóng
          </button>
          <button
            type="submit"
            disabled={submitting || compressing || !selectedProject}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#077d8e] px-5 text-[13px] font-semibold text-white transition hover:bg-[#083a56] disabled:opacity-50"
          >
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            <span>{submitting ? 'Đang gửi...' : 'Gửi thông báo kèm ảnh'}</span>
          </button>
        </footer>
      </form>
    </div>
  );
}
