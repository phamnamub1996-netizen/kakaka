import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bookmark,
  BookmarkPlus,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  MessageCircle,
  Move,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Sliders,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { compressCanvasImage } from '../../lib/imageCompress';
import {
  autoLayoutFromBackground,
  buildCleanBaseCanvas,
  createDefaultBackground,
  createInitialStudioState,
  cropLogoFileToDataUrl,
  drawBankBadge,
  ensureExtraLines,
  findBankBinByName,
  getActivePayload,
  getBadgeWidth,
  getBankName,
  getLineDisplayText,
  loadImageToCanvas,
  makeCanvas,
  parseTlv,
  parseVietQrPayload,
  preloadCanvasFont,
  QR_FONTS,
  QR_LINE_DEFS,
  qrStorage,
  renderQrCardCanvas,
  scanQrFromSource,
  toAscii,
  VIETQR_BANKS,
  type DetectedQr,
  type InteractiveOverlayBox,
  type QrLineKey,
  type QrStudioState,
  type SavedQrRecord,
} from './qrEngine';
import type { AppLanguage, ChatConversation } from './types';

export type QrStudioInitialIntent = 'camera' | 'upload' | 'background' | 'saved';

export interface QrStudioActionRequest {
  intent: QrStudioInitialIntent;
  nonce: number;
}

interface QrStudioViewProps {
  language: AppLanguage;
  conversations: ChatConversation[];
  onBack?: () => void;
  onOpenChat?: (conversationId: string) => void;
  onSendMessage?: (
    conversationId: string,
    payload: { text?: string; imageUrl?: string },
  ) => void;
  onNotify?: (text: string) => void;
  actionRequest?: QrStudioActionRequest | null;
  onConsumeActionRequest?: () => void;
}

interface DragState {
  key: 'er' | 'qr' | QrLineKey;
  resizing: boolean;
  startX: number;
  startY: number;
  factor: number;
  orig: Record<string, number>;
}

export function QrStudioView({
  language,
  conversations,
  onBack,
  onOpenChat,
  onSendMessage,
  onNotify,
  actionRequest,
  onConsumeActionRequest,
}: QrStudioViewProps) {
  const isVi = language === 'vi';

  const [state, setState] = useState<QrStudioState>(() => createInitialStudioState());
  const stateRef = useRef<QrStudioState>(state);
  stateRef.current = state;

  const [rawScanned, setRawScanned] = useState<string>('');
  const rawScannedRef = useRef<string>('');
  rawScannedRef.current = rawScanned;

  const [isSample, setIsSample] = useState<boolean>(true);
  const [hasOwnBg, setHasOwnBg] = useState<boolean>(false);

  const [statusMsg, setStatusMsg] = useState<string>(
    isVi ? 'Đang mở ảnh mẫu' : 'Loading sample template',
  );
  const [statusError, setStatusError] = useState<boolean>(false);

  const [editMode, setEditMode] = useState<boolean>(false);
  const [selectedBoxKey, setSelectedBoxKey] = useState<'er' | 'qr' | QrLineKey>('qr');
  const [overlayBoxes, setOverlayBoxes] = useState<InteractiveOverlayBox[]>([]);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number }>({ w: 977, h: 1569 });

  const [askNameOpen, setAskNameOpen] = useState<boolean>(false);
  const [nameHint, setNameHint] = useState<string>('');
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(false);
  const [savedOpen, setSavedOpen] = useState<boolean>(false);

  const [savedRecords, setSavedRecords] = useState<SavedQrRecord[]>(
    () => qrStorage.getJson<SavedQrRecord[]>('qr-recs') ?? [],
  );
  const [logosMap, setLogosMap] = useState<Record<string, string>>(
    () => qrStorage.getJson<Record<string, string>>('qr-logos') ?? {},
  );
  const [wipeArmed, setWipeArmed] = useState<boolean>(false);

  // Camera modal state
  const [cameraOpen, setCameraOpen] = useState<boolean>(false);
  const [cameraLiveAvailable, setCameraLiveAvailable] = useState<boolean>(true);
  const [cameraStatus, setCameraStatus] = useState<string>(
    isVi ? 'Đang mở camera' : 'Opening camera',
  );

  // Send to chat modal & recipient list state
  const [sendModalOpen, setSendModalOpen] = useState<boolean>(false);
  const [exportDataUrl, setExportDataUrl] = useState<string>('');
  const [selectedRecipientIds, setSelectedRecipientIds] = useState<string[]>([]);
  const [recipientSearch, setRecipientSearch] = useState<string>('');
  const [sendCaption, setSendCaption] = useState<string>('');
  const [lastSentRecipientId, setLastSentRecipientId] = useState<string | null>(null);
  const [selectedMemberFillId, setSelectedMemberFillId] = useState<string>('');

  // DOM & Engine Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoPreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayLayerRef = useRef<HTMLDivElement | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const askNameInputRef = useRef<HTMLInputElement | null>(null);
  const savedSectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const oldQrRef = useRef<DetectedQr | null>(null);
  const logoImgsRef = useRef<Record<string, HTMLImageElement>>({});
  const verifyTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraRunIdRef = useRef<number>(0);

  const membersWithBank = useMemo(
    () =>
      conversations.filter(
        (c) => Boolean(c.profile.bankAccountNumber?.trim() || c.profile.bankName?.trim()),
      ),
    [conversations],
  );

  const filteredRecipients = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const hay = `${c.userName} ${c.userPhone} ${c.profile.userCode} ${c.profile.bankAccountNumber ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [conversations, recipientSearch]);

  const toggleRecipient = useCallback((id: string) => {
    setSelectedRecipientIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const getKnownName = useCallback((bank: string, acct: string): string => {
    const map = qrStorage.getJson<Record<string, string>>('qr-names') ?? {};
    return map[`${bank}:${acct}`] ?? '';
  }, []);

  const rememberName = useCallback(
    (bank: string, acct: string, name: string, sampleFlag: boolean) => {
      if (!acct || !name.trim() || sampleFlag) return;
      const map = qrStorage.getJson<Record<string, string>>('qr-names') ?? {};
      map[`${bank}:${acct}`] = name.trim();
      qrStorage.setJson('qr-names', map);
    },
    [],
  );

  const getLoadedBankLogo = useCallback(
    (bankBin: string, onLoaded?: () => void): HTMLImageElement | null => {
      const dataUrl = logosMap[bankBin];
      if (!dataUrl) return null;
      const cached = logoImgsRef.current[bankBin];
      if (cached && cached.src === dataUrl) {
        return cached.complete && cached.naturalWidth ? cached : null;
      }
      const img = new Image();
      img.onload = () => {
        onLoaded?.();
      };
      img.src = dataUrl;
      logoImgsRef.current[bankBin] = img;
      return img.complete && img.naturalWidth ? img : null;
    },
    [logosMap],
  );

  const schedulePersistDraft = useCallback(
    (nextState: QrStudioState, nextRaw: string, _nextSample: boolean, nextOwnBg: boolean) => {
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
      persistTimerRef.current = window.setTimeout(() => {
        qrStorage.setJson('qr-draft', {
          S: nextState,
          old: oldQrRef.current,
          raw: nextRaw,
          own: nextOwnBg,
        });
      }, 300);
    },
    [],
  );

  const verifyRenderedCanvas = useCallback(
    (currentState: QrStudioState, currentRaw: string, renderError: string) => {
      const cv = canvasRef.current;
      if (!cv) return;
      const p = getActivePayload(currentState, currentRaw);
      if (renderError) {
        setStatusMsg(renderError);
        setStatusError(true);
        return;
      }
      if (!p) {
        setStatusMsg(
          currentState.mode === 'bank'
            ? isVi
              ? 'Nhập số tài khoản để tạo mã'
              : 'Enter an account number to generate QR'
            : isVi
              ? 'Nhập nội dung để tạo mã'
              : 'Enter content to generate QR',
        );
        setStatusError(true);
        return;
      }
      const scanned = scanQrFromSource(cv);
      if (!scanned) {
        setStatusMsg(
          isVi
            ? 'Chưa quét được mã. Hãy phóng to hoặc tăng tương phản.'
            : 'QR not readable yet. Enlarge or increase contrast.',
        );
        setStatusError(true);
        return;
      }
      if (scanned.data !== p) {
        setStatusMsg(
          isVi
            ? 'Ảnh còn mã QR khác, hãy kiểm tra lại'
            : 'Another QR code was detected on the image',
        );
        setStatusError(true);
        return;
      }
      if (currentState.mode === 'bank' && !currentState.name.trim()) {
        setStatusMsg(
          isVi
            ? 'Mã quét được · Hãy nhập tên người nhận'
            : 'QR verified · Enter recipient name',
        );
        setStatusError(false);
        return;
      }
      setStatusMsg(
        currentState.mode === 'bank'
          ? isVi
            ? `Mã quét được: ${getBankName(currentState.bank)} ${currentState.acct}`
            : `Verified: ${getBankName(currentState.bank)} ${currentState.acct}`
          : isVi
            ? 'Mã quét được, đúng nội dung'
            : 'QR verified, content matches',
      );
      setStatusError(false);
    },
    [isVi],
  );

  const drawLogoPreview = useCallback(
    (bankBin: string) => {
      const c = logoPreviewCanvasRef.current;
      if (!c) return;
      const g = c.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, 88, 88);
      const img = getLoadedBankLogo(bankBin, () => drawLogoPreview(bankBin));
      const h = 84;
      const w = Math.min(84, getBadgeWidth(img, h));
      drawBankBadge(g, img, (88 - w) / 2, 2, h, w);
    },
    [getLoadedBankLogo],
  );

  const renderCanvasNow = useCallback(
    (nextState?: QrStudioState, nextRaw?: string) => {
      const cv = canvasRef.current;
      const base = baseCanvasRef.current;
      if (!cv || !base) return;
      const st = nextState ?? stateRef.current;
      const rw = nextRaw ?? rawScannedRef.current;

      const bankImg = getLoadedBankLogo(st.bank, () => {
        renderCanvasNow(stateRef.current, rawScannedRef.current);
      });

      const { error, boxes } = renderQrCardCanvas(cv, base, st, rw, bankImg, isVi);
      setCanvasDims({ w: base.width, h: base.height });
      setOverlayBoxes(boxes);

      if (verifyTimerRef.current) window.clearTimeout(verifyTimerRef.current);
      verifyTimerRef.current = window.setTimeout(() => {
        verifyRenderedCanvas(stateRef.current, rawScannedRef.current, error);
      }, 320);
    },
    [getLoadedBankLogo, isVi, verifyRenderedCanvas],
  );

  const rebuildBaseAndRender = useCallback(
    (nextState?: QrStudioState, nextRaw?: string) => {
      const bg = bgCanvasRef.current;
      if (!bg) return;
      const st = nextState ?? stateRef.current;
      baseCanvasRef.current = buildCleanBaseCanvas(bg, st, oldQrRef.current);
      renderCanvasNow(st, nextRaw);
    },
    [renderCanvasNow],
  );

  // Initialize default or saved draft background on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await preloadCanvasFont('Be Vietnam Pro');
      if (cancelled) return;

      const demo = createDefaultBackground();
      bgCanvasRef.current = demo.bg;
      oldQrRef.current = null;

      let initState: QrStudioState = {
        ...createInitialStudioState(),
        ...demo.patch,
      };
      let initRaw = '';
      let initSample = true;
      let initOwnBg = false;

      const draft = qrStorage.getJson<{
        S?: Partial<QrStudioState>;
        old?: DetectedQr | null;
        raw?: string;
        own?: boolean;
      }>('qr-draft');

      if (draft?.S?.qr) {
        if (draft.own === false) {
          initState = { ...initState, ...draft.S };
          ensureExtraLines(initState);
          oldQrRef.current = draft.old ?? null;
          initRaw = draft.raw ?? '';
          initSample = false;
          initOwnBg = false;
        } else {
          const savedBlob = await qrStorage.bgIdb('get');
          if (savedBlob && !cancelled) {
            try {
              const loadedBg = await loadImageToCanvas(savedBlob);
              bgCanvasRef.current = loadedBg;
              initState = { ...initState, ...draft.S };
              ensureExtraLines(initState);
              oldQrRef.current = draft.old ?? null;
              initRaw = draft.raw ?? '';
              initSample = false;
              initOwnBg = true;
            } catch {
              // Keep demo background
            }
          }
        }
      }

      if (cancelled) return;
      await preloadCanvasFont(initState.font);
      if (cancelled) return;

      stateRef.current = initState;
      rawScannedRef.current = initRaw;
      setState(initState);
      setRawScanned(initRaw);
      setIsSample(initSample);
      setHasOwnBg(initOwnBg);
      rebuildBaseAndRender(initState, initRaw);
      drawLogoPreview(initState.bank);
    })();

    return () => {
      cancelled = true;
      if (verifyTimerRef.current) window.clearTimeout(verifyTimerRef.current);
      if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    drawLogoPreview(state.bank);
  }, [state.bank, logosMap, drawLogoPreview]);

  /* ---------- Camera Lifecycle ---------- */

  const stopCamera = useCallback(() => {
    cameraRunIdRef.current += 1;
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden && cameraStreamRef.current) {
        stopCamera();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera();
    };
  }, [stopCamera]);

  const applyScannedQr = useCallback(
    (detected: DetectedQr) => {
      const viet = parseVietQrPayload(detected.data);
      let nextState: QrStudioState;
      let nextRaw = '';
      let isBankMode = false;

      if (viet) {
        isBankMode = true;
        nextRaw = detected.data;
        const remembered = getKnownName(viet.bank, viet.acct);
        const resolvedName = viet.name || remembered || '';
        nextState = {
          ...stateRef.current,
          mode: 'bank',
          bank: viet.bank,
          acct: viet.acct,
          amt: viet.amt,
          memo: viet.memo,
          name: resolvedName,
        };
        if (remembered && !viet.name) {
          setNameHint(
            isVi ? 'Tự điền từ tên bạn đã nhập trước đó.' : 'Auto-filled from saved name.',
          );
          setAskNameOpen(false);
        } else if (!resolvedName) {
          setNameHint('');
          setAskNameOpen(true);
          window.setTimeout(() => askNameInputRef.current?.focus(), 120);
        } else {
          setNameHint('');
          setAskNameOpen(false);
        }
      } else {
        const parsed = detected.data.startsWith('000201') ? parseTlv(detected.data) : null;
        nextState = {
          ...stateRef.current,
          mode: 'text',
          free: detected.data,
          name: parsed?.['59'] ?? '',
        };
        setNameHint('');
        setAskNameOpen(false);
      }

      setIsSample(false);
      setRawScanned(nextRaw);
      rawScannedRef.current = nextRaw;
      setState(nextState);
      stateRef.current = nextState;

      renderCanvasNow(nextState, nextRaw);
      schedulePersistDraft(nextState, nextRaw, false, hasOwnBg);
      onNotify?.(
        isBankMode
          ? isVi
            ? `Đã quét ${getBankName(nextState.bank)} · ${nextState.acct}`
            : `Scanned ${getBankName(nextState.bank)} · ${nextState.acct}`
          : isVi
            ? 'Đã quét mã QR thành công'
            : 'QR code scanned',
      );
    },
    [getKnownName, hasOwnBg, isVi, onNotify, renderCanvasNow, schedulePersistDraft],
  );

  const openCameraScanner = useCallback(async () => {
    const canLive = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    const runId = ++cameraRunIdRef.current;
    setCameraOpen(true);

    if (!canLive) {
      setCameraLiveAvailable(false);
      setCameraStatus(
        isVi
          ? 'Thiết bị không hỗ trợ quét trực tiếp. Hãy chụp ảnh mã QR bên dưới.'
          : 'Live camera unavailable. Take a photo of the QR code below.',
      );
      return;
    }

    setCameraLiveAvailable(true);
    setCameraStatus(isVi ? 'Đang mở camera...' : 'Opening camera...');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
    } catch (err) {
      if (runId !== cameraRunIdRef.current) return;
      const reason = err instanceof Error ? err.name : '';
      setCameraLiveAvailable(false);
      if (reason === 'NotAllowedError') {
        setCameraStatus(
          isVi
            ? 'Camera đang bị chặn. Hãy cho phép camera trong cài đặt trình duyệt rồi bấm Thử lại camera, hoặc chụp ảnh mã QR.'
            : 'Camera is blocked. Allow it in your browser settings and retry, or take a photo.',
        );
      } else if (reason === 'NotReadableError') {
        setCameraStatus(
          isVi
            ? 'Camera đang được ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi bấm Thử lại camera.'
            : 'Another app is using the camera. Close it, then retry.',
        );
      } else {
        setCameraStatus(
          isVi
            ? 'Không mở được camera. Hãy bấm Thử lại camera, hoặc chụp ảnh mã QR.'
            : 'Could not open the camera. Retry, or take a photo of the QR code.',
        );
      }
      return;
    }

    if (runId !== cameraRunIdRef.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }

    cameraStreamRef.current = stream;
    const videoEl = videoRef.current;
    if (videoEl) {
      videoEl.srcObject = stream;
      try {
        await videoEl.play();
      } catch {
        // Ignore play interruption
      }
    }

    setCameraStatus(
      isVi ? 'Đưa mã QR vào khung sáng để tự nhận diện' : 'Align QR code inside the frame',
    );

    let lastSeen = '';
    let hits = 0;
    // Alternate with a larger size so small or distant codes are readable too.
    let useLargeScan = false;

    const tick = () => {
      if (runId !== cameraRunIdRef.current) return;
      const v = videoRef.current;
      if (v && v.videoWidth > 0 && v.videoHeight > 0) {
        const frame = makeCanvas(v.videoWidth, v.videoHeight);
        frame.getContext('2d')?.drawImage(v, 0, 0);
        const found = scanQrFromSource(frame, [useLargeScan ? 1600 : 800]);
        useLargeScan = !useLargeScan;
        if (found && found.data) {
          hits = found.data === lastSeen ? hits + 1 : 1;
          lastSeen = found.data;
          if (hits >= 2) {
            stopCamera();
            applyScannedQr(found);
            return;
          }
        }
      }
      window.setTimeout(tick, 140);
    };
    tick();
  }, [applyScannedQr, isVi, stopCamera]);

  useEffect(() => {
    if (!actionRequest) return;
    if (actionRequest.intent === 'camera') {
      void openCameraScanner();
    } else if (actionRequest.intent === 'saved') {
      setSavedOpen(true);
      window.setTimeout(() => {
        savedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } else if (actionRequest.intent === 'upload') {
      qrFileInputRef.current?.click();
    } else if (actionRequest.intent === 'background') {
      bgFileInputRef.current?.click();
    }
    onConsumeActionRequest?.();
  }, [actionRequest, onConsumeActionRequest, openCameraScanner]);

  /* ---------- File Upload Handlers ---------- */

  const handleQrImageFile = async (file: File | undefined) => {
    if (!file) return;
    stopCamera();
    setStatusMsg(isVi ? 'Đang đọc mã QR...' : 'Reading QR code...');
    setStatusError(false);

    try {
      const loaded = await loadImageToCanvas(file);
      const found = scanQrFromSource(loaded);
      if (!found) {
        setStatusMsg(
          isVi
            ? 'Không đọc được mã. Hãy chụp gần, thẳng và đủ sáng.'
            : 'Could not detect a QR code. Try a clearer image.',
        );
        setStatusError(true);
        return;
      }
      applyScannedQr(found);
    } catch {
      setStatusMsg(
        isVi ? 'Không mở được ảnh này. Thử ảnh JPG hoặc PNG.' : 'Unable to open this image.',
      );
      setStatusError(true);
    }
  };

  const handleBackgroundFile = async (file: File | undefined) => {
    if (!file) return;
    setStatusMsg(isVi ? 'Đang tìm mã và chữ trong ảnh nền...' : 'Analyzing background...');
    setStatusError(false);

    try {
      const loaded = await loadImageToCanvas(file);
      await qrStorage.bgIdb('put', file);
      bgCanvasRef.current = loaded;
      const wasSample = isSample;
      setHasOwnBg(true);
      setIsSample(false);

      await preloadCanvasFont(stateRef.current.font);
      const layout = autoLayoutFromBackground(
        loaded,
        stateRef.current.font,
        stateRef.current.extra,
      );
      oldQrRef.current = layout.oldQr;

      let nextState: QrStudioState = {
        ...stateRef.current,
        ...layout.patch,
      };
      let nextRaw = rawScannedRef.current;

      if (wasSample) {
        nextState = { ...nextState, name: '', acct: '' };
        if (layout.oldQr) {
          const parsedOld = parseVietQrPayload(layout.oldQr.data);
          if (parsedOld) {
            nextState = {
              ...nextState,
              mode: 'bank',
              bank: parsedOld.bank,
              acct: parsedOld.acct,
              amt: parsedOld.amt,
              memo: parsedOld.memo,
              name: parsedOld.name || getKnownName(parsedOld.bank, parsedOld.acct),
            };
            nextRaw = layout.oldQr.data;
          } else {
            nextState = { ...nextState, mode: 'text', free: layout.oldQr.data };
            nextRaw = '';
          }
        }
      }

      setState(nextState);
      stateRef.current = nextState;
      setRawScanned(nextRaw);
      rawScannedRef.current = nextRaw;

      rebuildBaseAndRender(nextState, nextRaw);
      schedulePersistDraft(nextState, nextRaw, false, true);
      onNotify?.(
        layout.oldQr
          ? isVi
            ? `Đã thay nền & tìm thấy mã cũ${layout.foundLinesCount ? ` (${layout.foundLinesCount} dòng chữ)` : ''}`
            : `Background updated (detected QR${layout.foundLinesCount ? ` & ${layout.foundLinesCount} lines` : ''})`
          : isVi
            ? 'Đã đổi ảnh nền · Bấm Chỉnh vị trí để căn chỉnh mã'
            : 'Background updated · Use Adjust Position to align',
      );
    } catch {
      setStatusMsg(
        isVi ? 'Không mở được ảnh nền này. Thử JPG hoặc PNG.' : 'Unable to open background image.',
      );
      setStatusError(true);
    }
  };

  const handleBankLogoFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await cropLogoFileToDataUrl(file);
      const bankBin = stateRef.current.bank;
      const nextLogos = { ...logosMap, [bankBin]: dataUrl };
      delete logoImgsRef.current[bankBin];
      setLogosMap(nextLogos);
      qrStorage.setJson('qr-logos', nextLogos);
      const nextState = { ...stateRef.current, showLg: true };
      setState(nextState);
      stateRef.current = nextState;
      renderCanvasNow(nextState);
      schedulePersistDraft(nextState, rawScannedRef.current, isSample, hasOwnBg);
    } catch {
      setStatusMsg(isVi ? 'Không mở được ảnh logo này' : 'Could not load this logo');
      setStatusError(true);
    }
  };

  /* ---------- State Mutators ---------- */

  const updateState = useCallback(
    (
      updater: (prev: QrStudioState) => QrStudioState,
      opts?: { rebuildBase?: boolean; clearRaw?: boolean; markNonSample?: boolean },
    ) => {
      const next = updater(stateRef.current);
      let nextRaw = rawScannedRef.current;
      if (opts?.clearRaw) {
        nextRaw = '';
        rawScannedRef.current = '';
        setRawScanned('');
      }
      const nextSample = opts?.markNonSample ? false : isSample;
      if (opts?.markNonSample) setIsSample(false);

      stateRef.current = next;
      setState(next);

      if (opts?.rebuildBase) {
        rebuildBaseAndRender(next, nextRaw);
      } else {
        renderCanvasNow(next, nextRaw);
      }
      schedulePersistDraft(next, nextRaw, nextSample, hasOwnBg);
    },
    [hasOwnBg, isSample, rebuildBaseAndRender, renderCanvasNow, schedulePersistDraft],
  );

  const updateLineStyle = (
    key: QrLineKey,
    patch: Partial<{ c: string; b: boolean; s: number }>,
  ) => {
    updateState((prev) => {
      const cur = prev.L[key];
      if (!cur) return prev;
      return {
        ...prev,
        L: {
          ...prev.L,
          [key]: { ...cur, ...patch },
        },
      };
    });
  };

  const handleAutoDetectAgain = () => {
    if (hasOwnBg && bgCanvasRef.current) {
      const layout = autoLayoutFromBackground(
        bgCanvasRef.current,
        stateRef.current.font,
        stateRef.current.extra,
      );
      oldQrRef.current = layout.oldQr;
      updateState((prev) => ({ ...prev, ...layout.patch }), { rebuildBase: true });
      onNotify?.(isVi ? 'Đã tự tìm lại mã và dòng chữ' : 'Re-detected QR and lines');
    } else {
      const demo = createDefaultBackground();
      bgCanvasRef.current = demo.bg;
      oldQrRef.current = null;
      updateState((prev) => ({ ...prev, ...demo.patch }), { rebuildBase: true });
      onNotify?.(isVi ? 'Đã khôi phục mẫu mặc định' : 'Restored default template');
    }
  };

  const handleFillFromMember = (conversationId: string) => {
    setSelectedMemberFillId(conversationId);
    const conv = conversations.find((c) => c.id === conversationId);
    if (!conv) return;
    const matchedBin = findBankBinByName(conv.profile.bankName) ?? stateRef.current.bank;
    const acctClean = (conv.profile.bankAccountNumber ?? '').replace(/[^0-9a-z]/gi, '').slice(0, 19);
    const holderName = toAscii(conv.userName).toUpperCase();
    updateState(
      (prev) => ({
        ...prev,
        mode: 'bank',
        bank: matchedBin,
        acct: acctClean || prev.acct,
        name: holderName || prev.name,
      }),
      { clearRaw: true, markNonSample: true },
    );
    setAskNameOpen(false);
    setNameHint(isVi ? `Điền từ hội viên ${conv.userName}` : `Filled from ${conv.userName}`);
  };

  /* ---------- Interactive Drag & Resize on Canvas Stage ---------- */

  const [directSelectedKey, setDirectSelectedKey] = useState<'er' | 'qr' | QrLineKey | null>(null);

  const handleOverlayPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    key: 'er' | 'qr' | QrLineKey,
    resizing: boolean,
  ) => {
    if (!canvasRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    setSelectedBoxKey(key);
    setDirectSelectedKey(key);
    const st = stateRef.current;
    const targetObj = key === 'er' ? st.er : key === 'qr' ? st.qr : st.L[key];
    if (!targetObj) return;

    const factor = canvasRef.current.width / Math.max(1, canvasRef.current.clientWidth);
    const orig: Record<string, number> = {};
    for (const [k, v] of Object.entries(targetObj)) {
      if (typeof v === 'number') orig[k] = v;
    }

    dragRef.current = {
      key,
      resizing,
      startX: e.clientX,
      startY: e.clientY,
      factor,
      orig,
    };
    overlayLayerRef.current?.setPointerCapture(e.pointerId);
  };

  const handleOverlayPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const cv = canvasRef.current;
    if (!drag || !cv) return;

    const dx = (e.clientX - drag.startX) * drag.factor;
    const dy = (e.clientY - drag.startY) * drag.factor;
    const st = stateRef.current;
    const next: QrStudioState = {
      ...st,
      qr: st.qr ? { ...st.qr } : null,
      er: st.er ? { ...st.er } : null,
      L: { ...st.L },
    };

    if (drag.key === 'er' && next.er) {
      if (!drag.resizing) {
        next.er.x = drag.orig.x + dx;
        next.er.y = drag.orig.y + dy;
      } else {
        next.er.w = Math.max(20, drag.orig.w + dx);
        next.er.h = Math.max(20, drag.orig.h + dy);
      }
    } else if (drag.key === 'qr' && next.qr) {
      if (!drag.resizing) {
        let nx = drag.orig.x + dx;
        if (Math.abs(nx - cv.width / 2) < cv.width * 0.012) nx = cv.width / 2;
        next.qr.x = nx;
        next.qr.y = drag.orig.y + dy;
      } else {
        next.qr.s = Math.max(60, drag.orig.s + dx + dy);
      }
    } else if (drag.key !== 'er' && drag.key !== 'qr' && next.L[drag.key]) {
      const line = { ...next.L[drag.key]! };
      if (!drag.resizing) {
        let nx = drag.orig.x + dx;
        const guides = next.qr ? [next.qr.x, cv.width / 2] : [cv.width / 2];
        for (const guide of guides) {
          if (Math.abs(nx - guide) < cv.width * 0.012) {
            nx = guide;
            break;
          }
        }
        line.x = nx;
        line.y = drag.orig.y + dy;
      } else {
        const origW = Math.max(20, drag.orig.w || 120);
        line.s = Math.max(8, drag.orig.s * Math.max(0.2, 1 + (2 * dx) / origW));
      }
      next.L[drag.key] = line;
    }

    stateRef.current = next;
    setState(next);
    renderCanvasNow(next);
  };

  const handleOverlayPointerUp = () => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setIsSample(false);
    if (drag.key === 'er') {
      rebuildBaseAndRender(stateRef.current);
    } else {
      renderCanvasNow(stateRef.current);
    }
    schedulePersistDraft(stateRef.current, rawScannedRef.current, false, hasOwnBg);
  };

  const handleOverlayKeyDown = (
    e: ReactKeyboardEvent<HTMLDivElement>,
    key: 'er' | 'qr' | QrLineKey,
  ) => {
    const deltas: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const delta = deltas[e.key];
    if (!delta || !canvasRef.current) return;
    e.preventDefault();
    const step = canvasRef.current.width / 300;
    updateState(
      (prev) => {
        if (key === 'er' && prev.er) {
          return {
            ...prev,
            er: { ...prev.er, x: prev.er.x + delta[0] * step, y: prev.er.y + delta[1] * step },
          };
        }
        if (key === 'qr' && prev.qr) {
          return {
            ...prev,
            qr: { ...prev.qr, x: prev.qr.x + delta[0] * step, y: prev.qr.y + delta[1] * step },
          };
        }
        if (key !== 'er' && key !== 'qr' && prev.L[key]) {
          const line = prev.L[key]!;
          return {
            ...prev,
            L: {
              ...prev.L,
              [key]: { ...line, x: line.x + delta[0] * step, y: line.y + delta[1] * step },
            },
          };
        }
        return prev;
      },
      { rebuildBase: key === 'er' },
    );
  };

  /* ---------- Saved List Handlers ---------- */

  const handleSaveCurrentRecord = () => {
    if (!getActivePayload(state, rawScanned)) {
      setStatusMsg(isVi ? 'Chưa có gì để lưu' : 'Nothing to save yet');
      setStatusError(true);
      return;
    }
    const rec: SavedQrRecord = {
      mode: state.mode,
      bank: state.bank,
      acct: state.acct,
      name: state.name,
      amt: state.amt,
      memo: state.memo,
      free: state.free,
      raw: rawScanned,
    };
    const keyJson = JSON.stringify(rec);
    const nextList = savedRecords.some((q) => JSON.stringify(q) === keyJson)
      ? savedRecords
      : [rec, ...savedRecords];
    setSavedRecords(nextList);
    qrStorage.setJson('qr-recs', nextList);
    setSavedOpen(true);
    onNotify?.(isVi ? 'Đã lưu thông tin mã QR' : 'Saved QR info');
  };

  const handleApplySavedRecord = (rec: SavedQrRecord) => {
    setNameHint('');
    setAskNameOpen(false);
    setIsSample(false);
    const nextRaw = rec.raw ?? '';
    rawScannedRef.current = nextRaw;
    setRawScanned(nextRaw);
    const nextState: QrStudioState = {
      ...stateRef.current,
      mode: rec.mode,
      bank: rec.bank,
      acct: rec.acct,
      name: rec.name,
      amt: rec.amt,
      memo: rec.memo,
      free: rec.free,
    };
    stateRef.current = nextState;
    setState(nextState);
    renderCanvasNow(nextState, nextRaw);
    schedulePersistDraft(nextState, nextRaw, false, hasOwnBg);
  };

  const handleDeleteSavedRecord = (index: number) => {
    const nextList = savedRecords.filter((_, idx) => idx !== index);
    setSavedRecords(nextList);
    qrStorage.setJson('qr-recs', nextList);
  };

  const handleWipeAllData = async () => {
    if (!wipeArmed) {
      setWipeArmed(true);
      window.setTimeout(() => setWipeArmed(false), 4000);
      return;
    }
    setWipeArmed(false);
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    qrStorage.remove('qr-draft');
    qrStorage.remove('qr-recs');
    qrStorage.remove('qr-names');
    qrStorage.remove('qr-logos');
    await qrStorage.bgIdb('del');
    logoImgsRef.current = {};
    setLogosMap({});
    setSavedRecords([]);
    setHasOwnBg(false);
    const demo = createDefaultBackground();
    bgCanvasRef.current = demo.bg;
    oldQrRef.current = null;
    const resetState: QrStudioState = { ...createInitialStudioState(), ...demo.patch };
    stateRef.current = resetState;
    setState(resetState);
    setRawScanned('');
    rawScannedRef.current = '';
    setIsSample(true);
    rebuildBaseAndRender(resetState, '');
    setStatusMsg(isVi ? 'Đã xoá mọi dữ liệu đã lưu' : 'Cleared all saved data');
    setStatusError(false);
  };

  /* ---------- Build Compressed QR Image & Send to CSKH Chat ---------- */

  const buildDefaultCaption = useCallback(() => {
    if (isVi) {
      return 'Quý khách vui lòng quét mã QR trên để hoàn tất giao dịch.\nLưu ý: Mã QR chỉ có hiệu lực trong vòng 10 phút. Sau thời gian này, Quý khách vui lòng liên hệ lại để được cấp mã mới. Xin cảm ơn!';
    }
    return 'Please scan the QR code above to complete your transaction.\nNote: This QR code is valid for 10 minutes. After this time, please contact us again for a new code. Thank you!';
  }, [isVi]);

  const captureChatSafeQrImage = useCallback((): string | null => {
    const cv = canvasRef.current;
    if (!cv) return null;
    try {
      return compressCanvasImage(cv, {
        maxWidth: 960,
        maxHeight: 1440,
        maxChars: 210_000,
      });
    } catch {
      return null;
    }
  }, []);

  const handleOpenSendModal = () => {
    const imageUrl = captureChatSafeQrImage();
    if (!imageUrl) {
      setStatusMsg(
        isVi ? 'Không tạo được ảnh, thử ảnh nền nhỏ hơn' : 'Could not render QR image',
      );
      setStatusError(true);
      return;
    }
    setExportDataUrl(imageUrl);
    setSendCaption(buildDefaultCaption());
    setLastSentRecipientId(null);
    if (selectedRecipientIds.length === 0 && conversations[0]) {
      setSelectedRecipientIds([conversations[0].id]);
    }
    setSendModalOpen(true);
  };

  const handleSendToRecipients = (recipientIds: string[], customCaption?: string, directImageUrl?: string) => {
    if (!onSendMessage) return;
    if (recipientIds.length === 0) {
      onNotify?.(isVi ? 'Vui lòng chọn ít nhất một người nhận' : 'Please select at least one recipient');
      return;
    }
    const imageUrl = directImageUrl || exportDataUrl || captureChatSafeQrImage();
    if (!imageUrl) {
      setStatusMsg(isVi ? 'Không tạo được ảnh để gửi' : 'Could not prepare image to send');
      setStatusError(true);
      return;
    }
    const caption = (customCaption ?? sendCaption).trim() || buildDefaultCaption();

    for (const id of recipientIds) {
      onSendMessage(id, { text: caption, imageUrl });
    }

    const firstId = recipientIds[0];
    setLastSentRecipientId(firstId);

    if (recipientIds.length === 1) {
      const conv = conversations.find((c) => c.id === firstId);
      onNotify?.(
        isVi
          ? `Đã gửi ảnh mã QR vào khung chat của ${conv?.userName ?? 'hội viên'}`
          : `Sent QR image to ${conv?.userName ?? 'member'}'s chat`,
      );
    } else {
      onNotify?.(
        isVi
          ? `Đã gửi ảnh mã QR vào khung chat của ${recipientIds.length} hội viên`
          : `Sent QR image to ${recipientIds.length} members`,
      );
    }
  };

  const handleQuickSendSingle = (conversationId: string) => {
    const imageUrl = captureChatSafeQrImage();
    if (!imageUrl) {
      setStatusMsg(isVi ? 'Không tạo được ảnh để gửi' : 'Could not prepare image to send');
      setStatusError(true);
      return;
    }
    setSelectedRecipientIds([conversationId]);
    handleSendToRecipients([conversationId], buildDefaultCaption(), imageUrl);
  };

  const visibleLineDefs =
    state.mode === 'bank'
      ? QR_LINE_DEFS
      : QR_LINE_DEFS.filter((d) => d.key !== 'bank' && d.key !== 'memo' && d.key !== 'amt');

  const maxFontSlider = Math.max(40, Math.round(canvasDims.w / 8));

  return (
    <div className="space-y-4 pb-6">
      {/* Hidden File Inputs */}
      <input
        ref={qrFileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          void handleQrImageFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={bgFileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          void handleBackgroundFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={logoFileInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          void handleBankLogoFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={cameraCaptureInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          void handleQrImageFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Compact Dedicated Page Header */}
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={isVi ? 'Quay lại trang chính' : 'Back to home'}
              className="w-10 h-10 rounded-xl bg-[#252642] hover:bg-[#313358] border border-white/8 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer touch-manipulation"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-white truncate">
              {isVi ? 'Thay mã QR vào ảnh' : 'Replace QR on Image'}
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleOpenSendModal}
          className="min-h-[40px] px-4 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] active:scale-[0.98] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer touch-manipulation shrink-0 whitespace-nowrap shadow-md shadow-[#584CF4]/25"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>
            {isVi ? 'Gửi' : 'Send'}
            {selectedRecipientIds.length > 0 ? ` (${selectedRecipientIds.length})` : ''}
          </span>
        </button>
      </div>

      {/* Compact 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1fr)] gap-4 items-start">
        {/* LEFT COLUMN: Compact Canvas Preview Stage */}
        <section
          aria-label={isVi ? 'Ảnh xem trước mã QR' : 'QR preview'}
          className="lg:sticky lg:top-3 rounded-[20px] bg-[#21223B] border border-white/8 p-3 space-y-2.5"
        >
          {/* Compact 4-Action Toolbar */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => void openCameraScanner()}
              className="min-h-[56px] sm:min-h-[42px] px-1 sm:px-2 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{isVi ? 'Quét QR' : 'Scan'}</span>
            </button>

            <button
              type="button"
              onClick={() => qrFileInputRef.current?.click()}
              className="min-h-[56px] sm:min-h-[42px] px-1 sm:px-2 rounded-xl bg-[#2A2C4C] hover:bg-[#34365E] text-slate-100 text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#7D74FF] shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{isVi ? 'Ảnh mã' : 'Upload'}</span>
            </button>

            <button
              type="button"
              onClick={() => bgFileInputRef.current?.click()}
              className="min-h-[56px] sm:min-h-[42px] px-1 sm:px-2 rounded-xl bg-[#2A2C4C] hover:bg-[#34365E] text-slate-100 text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer touch-manipulation whitespace-nowrap"
            >
              <ImagePlus className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">{isVi ? 'Đổi nền' : 'BG'}</span>
            </button>

            <button
              type="button"
              aria-pressed={editMode}
              onClick={() => setEditMode((prev) => !prev)}
              className={`min-h-[56px] sm:min-h-[42px] px-1 sm:px-2 rounded-xl text-xs font-semibold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer touch-manipulation whitespace-nowrap ${
                editMode
                  ? 'bg-[#F46B5B] text-white'
                  : 'bg-[#2A2C4C] hover:bg-[#34365E] text-slate-100'
              }`}
            >
              <Move className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="max-w-full truncate">
                {editMode ? (isVi ? 'Xong' : 'Done') : isVi ? 'Vị trí' : 'Move'}
              </span>
            </button>
          </div>

          {/* Interactive Canvas Container */}
          <div className="flex justify-center items-center rounded-xl bg-[#15162B] border border-white/6 p-2.5 overflow-hidden">
            <div className="relative inline-block leading-none select-none">
              <canvas
                ref={canvasRef}
                width={977}
                height={1569}
                className="block max-w-full max-h-[34vh] sm:max-h-[40vh] lg:max-h-[58vh] w-auto h-auto rounded-md shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
              />

              <div
                ref={overlayLayerRef}
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    setDirectSelectedKey(null);
                  }
                }}
                onPointerMove={handleOverlayPointerMove}
                onPointerUp={handleOverlayPointerUp}
                onPointerCancel={handleOverlayPointerUp}
                className="absolute inset-0 pointer-events-auto"
              >
                {overlayBoxes.map((box) => {
                  const isActiveDirect = directSelectedKey === box.key;
                  const showOutline = editMode || isActiveDirect;
                  const isSelected = editMode ? selectedBoxKey === box.key : isActiveDirect;
                  const isErase = box.key === 'er';
                  return (
                    <div
                      key={box.key}
                      role="group"
                      tabIndex={0}
                      aria-label={`${box.label}, ${isVi ? 'chạm kéo hoặc dùng phím mũi tên để dời' : 'drag or use arrow keys'}`}
                      onFocus={() => setSelectedBoxKey(box.key)}
                      onKeyDown={(e) => handleOverlayKeyDown(e, box.key)}
                      onPointerDown={(e) => handleOverlayPointerDown(e, box.key, false)}
                      style={{
                        left: `${(box.x / canvasDims.w) * 100}%`,
                        top: `${(box.y / canvasDims.h) * 100}%`,
                        width: `${(box.w / canvasDims.w) * 100}%`,
                        height: `${(box.h / canvasDims.h) * 100}%`,
                      }}
                      className={`absolute touch-none cursor-move transition-colors ${
                        !showOutline
                          ? 'border border-transparent bg-transparent'
                          : isErase
                            ? 'border-2 border-dashed border-white bg-black/25 outline-1 outline-dashed outline-black'
                            : isSelected
                              ? 'border-2 border-solid border-[#F46B5B] bg-[#F46B5B]/15 z-10'
                              : 'border-2 border-dashed border-[#F46B5B]/80 bg-[#F46B5B]/10'
                      }`}
                    >
                      {showOutline && isSelected && (
                        <span
                          role="slider"
                          aria-label={isVi ? 'Kéo để đổi kích thước' : 'Resize'}
                          aria-valuenow={Math.round(box.w)}
                          onPointerDown={(e) => handleOverlayPointerDown(e, box.key, true)}
                          className={`absolute -right-2.5 -bottom-2.5 w-5 h-5 rounded-full border-2 border-white shadow cursor-nwse-resize touch-none ${
                            isErase ? 'bg-slate-900' : 'bg-[#F46B5B]'
                          }`}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-300 text-center">
            {editMode
              ? isVi
                ? 'Kéo khung để di chuyển, kéo chấm tròn để thu phóng hoặc bấm phím mũi tên.'
                : 'Drag boxes to move, pull the corner handle to resize, or use arrow keys.'
              : isVi
                ? 'Chạm hoặc kéo trực tiếp mã QR / dòng chữ trên ảnh để đổi vị trí.'
                : 'Tap or drag QR / text directly on the preview to reposition.'}
          </p>

          {/* Slim Verification Readout */}
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-medium border ${
              statusError
                ? 'bg-[#F46B5B]/12 border-[#F46B5B]/30 text-[#FFB4AB]'
                : 'bg-[#1BB97D]/12 border-[#1BB97D]/30 text-[#A7F3D0]'
            }`}
          >
            {statusError ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-[#F46B5B]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#1BB97D]" aria-hidden="true" />
            )}
            <span className="min-w-0 truncate font-mono tabular-nums">{statusMsg}</span>
          </div>
        </section>

        {/* RIGHT COLUMN: Compact Controls */}
        <div className="space-y-3">
          {/* Missing Recipient Name Prompt */}
          {askNameOpen && (
            <div className="rounded-[18px] bg-[#28294A] border border-[#584CF4]/55 p-3 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  ref={askNameInputRef}
                  type="text"
                  value={state.name}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder={isVi ? 'Nhập tên người nhận...' : 'Enter recipient name...'}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateState((prev) => ({ ...prev, name: val }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && state.name.trim()) {
                      rememberName(state.bank, state.acct, state.name, isSample);
                      setAskNameOpen(false);
                      setNameHint('');
                    }
                  }}
                  className="flex-1 h-[40px] px-3 rounded-xl bg-[#191930] border border-white/12 text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!state.name.trim()) {
                      askNameInputRef.current?.focus();
                      return;
                    }
                    rememberName(state.bank, state.acct, state.name, isSample);
                    setAskNameOpen(false);
                    setNameHint('');
                  }}
                  className="h-[40px] px-4 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  {isVi ? 'Xong' : 'Done'}
                </button>
              </div>
              <p className="text-[11px] text-slate-300 leading-snug">
                {isVi
                  ? 'Mã chưa có tên chủ TK. Nhập một lần, lần sau quét cùng số TK sẽ tự điền.'
                  : 'QR has no holder name. Enter once to remember for this account.'}
              </p>
            </div>
          )}

          {/* Compact QR Information Card */}
          <section className="rounded-[20px] bg-[#252642] border border-white/8 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                {isVi ? 'Thông tin mã QR' : 'QR Information'}
              </h2>

              <div
                role="group"
                aria-label={isVi ? 'Loại mã QR' : 'QR type'}
                className="inline-flex p-0.5 rounded-lg bg-[#1A1B32] border border-white/8"
              >
                <button
                  type="button"
                  aria-pressed={state.mode === 'bank'}
                  onClick={() => {
                    setAskNameOpen(false);
                    updateState((prev) => ({ ...prev, mode: 'bank' }));
                  }}
                  className={`h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    state.mode === 'bank'
                      ? 'bg-[#584CF4] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isVi ? 'Ngân hàng' : 'Bank'}
                </button>
                <button
                  type="button"
                  aria-pressed={state.mode === 'text'}
                  onClick={() => {
                    setAskNameOpen(false);
                    updateState((prev) => ({ ...prev, mode: 'text' }));
                  }}
                  className={`h-[32px] px-2.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    state.mode === 'text'
                      ? 'bg-[#584CF4] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {isVi ? 'Liên kết, chữ' : 'Link / Text'}
                </button>
              </div>
            </div>

            {/* Compact Member Quick-Fill Selector */}
            {state.mode === 'bank' && membersWithBank.length > 0 && (
              <div className="flex items-center gap-2">
                <UserCheck className="w-3.5 h-3.5 text-[#1BB97D] shrink-0" aria-hidden="true" />
                <select
                  value={selectedMemberFillId}
                  onChange={(e) => handleFillFromMember(e.target.value)}
                  aria-label={isVi ? 'Điền nhanh từ hội viên' : 'Quick fill from member'}
                  className="flex-1 h-[36px] px-2.5 rounded-lg bg-[#1A1B32] border border-white/10 text-xs text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                >
                  <option value="">
                    {isVi ? 'Điền nhanh từ hội viên...' : 'Quick fill from member...'}
                  </option>
                  {membersWithBank.map((conv) => (
                    <option key={conv.id} value={conv.id}>
                      {conv.userName} · {conv.profile.bankName || 'Bank'}{' '}
                      {conv.profile.bankAccountNumber || ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {state.mode === 'bank' ? (
              <div className="space-y-2.5">
                {/* Bank + Logo Picker on One Tight Row */}
                <div className="flex items-center gap-2">
                  <canvas
                    ref={logoPreviewCanvasRef}
                    width={88}
                    height={88}
                    aria-label={isVi ? 'Logo ngân hàng' : 'Bank logo'}
                    className="w-10 h-10 rounded-lg bg-white border border-white/15 shrink-0"
                  />
                  <select
                    value={state.bank}
                    aria-label={isVi ? 'Ngân hàng' : 'Bank'}
                    onChange={(e) => {
                      const val = e.target.value;
                      const remembered = getKnownName(val, stateRef.current.acct);
                      updateState(
                        (prev) => ({
                          ...prev,
                          bank: val,
                          name:
                            remembered && (!prev.name.trim() || prev.name === 'NGUYEN VAN A')
                              ? remembered
                              : prev.name,
                        }),
                        { clearRaw: true, markNonSample: true },
                      );
                    }}
                    className="flex-1 min-w-0 h-[40px] px-2.5 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                  >
                    {VIETQR_BANKS.map((b) => (
                      <option key={b.bin} value={b.bin}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => logoFileInputRef.current?.click()}
                    className="h-[40px] px-2.5 rounded-xl bg-[#1D1E38] hover:bg-[#2B2D4E] border border-white/10 text-xs font-semibold text-slate-200 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    {logosMap[state.bank]
                      ? isVi
                        ? 'Đổi logo'
                        : 'Logo'
                      : isVi
                        ? 'Logo'
                        : 'Logo'}
                  </button>
                </div>

                {/* Account Number + Holder Name */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {isVi ? 'Số tài khoản' : 'Account no.'}
                    </span>
                    <input
                      type="text"
                      value={state.acct}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/[^0-9a-z]/gi, '').slice(0, 19);
                        const remembered = getKnownName(stateRef.current.bank, clean);
                        updateState(
                          (prev) => ({
                            ...prev,
                            acct: clean,
                            name:
                              remembered && (!prev.name.trim() || prev.name === 'NGUYEN VAN A')
                                ? remembered
                                : prev.name,
                          }),
                          {
                            clearRaw: true,
                            markNonSample: true,
                          },
                        );
                        if (remembered) {
                          setNameHint(
                            isVi ? 'Tự điền từ tên bạn đã nhập trước đó.' : 'Auto-filled from saved name.',
                          );
                        }
                      }}
                      className="w-full h-[40px] px-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {isVi ? 'Tên chủ TK' : 'Holder name'}
                    </span>
                    <input
                      type="text"
                      value={state.name}
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      onChange={(e) => {
                        setNameHint('');
                        const val = e.target.value;
                        updateState((prev) => ({ ...prev, name: val }), { markNonSample: true });
                      }}
                      onBlur={() => {
                        if (state.name.trim()) {
                          rememberName(state.bank, state.acct, state.name, isSample);
                          setAskNameOpen(false);
                        }
                      }}
                      className="w-full h-[40px] px-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                    />
                  </label>
                </div>

                {nameHint && <p className="text-[11px] text-[#1BB97D]">{nameHint}</p>}

                {/* Memo + Optional Amount */}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {isVi ? 'Nội dung CK' : 'Transfer note'}
                    </span>
                    <input
                      type="text"
                      maxLength={50}
                      value={state.memo}
                      autoComplete="off"
                      placeholder={isVi ? 'Không bắt buộc' : 'Optional'}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateState((prev) => ({ ...prev, memo: val }), {
                          clearRaw: true,
                          markNonSample: true,
                        });
                      }}
                      className="w-full h-[40px] px-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">
                      {isVi ? 'Số tiền (VNĐ)' : 'Amount'}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={state.amt}
                      placeholder={isVi ? 'Không bắt buộc' : 'Optional'}
                      onChange={(e) => {
                        const clean = e.target.value.replace(/\D/g, '').slice(0, 13);
                        updateState((prev) => ({ ...prev, amt: clean }), {
                          clearRaw: true,
                          markNonSample: true,
                        });
                      }}
                      className="w-full h-[40px] px-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm font-mono tabular-nums text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                    />
                  </label>
                </div>

                {/* Inline Compact Checkboxes */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5">
                  <label className="inline-flex items-center gap-2 min-h-[34px] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={state.showLg}
                      onChange={(e) =>
                        updateState((prev) => ({ ...prev, showLg: e.target.checked }))
                      }
                      className="w-4 h-4 rounded accent-[#584CF4] cursor-pointer"
                    />
                    <span className="text-xs font-medium text-slate-200">
                      {isVi ? 'Hiện logo ngân hàng' : 'Show bank logo'}
                    </span>
                  </label>

                  <label className="inline-flex items-center gap-2 min-h-[34px] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={state.showAmt}
                      onChange={(e) =>
                        updateState((prev) => ({ ...prev, showAmt: e.target.checked }))
                      }
                      className="w-4 h-4 rounded accent-[#584CF4] cursor-pointer"
                    />
                    <span className="text-xs font-medium text-slate-200">
                      {isVi ? 'Hiện số tiền' : 'Show amount'}
                    </span>
                  </label>
                </div>
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-400">
                  {isVi ? 'Nội dung mã QR' : 'QR content'}
                </span>
                <textarea
                  rows={2}
                  spellCheck={false}
                  value={state.free}
                  onChange={(e) => {
                    const val = e.target.value;
                    updateState((prev) => ({ ...prev, free: val }), { markNonSample: true });
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-[#1A1B32] border border-white/10 text-xs sm:text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4] resize-y"
                />
              </label>
            )}
          </section>

          {/* Compact Recipient List for Direct Chat Sending */}
          <section
            aria-label={isVi ? 'Danh sách người nhận' : 'Recipient list'}
            className="rounded-[20px] bg-[#252642] border border-white/8 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Users className="w-4 h-4 text-[#1BB97D] shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-bold text-white truncate">
                  {isVi ? 'Danh sách người nhận' : 'Recipients'}
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  ({conversations.length})
                </span>
              </div>

              {selectedRecipientIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenSendModal}
                  className="h-[32px] px-3 rounded-lg bg-[#1BB97D] hover:bg-[#22CE8C] text-[#0E1726] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isVi ? 'Gửi' : 'Send'} ({selectedRecipientIds.length})
                  </span>
                </button>
              )}
            </div>

            {conversations.length > 4 && (
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                  placeholder={isVi ? 'Tìm tên, SĐT hoặc mã hội viên...' : 'Search name, phone, code...'}
                  className="w-full h-[36px] pl-8 pr-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                />
              </div>
            )}

            {filteredRecipients.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">
                {isVi ? 'Không tìm thấy người nhận phù hợp.' : 'No matching recipients found.'}
              </p>
            ) : (
              <ul className="max-h-[210px] overflow-y-auto divide-y divide-white/6 pr-0.5">
                {filteredRecipients.map((conv) => {
                  const selected = selectedRecipientIds.includes(conv.id);
                  return (
                    <li key={conv.id} className="py-1.5 flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleRecipient(conv.id)}
                        aria-pressed={selected}
                        className="flex-1 min-w-0 flex items-center gap-2.5 text-left cursor-pointer group"
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'bg-[#584CF4] border-[#584CF4] text-white'
                              : 'border-white/25 bg-[#1A1B32] group-hover:border-[#7D74FF]'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        </span>
                        <span
                          style={{ backgroundColor: conv.avatarColor }}
                          className={`relative w-8 h-8 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0 transition-all duration-300 ${
                            conv.online
                              ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.75)]'
                              : 'ring-1 ring-white/10'
                          }`}
                        >
                          {conv.avatarUrl ? (
                            <img
                              src={conv.avatarUrl}
                              alt={conv.userName}
                              className="w-full h-full rounded-full object-cover"
                            />
                          ) : (
                            conv.userInitials
                          )}
                          {conv.online && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 flex w-2.5 h-2.5"
                              aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                            >
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                              <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-[1.5px] ring-[#141526] shadow-[0_0_6px_rgba(34,197,94,0.95)]" />
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-semibold text-white truncate">
                            {conv.userName}
                          </span>
                          <span className="block text-[11px] text-slate-400 font-mono tabular-nums truncate">
                            {conv.userPhone || conv.profile.userCode}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickSendSingle(conv.id)}
                        className="h-[34px] px-2.5 rounded-lg bg-[#1D1E38] hover:bg-[#584CF4] text-slate-100 hover:text-white border border-white/10 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>{isVi ? 'Gửi' : 'Send'}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {lastSentRecipientId && onOpenChat && (
              <button
                type="button"
                onClick={() => onOpenChat(lastSentRecipientId)}
                className="w-full h-[36px] px-3 rounded-xl bg-[#1BB97D]/15 hover:bg-[#1BB97D]/25 border border-[#1BB97D]/30 text-[#A7F3D0] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isVi ? 'Mở khung chat vừa gửi' : 'Open sent chat'}</span>
              </button>
            )}
          </section>

          {/* Compact Collapsible: Typography, Colors & Erase Box */}
          <section className="rounded-[18px] bg-[#252642] border border-white/8 overflow-hidden">
            <button
              type="button"
              aria-expanded={advancedOpen}
              onClick={() => setAdvancedOpen((prev) => !prev)}
              className="w-full min-h-[46px] px-3.5 flex items-center justify-between gap-2 text-left hover:bg-white/4 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                <Sliders className="w-4 h-4 text-[#7D74FF]" aria-hidden="true" />
                <span>
                  {isVi ? 'Tuỳ chỉnh chữ, màu & vùng xoá' : 'Text, colors & erase box'}
                </span>
              </span>
              {advancedOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {advancedOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-white/8 space-y-4">
                <div className="divide-y divide-white/8">
                  {visibleLineDefs.map((def) => {
                    const style = state.L[def.key];
                    if (!style) return null;
                    const isEditable =
                      (def.key === 'acct' && state.mode === 'bank') ||
                      def.key === 'memo' ||
                      def.key === 'amt' ||
                      def.key === 'extra' ||
                      (def.key === 'name' && state.mode === 'text');
                    const fieldVal =
                      def.key === 'acct' && state.mode === 'bank'
                        ? state.prefix
                        : def.key === 'memo'
                          ? state.mp
                          : def.key === 'amt'
                            ? state.ap
                            : def.key === 'extra'
                              ? state.extra
                              : getLineDisplayText(state, def.key);

                    return (
                      <div key={def.key} className="py-2 first:pt-0.5 space-y-1.5">
                        <div className="grid grid-cols-[minmax(0,1fr)_42px_62px] gap-2 items-end">
                          <label className="block space-y-0.5">
                            <span className="text-[11px] font-medium text-slate-400">
                              {isVi ? def.labelVi : def.labelEn}
                            </span>
                            <input
                              type="text"
                              readOnly={!isEditable}
                              value={fieldVal}
                              onChange={(e) => {
                                const v = e.target.value;
                                updateState((prev) => {
                                  if (def.key === 'acct') return { ...prev, prefix: v };
                                  if (def.key === 'memo') return { ...prev, mp: v };
                                  if (def.key === 'amt') return { ...prev, ap: v };
                                  if (def.key === 'extra') return { ...prev, extra: v };
                                  return { ...prev, name: v };
                                });
                              }}
                              className={`w-full h-[36px] px-2.5 rounded-lg border border-white/10 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4] ${
                                isEditable
                                  ? 'bg-[#1A1B32]'
                                  : 'bg-[#17182B] text-slate-400 cursor-default'
                              }`}
                            />
                          </label>

                          <input
                            type="color"
                            value={style.c}
                            aria-label={`${isVi ? 'Màu' : 'Color'} ${def.labelVi}`}
                            onChange={(e) => updateLineStyle(def.key, { c: e.target.value })}
                            className="w-full h-[36px] p-0.5 rounded-lg bg-[#1A1B32] border border-white/10 cursor-pointer"
                          />

                          <label className="flex items-center gap-1 h-[36px] cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={style.b}
                              onChange={(e) => updateLineStyle(def.key, { b: e.target.checked })}
                              className="w-4 h-4 rounded accent-[#584CF4] cursor-pointer"
                            />
                            <span className="text-xs text-slate-200">{isVi ? 'Đậm' : 'Bold'}</span>
                          </label>
                        </div>

                        <label className="flex items-center gap-2">
                          <span className="text-[11px] text-slate-400 w-10 shrink-0">
                            {isVi ? 'Cỡ' : 'Size'}
                          </span>
                          <input
                            type="range"
                            min={8}
                            max={maxFontSlider}
                            step={0.5}
                            value={style.s}
                            onChange={(e) =>
                              updateLineStyle(def.key, { s: Number(e.target.value) })
                            }
                            className="flex-1 accent-[#584CF4] cursor-pointer"
                          />
                          <span className="text-[11px] font-mono tabular-nums text-slate-300 w-7 text-right">
                            {Math.round(style.s)}
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>

                {/* Font + QR Colors + Padding */}
                <div className="pt-2.5 border-t border-white/8 space-y-2.5">
                  <div className="grid grid-cols-[minmax(0,1fr)_52px_52px] gap-2 items-end">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {isVi ? 'Phông chữ' : 'Font'}
                      </span>
                      <select
                        value={state.font}
                        onChange={async (e) => {
                          const font = e.target.value;
                          await preloadCanvasFont(font);
                          updateState((prev) => ({ ...prev, font }));
                        }}
                        className="w-full h-[38px] px-2.5 rounded-lg bg-[#1A1B32] border border-white/10 text-xs text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                      >
                        {QR_FONTS.map((font) => (
                          <option key={font} value={font}>
                            {font}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {isVi ? 'Mã' : 'Dark'}
                      </span>
                      <input
                        type="color"
                        value={state.dark}
                        onChange={(e) =>
                          updateState((prev) => ({ ...prev, dark: e.target.value }))
                        }
                        className="w-full h-[38px] p-0.5 rounded-lg bg-[#1A1B32] border border-white/10 cursor-pointer"
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-slate-400">
                        {isVi ? 'Nền' : 'Light'}
                      </span>
                      <input
                        type="color"
                        value={state.light}
                        onChange={(e) =>
                          updateState((prev) => ({ ...prev, light: e.target.value }), {
                            rebuildBase: true,
                          })
                        }
                        className="w-full h-[38px] p-0.5 rounded-lg bg-[#1A1B32] border border-white/10 cursor-pointer"
                      />
                    </label>
                  </div>

                  <label className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400 shrink-0">
                      {isVi ? 'Viền mã' : 'Pad'}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={16}
                      step={1}
                      value={state.pad}
                      onChange={(e) =>
                        updateState((prev) => ({ ...prev, pad: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#584CF4] cursor-pointer"
                    />
                    <span className="text-[11px] font-mono tabular-nums text-slate-300 w-7 text-right">
                      {state.pad}%
                    </span>
                  </label>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={state.erase}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          updateState(
                            (prev) => {
                              let er = prev.er;
                              if (checked && !er && prev.qr) {
                                er = {
                                  x: prev.qr.x - prev.qr.s * 0.6,
                                  y: prev.qr.y + prev.qr.s * 0.65,
                                  w: prev.qr.s * 1.2,
                                  h: prev.qr.s * 0.4,
                                };
                                setEditMode(true);
                              }
                              return { ...prev, erase: checked, er };
                            },
                            { rebuildBase: true },
                          );
                        }}
                        className="w-4 h-4 rounded accent-[#584CF4] cursor-pointer"
                      />
                      <span className="text-xs font-medium text-slate-200">
                        {isVi ? 'Xoá chữ cũ' : 'Erase old text'}
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={handleAutoDetectAgain}
                      className="h-[34px] px-2.5 rounded-lg bg-[#1D1E38] hover:bg-[#2B2D4E] border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#38BDF8]" aria-hidden="true" />
                      <span>{isVi ? 'Tìm lại mã' : 'Re-detect'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Compact Collapsible: Saved List with Inline Save Action */}
          <section
            ref={savedSectionRef}
            className="rounded-[18px] bg-[#252642] border border-white/8 overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-3.5 min-h-[46px]">
              <button
                type="button"
                aria-expanded={savedOpen}
                onClick={() => setSavedOpen((prev) => !prev)}
                className="flex-1 min-h-[46px] flex items-center gap-2 text-left text-xs sm:text-sm font-bold text-white cursor-pointer"
              >
                <Bookmark className="w-4 h-4 text-[#1BB97D] shrink-0" aria-hidden="true" />
                <span>{isVi ? 'Danh sách đã lưu' : 'Saved list'}</span>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  ({savedRecords.length})
                </span>
                {savedOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400 ml-auto" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400 ml-auto" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={handleSaveCurrentRecord}
                className="h-[32px] px-2.5 rounded-lg bg-[#1D1E38] hover:bg-[#2B2D4E] border border-white/10 text-xs font-semibold text-[#1BB97D] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isVi ? 'Lưu' : 'Save'}</span>
              </button>
            </div>

            {savedOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-white/8 space-y-2.5">
                {savedRecords.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {isVi
                      ? 'Chưa có mục nào được lưu. Bấm Lưu để ghi nhớ thông tin QR hiện tại.'
                      : 'No saved QR entries yet.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-white/8">
                    {savedRecords.map((rec, idx) => {
                      const label =
                        rec.mode === 'text'
                          ? (rec.name || rec.free).slice(0, 60)
                          : `${rec.name || (isVi ? 'Chưa có tên' : 'No name')} · ${getBankName(rec.bank)} ${rec.acct}`;
                      return (
                        <li key={`${rec.acct}-${idx}`} className="py-1.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleApplySavedRecord(rec)}
                            className="flex-1 min-h-[36px] text-left text-xs font-medium text-slate-100 hover:text-[#7D74FF] transition-colors cursor-pointer break-words"
                          >
                            {label}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedRecord(idx)}
                            aria-label={`${isVi ? 'Xoá' : 'Delete'} ${label}`}
                            className="h-[32px] px-2.5 rounded-lg bg-[#1B1C34] hover:bg-[#F46B5B]/20 text-slate-300 hover:text-[#F46B5B] text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <p className="text-[11px] text-slate-400">
                    {isVi ? 'Chỉ lưu cục bộ trong trình duyệt này.' : 'Stored locally in browser.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleWipeAllData()}
                    className={`h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      wipeArmed
                        ? 'bg-[#F46B5B] border-[#F46B5B] text-white'
                        : 'border-white/12 hover:bg-white/6 text-slate-300'
                    }`}
                  >
                    {wipeArmed
                      ? isVi
                        ? 'Bấm lại để xoá hết'
                        : 'Confirm clear'
                      : isVi
                        ? 'Xoá dữ liệu lưu'
                        : 'Clear all'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Live Camera QR Scanner: fixed full screen on phones, centered card on desktop */}
      {cameraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Quét mã QR bằng camera' : 'Scan QR with camera'}
          className="fixed inset-0 z-50 h-dvh overflow-hidden overscroll-none touch-none bg-[#0C0D1A] lg:h-auto lg:flex lg:items-center lg:justify-center lg:bg-black/75 lg:backdrop-blur-sm lg:p-4 animate-fade-in"
        >
          <div className="relative w-full h-full flex flex-col lg:block lg:h-auto lg:max-w-sm lg:rounded-[24px] lg:bg-[#21223B] lg:border lg:border-white/10 lg:p-4 lg:space-y-3.5 lg:shadow-2xl animate-scale-up">
            <div className="relative z-10 flex items-center justify-between gap-2 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-3 pl-[calc(env(safe-area-inset-left,0px)+1rem)] pr-[calc(env(safe-area-inset-right,0px)+1rem)] lg:p-0">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#7D74FF]" aria-hidden="true" />
                <h3 className="text-base lg:text-sm font-bold text-white">
                  {isVi ? 'Quét mã QR' : 'Scan QR Code'}
                </h3>
              </div>
              <button
                type="button"
                onClick={stopCamera}
                aria-label={isVi ? 'Đóng camera' : 'Close camera'}
                className="w-11 h-11 lg:w-9 lg:h-9 rounded-xl bg-[#2D2F52] hover:bg-[#3A3C68] text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {cameraLiveAvailable && (
              <div className="absolute inset-0 overflow-hidden bg-black lg:relative lg:inset-auto lg:rounded-2xl lg:aspect-[4/3]">
                <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
                <div className="absolute inset-0 m-auto w-[min(74vw,46dvh)] h-[min(74vw,46dvh)] rounded-2xl border-2 lg:inset-[14%] lg:m-0 lg:w-auto lg:h-auto border-[#1BB97D] shadow-[0_0_0_100vmax_rgba(12,13,26,0.65)] lg:shadow-[0_0_0_9999px_rgba(12,13,26,0.45)] pointer-events-none" />
              </div>
            )}

            <p role="status" className="relative z-10 mt-auto px-4 text-sm lg:mt-0 lg:px-0 lg:text-xs font-medium text-slate-200 text-center">
              {cameraStatus}
            </p>

            <div className="relative z-10 grid grid-cols-2 gap-2 w-full max-w-md mx-auto px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)] lg:max-w-none lg:p-0">
              {!cameraLiveAvailable && Boolean(navigator.mediaDevices?.getUserMedia) && (
                <button
                  type="button"
                  onClick={() => void openCameraScanner()}
                  className="col-span-2 min-h-[48px] lg:min-h-[44px] px-3 rounded-xl border border-white/20 bg-transparent hover:bg-white/10 text-white text-sm lg:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>{isVi ? 'Thử lại camera' : 'Retry camera'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => cameraCaptureInputRef.current?.click()}
                className="min-h-[48px] lg:min-h-[44px] px-3 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] text-white text-sm lg:text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-4 h-4" aria-hidden="true" />
                <span>{isVi ? 'Chụp ảnh QR' : 'Take Photo'}</span>
              </button>

              <button
                type="button"
                onClick={stopCamera}
                className="min-h-[48px] lg:min-h-[44px] px-3 rounded-xl bg-[#2B2D4E] hover:bg-[#373963] text-slate-100 text-sm lg:text-xs font-semibold cursor-pointer"
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send QR Image to Member Chat Modal */}
      {sendModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isVi ? 'Gửi ảnh mã QR vào khung chat' : 'Send QR image to chat'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in"
        >
          <div className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-[24px] bg-[#21223B] border border-white/10 p-4 space-y-3 shadow-2xl animate-scale-up">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Send className="w-4 h-4 text-[#7D74FF] shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-bold text-white truncate">
                  {isVi ? 'Gửi ảnh mã QR vào khung chat' : 'Send QR Image to Chat'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSendModalOpen(false)}
                aria-label={isVi ? 'Đóng' : 'Close'}
                className="w-9 h-9 rounded-xl bg-[#2D2F52] hover:bg-[#3A3C68] text-white flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 pr-0.5 min-h-0 flex-1">
              {/* Compact Preview + Editable Caption */}
              <div className="flex items-start gap-3 rounded-xl bg-[#15162B] border border-white/8 p-2.5">
                {exportDataUrl && (
                  <img
                    src={exportDataUrl}
                    alt={isVi ? 'Ảnh mã QR vừa tạo' : 'Generated QR card'}
                    className="w-16 h-24 object-contain rounded-md bg-black/30 shrink-0"
                  />
                )}
                <label className="flex-1 min-w-0 block space-y-1">
                  <span className="text-[11px] font-medium text-slate-400">
                    {isVi ? 'Lời nhắn kèm theo' : 'Message caption'}
                  </span>
                  <textarea
                    rows={4}
                    value={sendCaption}
                    onChange={(e) => setSendCaption(e.target.value)}
                    placeholder={isVi ? 'Nhập lời nhắn gửi kèm ảnh QR...' : 'Add a message...'}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#21223B] border border-white/10 text-xs leading-relaxed text-white focus:outline-none focus:ring-2 focus:ring-[#584CF4] resize-none"
                  />
                </label>
              </div>

              {/* Searchable Multi-Select Recipient List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    {isVi ? 'Chọn người nhận' : 'Choose recipients'} ({selectedRecipientIds.length}/
                    {conversations.length})
                  </span>
                  {conversations.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedRecipientIds(
                          selectedRecipientIds.length === conversations.length
                            ? []
                            : conversations.map((c) => c.id),
                        )
                      }
                      className="text-[11px] font-semibold text-[#7D74FF] hover:text-white cursor-pointer"
                    >
                      {selectedRecipientIds.length === conversations.length
                        ? isVi
                          ? 'Bỏ chọn tất cả'
                          : 'Deselect all'
                        : isVi
                          ? 'Chọn tất cả'
                          : 'Select all'}
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder={isVi ? 'Tìm tên, SĐT, mã hội viên...' : 'Search members...'}
                    className="w-full h-[38px] pl-8 pr-3 rounded-xl bg-[#1A1B32] border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#584CF4]"
                  />
                </div>

                <ul className="max-h-[210px] overflow-y-auto divide-y divide-white/6 rounded-xl bg-[#1A1B32] border border-white/8 px-2.5">
                  {filteredRecipients.map((conv) => {
                    const selected = selectedRecipientIds.includes(conv.id);
                    return (
                      <li key={conv.id} className="py-1.5">
                        <button
                          type="button"
                          onClick={() => toggleRecipient(conv.id)}
                          aria-pressed={selected}
                          className="w-full flex items-center gap-2.5 text-left cursor-pointer py-0.5"
                        >
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              selected
                                ? 'bg-[#584CF4] border-[#584CF4] text-white'
                                : 'border-white/25 bg-[#252642]'
                            }`}
                          >
                            {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                          </span>
                          <span
                            style={{ backgroundColor: conv.avatarColor }}
                            className={`relative w-8 h-8 rounded-full text-[11px] font-bold text-white flex items-center justify-center shrink-0 transition-all duration-300 ${
                              conv.online
                                ? 'ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.75)]'
                                : 'ring-1 ring-white/10'
                            }`}
                          >
                            {conv.avatarUrl ? (
                              <img
                                src={conv.avatarUrl}
                                alt={conv.userName}
                                className="w-full h-full rounded-full object-cover"
                              />
                            ) : (
                              conv.userInitials
                            )}
                            {conv.online && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 flex w-2.5 h-2.5"
                                aria-label={isVi ? 'Đang hoạt động' : 'Active now'}
                              >
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80" />
                                <span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-[#22c55e] ring-[1.5px] ring-[#1E1F38] shadow-[0_0_6px_rgba(34,197,94,0.95)]" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-semibold text-white truncate">
                              {conv.userName}
                            </span>
                            <span className="block text-[11px] text-slate-400 font-mono tabular-nums truncate">
                              {conv.userPhone || conv.profile.userCode}
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                  {filteredRecipients.length === 0 && (
                    <li className="py-4 text-center text-xs text-slate-400">
                      {isVi ? 'Không tìm thấy người nhận.' : 'No recipients found.'}
                    </li>
                  )}
                </ul>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 shrink-0 pt-1">
              <button
                type="button"
                disabled={selectedRecipientIds.length === 0}
                onClick={() => {
                  const target = selectedRecipientIds[0];
                  handleSendToRecipients(selectedRecipientIds, sendCaption, exportDataUrl);
                  setSendModalOpen(false);
                  if (selectedRecipientIds.length === 1 && target && onOpenChat) {
                    onOpenChat(target);
                  }
                }}
                className="min-h-[44px] px-3 rounded-xl bg-[#584CF4] hover:bg-[#665BFF] disabled:opacity-45 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isVi ? 'Gửi vào chat' : 'Send to chat'}
                  {selectedRecipientIds.length > 0 ? ` (${selectedRecipientIds.length})` : ''}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSendModalOpen(false)}
                className="min-h-[44px] px-3 rounded-xl bg-[#2B2D4E] hover:bg-[#373963] text-slate-100 text-xs sm:text-sm font-semibold cursor-pointer"
              >
                {isVi ? 'Đóng' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
