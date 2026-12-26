import { useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Eye,
  FileCheck,
  FileSignature,
  FileText,
  Image as ImageIcon,
  PenLine,
  Printer,
  RotateCcw,
  Send,
  Stamp,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { compressProjectImage } from '../../lib/imageCompress';
import type {
  AppLanguage,
  ChatConversation,
  PdfLetterTemplate,
  UserMailItem,
} from './types';
import { downloadPdfFile, generateValidPdfBlob } from './pdfGenerator';
import { OfficialLetterSheet, STANDARD_LETTER_BG_URL } from './OfficialLetterSheet';

interface LetterComposerPageProps {
  conversation: ChatConversation;
  onBack: () => void;
  onSendMail: (
    mailItem: UserMailItem,
    options: { syncToChat: boolean; requiresSignature: boolean },
  ) => Promise<void> | void;
  pdfTemplates: PdfLetterTemplate[];
  onSavePdfTemplate?: (tpl: PdfLetterTemplate) => void;
  onDeletePdfTemplate?: (templateId: string) => void;
  adminLogo?: string | null;
  onUpdateAdminLogo?: (logo: string | null) => void;
  adminLogoScale?: number;
  onUpdateAdminLogoScale?: (scale: number) => void;
  adminSeal?: string | null;
  onUpdateAdminSeal?: (seal: string | null) => void;
  adminSealScale?: number;
  onUpdateAdminSealScale?: (scale: number) => void;
  language: AppLanguage;
}

export function LetterComposerPage({
  conversation,
  onBack,
  onSendMail,
  pdfTemplates,
  onSavePdfTemplate,
  onDeletePdfTemplate,
  adminLogo,
  onUpdateAdminLogo,
  adminLogoScale = 100,
  onUpdateAdminLogoScale,
  adminSeal,
  onUpdateAdminSeal,
  adminSealScale = 100,
  onUpdateAdminSealScale,
  language,
}: LetterComposerPageProps) {
  const isVi = language === 'vi';
  const { profile } = conversation;
  const bankName = profile.bankName || (isVi ? 'Chưa liên kết ngân hàng' : 'No linked bank');

  const [viewMode, setViewMode] = useState<'compose' | 'preview'>('compose');
  const [selectedTemplate, setSelectedTemplate] = useState<PdfLetterTemplate>(
    pdfTemplates[0],
  );
  const [subject, setSubject] = useState(pdfTemplates[0]?.title || '');
  const [content, setContent] = useState(pdfTemplates[0]?.defaultMessage || '');
  const [pdfFileName, setPdfFileName] = useState(
    pdfTemplates[0]?.pdfFileName || 'Thong-Bao-VinClub.pdf',
  );
  const [syncToChat, setSyncToChat] = useState(true);
  const [requiresSignature, setRequiresSignature] = useState(
    Boolean(pdfTemplates[0]?.requiresSignature),
  );

  const [saveTemplateToast, setSaveTemplateToast] = useState(false);
  const [inlineNotice, setInlineNotice] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const [localLogoScale, setLocalLogoScale] = useState(adminLogoScale);
  const [localSealScale, setLocalSealScale] = useState(adminSealScale);
  const logoScale = onUpdateAdminLogoScale ? adminLogoScale : localLogoScale;
  const sealScale = onUpdateAdminSealScale ? adminSealScale : localSealScale;

  const setLogoScale = (val: number) => {
    const clamped = Math.min(220, Math.max(40, Math.round(val)));
    setLocalLogoScale(clamped);
    onUpdateAdminLogoScale?.(clamped);
  };

  const setSealScale = (val: number) => {
    const clamped = Math.min(220, Math.max(40, Math.round(val)));
    setLocalSealScale(clamped);
    onUpdateAdminSealScale?.(clamped);
  };

  const logoInputRef = useRef<HTMLInputElement>(null);
  const sealInputRef = useRef<HTMLInputElement>(null);

  const showNotice = (msg: string) => {
    setInlineNotice(msg);
    window.setTimeout(() => setInlineNotice(null), 2800);
  };

  const handleSelectTemplate = (tpl: PdfLetterTemplate) => {
    setSelectedTemplate(tpl);
    setSubject(tpl.title);
    setContent(tpl.defaultMessage);
    setPdfFileName(tpl.pdfFileName);
    setRequiresSignature(Boolean(tpl.requiresSignature));
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    onUpdate?: (base64: string | null) => void,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showNotice(
        isVi
          ? 'Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WebP)'
          : 'Please select a valid image file',
      );
      return;
    }
    try {
      // PNG trong suốt nhỏ hơn 250KB giữ nguyên để giữ nền trong suốt (Logo/Con dấu), ảnh lớn hơn tự nén
      if (file.type === 'image/png' && file.size <= 250_000) {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string' && onUpdate) {
            onUpdate(reader.result);
          }
        };
        reader.readAsDataURL(file);
        return;
      }
      const compressed = await compressProjectImage(file, {
        maxWidth: 640,
        maxHeight: 640,
        maxChars: 140_000,
      });
      onUpdate?.(compressed.dataUrl);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Không thể đọc tệp ảnh.');
    }
  };

  const handleSaveAsTemplate = () => {
    if (!subject.trim()) {
      showNotice(
        isVi
          ? 'Vui lòng nhập tiêu đề thư trước khi lưu mẫu'
          : 'Please enter a subject before saving',
      );
      return;
    }
    const cleanPdfName = pdfFileName.trim()
      ? pdfFileName.toLowerCase().endsWith('.pdf')
        ? pdfFileName
        : `${pdfFileName}.pdf`
      : 'Mau-Van-Ban-VinClub.pdf';

    const newTemplate: PdfLetterTemplate = {
      id: `tpl-${Date.now()}`,
      title: subject.trim(),
      pdfFileName: cleanPdfName,
      fileSize: '360 KB',
      description:
        content.trim().slice(0, 90) + (content.trim().length > 90 ? '...' : ''),
      defaultMessage: content.trim() || subject.trim(),
      requiresSignature,
      isCustom: true,
    };

    onSavePdfTemplate?.(newTemplate);
    setSelectedTemplate(newTemplate);
    setSaveTemplateToast(true);
    window.setTimeout(() => setSaveTemplateToast(false), 2400);
  };

  const handleSend = async () => {
    if (!subject.trim()) {
      showNotice(isVi ? 'Vui lòng nhập tiêu đề thư' : 'Please enter letter subject');
      return;
    }

    const cleanPdfName = pdfFileName.trim()
      ? pdfFileName.toLowerCase().endsWith('.pdf')
        ? pdfFileName
        : `${pdfFileName}.pdf`
      : 'Thong-Bao-VinClub.pdf';

    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    const dateFormatted = `${dd}/${mm}/${yyyy}, ${hh}:${min}`;

    const newMailItem: UserMailItem = {
      id: `mail-${Date.now()}`,
      templateId: selectedTemplate?.id,
      title: subject.trim(),
      pdfFileName: cleanPdfName,
      fileSize: selectedTemplate?.fileSize || '380 KB',
      sentAt: dateFormatted,
      senderName: 'Ban Quản trị VinClub · Anh Leo',
      content: content.trim() || selectedTemplate?.defaultMessage || subject.trim(),
      logoUrl: adminLogo || undefined,
      logoScale,
      sealUrl: adminSeal || undefined,
      sealScale,
      bgImageUrl: STANDARD_LETTER_BG_URL,
      status: 'delivered',
      requiresSignature,
      contractStatus: requiresSignature ? 'pending_signature' : undefined,
    };

    setIsSending(true);
    try {
      await onSendMail(newMailItem, { syncToChat, requiresSignature });
      onBack();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Không thể gửi thư.');
    } finally {
      setIsSending(false);
    }
  };

  const handleDownloadTestPdf = () => {
    const blob = generateValidPdfBlob({
      title: subject || 'Thong bao VinClub',
      recipientName: conversation.userName,
      userPhone: conversation.userPhone,
      content: content || 'Thong bao tu Ban Quan Tri VinClub',
      propertyTitle: conversation.propertyTitle,
      dateStr: new Date().toLocaleDateString('vi-VN'),
      senderName: 'Ban Quan Tri VinClub - Anh Leo',
    });
    downloadPdfFile(blob, pdfFileName || 'Thong-Bao-VinClub.pdf');
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex flex-col bg-[#141526] text-white animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'Soạn thư mới' : 'Compose New Letter'}
    >
      <input
        ref={logoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileUpload(e, onUpdateAdminLogo)}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={sealInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleFileUpload(e, onUpdateAdminSeal)}
        className="hidden"
        aria-hidden="true"
      />

      {/* TOP BAR */}
      <header className="px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 bg-[#1D1E36] border-b border-white/8 flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (viewMode === 'preview') {
                setViewMode('compose');
              } else {
                onBack();
              }
            }}
            className="w-10 h-10 rounded-2xl bg-[#28294A] hover:bg-[#34365E] active:scale-95 text-white flex items-center justify-center cursor-pointer shrink-0 transition-all touch-manipulation"
            aria-label={
              viewMode === 'preview'
                ? isVi
                  ? 'Quay lại soạn thư'
                  : 'Back to editor'
                : isVi
                  ? 'Quay lại hồ sơ'
                  : 'Back to profile'
            }
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {viewMode === 'preview'
                ? isVi
                  ? 'Xem trước thư gửi'
                  : 'Letter Preview'
                : isVi
                  ? 'Soạn thư / Hợp đồng điện tử'
                  : 'Compose Letter / Contract'}
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              {isVi ? 'Gửi đến: ' : 'To: '}
              <strong className="text-[#38BDF8] font-semibold">
                {conversation.userName}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setViewMode((prev) => (prev === 'compose' ? 'preview' : 'compose'))
            }
            className={`h-9 px-3 sm:px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer touch-manipulation transition-all border ${
              viewMode === 'preview'
                ? 'bg-[#28294A] hover:bg-[#34365E] text-white border-white/15'
                : 'bg-[#25284A] hover:bg-[#313562] text-[#38BDF8] border-[#38BDF8]/35'
            }`}
          >
            {viewMode === 'preview' ? (
              <>
                <PenLine className="w-3.5 h-3.5" />
                <span>{isVi ? 'Soạn tiếp' : 'Edit'}</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>{isVi ? 'Xem trước' : 'Preview'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!subject.trim() || isSending}
            className="h-9 px-3.5 sm:px-5 rounded-xl bg-[#584CF4] hover:bg-[#685CFF] active:scale-95 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer touch-manipulation shadow-lg shadow-[#584CF4]/35 transition-all"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              {isSending
                ? isVi
                  ? 'Đang gửi...'
                  : 'Sending...'
                : isVi
                  ? 'Gửi thư'
                  : 'Send'}
            </span>
          </button>
        </div>
      </header>

      {inlineNotice && (
        <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs text-center font-medium shrink-0">
          {inlineNotice}
        </div>
      )}

      {viewMode === 'compose' ? (
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 pb-[max(1.75rem,env(safe-area-inset-bottom))] overscroll-contain">
          <div className="max-w-4xl mx-auto space-y-4">
            {/* Logo & Seal Upload + Scale */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="relative rounded-2xl bg-[#1D1E36] border border-white/10 p-3 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="w-full flex items-center gap-3 text-left cursor-pointer group pr-7"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/30 flex items-center justify-center overflow-hidden shrink-0">
                    {adminLogo ? (
                      <img
                        src={adminLogo}
                        alt="Logo"
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-[#38BDF8]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white group-hover:text-[#38BDF8] transition-colors truncate">
                      {isVi ? 'Tải ảnh Logo' : 'Upload Logo'}
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                      <Upload className="w-3 h-3 shrink-0" />
                      <span>
                        {adminLogo
                          ? isVi
                            ? 'Đã tải lên · Bấm để đổi'
                            : 'Uploaded · Tap to change'
                          : isVi
                            ? 'Chọn ảnh logo'
                            : 'Choose file'}
                      </span>
                    </p>
                  </div>
                </button>
                {adminLogo && onUpdateAdminLogo && (
                  <button
                    type="button"
                    onClick={() => onUpdateAdminLogo(null)}
                    aria-label={isVi ? 'Xóa ảnh logo' : 'Remove logo'}
                    className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                <div className="pt-2 border-t border-white/8 flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {isVi ? 'Cỡ ảnh' : 'Size'}
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={220}
                    step={5}
                    value={logoScale}
                    onChange={(e) => setLogoScale(Number(e.target.value))}
                    aria-label={isVi ? 'Kích thước ảnh logo' : 'Logo image size'}
                    className="flex-1 h-1.5 accent-[#38BDF8] cursor-pointer"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-[#38BDF8] w-10 text-right shrink-0">
                    {logoScale}%
                  </span>
                  {logoScale !== 100 && (
                    <button
                      type="button"
                      onClick={() => setLogoScale(100)}
                      aria-label={isVi ? 'Đặt lại cỡ logo' : 'Reset logo size'}
                      className="w-6 h-6 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="relative rounded-2xl bg-[#1D1E36] border border-white/10 p-3 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => sealInputRef.current?.click()}
                  className="w-full flex items-center gap-3 text-left cursor-pointer group pr-7"
                >
                  <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center overflow-hidden shrink-0">
                    {adminSeal ? (
                      <img
                        src={adminSeal}
                        alt="Con dấu kèm chữ ký"
                        className="w-full h-full object-contain p-0.5"
                      />
                    ) : (
                      <Stamp className="w-4 h-4 text-red-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white group-hover:text-red-400 transition-colors truncate">
                      {isVi ? 'Tải con dấu (kèm chữ ký)' : 'Upload Seal & Sign'}
                    </p>
                    <p className="text-[11px] text-slate-400 flex items-center gap-1 truncate mt-0.5">
                      <Upload className="w-3 h-3 shrink-0" />
                      <span>
                        {adminSeal
                          ? isVi
                            ? 'Đã tải lên · Bấm để đổi'
                            : 'Uploaded · Tap to change'
                          : isVi
                            ? 'Chọn ảnh con dấu'
                            : 'Choose file'}
                      </span>
                    </p>
                  </div>
                </button>
                {adminSeal && onUpdateAdminSeal && (
                  <button
                    type="button"
                    onClick={() => onUpdateAdminSeal(null)}
                    aria-label={isVi ? 'Xóa con dấu' : 'Remove seal'}
                    className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-red-500/80 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                <div className="pt-2 border-t border-white/8 flex items-center gap-2">
                  <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                    {isVi ? 'Cỡ ảnh' : 'Size'}
                  </span>
                  <input
                    type="range"
                    min={40}
                    max={220}
                    step={5}
                    value={sealScale}
                    onChange={(e) => setSealScale(Number(e.target.value))}
                    aria-label={isVi ? 'Kích thước ảnh con dấu' : 'Seal image size'}
                    className="flex-1 h-1.5 accent-[#F46B5B] cursor-pointer"
                  />
                  <span className="text-[11px] font-mono tabular-nums text-[#F46B5B] w-10 text-right shrink-0">
                    {sealScale}%
                  </span>
                  {sealScale !== 100 && (
                    <button
                      type="button"
                      onClick={() => setSealScale(100)}
                      aria-label={isVi ? 'Đặt lại cỡ con dấu' : 'Reset seal size'}
                      className="w-6 h-6 rounded-lg bg-white/8 hover:bg-white/15 text-slate-300 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Templates */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#584CF4]" />
                  <span>{isVi ? 'Mẫu thư / hợp đồng nhanh' : 'Quick Templates'}</span>
                </span>
                <span className="text-[10px] text-slate-400">
                  {pdfTemplates.length} {isVi ? 'mẫu' : 'templates'}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {pdfTemplates.map((tpl) => {
                  const isSelected = selectedTemplate?.id === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => handleSelectTemplate(tpl)}
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-[#584CF4]/20 border-[#584CF4] text-white'
                          : 'bg-[#1D1E36] border-white/8 text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <span className="max-w-[200px] truncate">{tpl.title}</span>
                      {tpl.requiresSignature && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#1BB97D]/20 text-[#1BB97D] font-bold">
                          {isVi ? 'Ký HĐ' : 'Sign'}
                        </span>
                      )}
                      {tpl.isCustom && onDeletePdfTemplate && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeletePdfTemplate(tpl.id);
                          }}
                          aria-label={isVi ? 'Xóa mẫu' : 'Delete template'}
                          className="text-slate-400 hover:text-red-400 transition-colors"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Wide Writing Frame */}
            <div className="rounded-[24px] bg-[#1D1E36] border border-white/10 p-4 sm:p-6 space-y-4 shadow-xl">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-8 space-y-1.5">
                  <label className="text-xs font-bold text-slate-300">
                    {isVi ? 'Tiêu đề thư / hợp đồng' : 'Letter Subject'}
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      isVi ? 'Nhập tiêu đề thư gửi hội viên...' : 'Enter letter subject...'
                    }
                    className="w-full h-11 px-4 rounded-xl bg-[#141526] text-sm font-medium text-white border border-white/10 focus:border-[#584CF4] focus:outline-none placeholder:text-slate-500"
                  />
                </div>

                <div className="md:col-span-4 space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-red-400" />
                    <span>{isVi ? 'Tên tệp .pdf' : 'PDF Filename'}</span>
                  </label>
                  <input
                    type="text"
                    value={pdfFileName}
                    onChange={(e) => setPdfFileName(e.target.value)}
                    placeholder="Thong-Bao-VinClub.pdf"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#141526] text-xs font-mono text-white border border-white/10 focus:border-[#584CF4] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-300">
                    {isVi ? 'Nội dung văn bản' : 'Letter Content'}
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {isVi
                      ? 'Nền Quốc huy & Trống đồng Đông Sơn'
                      : 'Dong Son Bronze Drum official paper'}
                  </span>
                </div>
                <textarea
                  rows={12}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder={
                    isVi
                      ? 'Soạn nội dung thư hoặc bản hợp đồng chi tiết tại đây...'
                      : 'Write your detailed letter here...'
                  }
                  className="w-full min-h-[280px] sm:min-h-[340px] p-4 sm:p-5 rounded-2xl bg-[#141526] text-sm sm:text-[15px] text-white border border-white/10 focus:border-[#584CF4] focus:outline-none leading-relaxed placeholder:text-slate-500 resize-y"
                />
              </div>

              {/* Options & Actions */}
              <div className="pt-2 border-t border-white/8 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-200 px-3 py-2 rounded-xl bg-[#141526] border border-white/10">
                    <input
                      type="checkbox"
                      checked={requiresSignature}
                      onChange={(e) => setRequiresSignature(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#1BB97D] cursor-pointer"
                    />
                    <FileSignature className="w-4 h-4 text-[#1BB97D] shrink-0" />
                    <span>
                      {isVi
                        ? 'Yêu cầu hội viên ký điện tử trực tiếp trong Hòm thư'
                        : 'Require member e-signature in Inbox'}
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={syncToChat}
                      onChange={(e) => setSyncToChat(e.target.checked)}
                      className="w-4 h-4 rounded text-[#584CF4] accent-[#584CF4] cursor-pointer"
                    />
                    <span>
                      {isVi
                        ? 'Đồng bộ thông báo gửi thư vào khung chat'
                        : 'Sync sent letter notice to chat'}
                    </span>
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleSaveAsTemplate}
                    className="h-10 px-3.5 rounded-xl bg-[#28294A] hover:bg-[#353762] text-[#FFA56B] text-xs font-bold flex items-center gap-1.5 cursor-pointer touch-manipulation transition-all border border-[#FFA56B]/20"
                  >
                    {saveTemplateToast ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#1BB97D]" />
                        <span>{isVi ? 'Đã lưu mẫu!' : 'Saved!'}</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Lưu làm mẫu lần sau' : 'Save template'}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadTestPdf}
                    className="h-10 px-3.5 rounded-xl bg-[#28294A] hover:bg-[#353762] text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#1BB97D]" />
                    <span>{isVi ? 'Tải .pdf' : 'Download PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!subject.trim() || isSending}
                    className="h-10 px-5 rounded-xl bg-[#584CF4] hover:bg-[#685CFF] active:scale-95 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer touch-manipulation shadow-lg shadow-[#584CF4]/30 transition-all"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>
                      {isSending
                        ? isVi
                          ? 'Đang gửi...'
                          : 'Sending...'
                        : requiresSignature
                          ? isVi
                            ? 'Gửi hợp đồng cần ký'
                            : 'Send Contract'
                          : isVi
                            ? 'Gửi thư đến Hòm thư'
                            : 'Send to Mailbox'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* PREVIEW MODE */
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6 pb-[max(2rem,env(safe-area-inset-bottom))] overscroll-contain bg-[#0E0F1D]">
          <div className="max-w-[760px] mx-auto space-y-3">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-[#1D1E36] border border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[#38BDF8] shrink-0" />
                <span className="text-xs font-semibold text-slate-200 truncate">
                  {pdfFileName || 'Thong-Bao-VinClub.pdf'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isVi ? 'In' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTestPdf}
                  className="h-8 px-3 rounded-lg bg-[#28294A] hover:bg-[#353762] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#1BB97D]" />
                  <span>{isVi ? 'Tải .pdf' : 'Download'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-4 py-3 rounded-2xl bg-[#1D1E36] border border-white/10">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="h-7 px-2 rounded-lg bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 text-[#38BDF8] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Logo</span>
                </button>
                <input
                  type="range"
                  min={40}
                  max={220}
                  step={5}
                  value={logoScale}
                  onChange={(e) => setLogoScale(Number(e.target.value))}
                  className="flex-1 h-1.5 accent-[#38BDF8] cursor-pointer"
                />
                <span className="text-xs font-mono tabular-nums text-[#38BDF8] w-10 text-right shrink-0">
                  {logoScale}%
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => sealInputRef.current?.click()}
                  className="h-7 px-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-[#F46B5B] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <Stamp className="w-3.5 h-3.5 shrink-0" />
                  <span>{isVi ? 'Con dấu' : 'Seal'}</span>
                </button>
                <input
                  type="range"
                  min={40}
                  max={220}
                  step={5}
                  value={sealScale}
                  onChange={(e) => setSealScale(Number(e.target.value))}
                  className="flex-1 h-1.5 accent-[#F46B5B] cursor-pointer"
                />
                <span className="text-xs font-mono tabular-nums text-[#F46B5B] w-10 text-right shrink-0">
                  {sealScale}%
                </span>
              </div>
            </div>

            <OfficialLetterSheet
              title={subject}
              content={content}
              recipientName={conversation.userName}
              userPhone={conversation.userPhone}
              propertyTitle={conversation.propertyTitle}
              bankName={bankName}
              userCode={profile.userCode}
              liveClock
              logoUrl={adminLogo}
              logoScale={logoScale}
              sealUrl={adminSeal}
              sealScale={sealScale}
              language={language}
            />
          </div>
        </div>
      )}
    </div>
  );
}
