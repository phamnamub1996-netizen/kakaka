import { useEffect, useRef, useState } from 'react';
import CskhRobot from './CskhRobot.jsx';

const EDGE = 16; // khớp right-4
const BOTTOM = 96; // khớp bottom-24, luôn nằm trên thanh điều hướng
const TOP = 16;
const DRAG_THRESHOLD = 6; // dưới ngưỡng này được tính là một lần nhấn

const clamp = (value, min, max) => Math.min(Math.max(value, min), Math.max(min, max));

/** Phần tử cha phải có position: relative, đó là vùng giới hạn kéo thả. */
export default function DraggableCskhFab({ onOpen }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const wasDragged = useRef(false);
  const [position, setPosition] = useState(null); // null: vị trí mặc định theo CSS
  const [dragging, setDragging] = useState(false);

  const snap = (x, y) => {
    const el = ref.current;
    const { clientWidth: width, clientHeight: height } = el.offsetParent;
    const toLeft = x + el.offsetWidth / 2 < width / 2;
    return {
      x: toLeft ? EDGE : width - el.offsetWidth - EDGE,
      y: clamp(y, TOP, height - el.offsetHeight - BOTTOM),
    };
  };

  // Khung đổi kích thước (xoay máy, thu cửa sổ) thì hít lại vào cạnh.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (!drag.current) setPosition((p) => p && snap(p.x, p.y));
    });
    observer.observe(ref.current.offsetParent);
    return () => observer.disconnect();
  }, []);

  const handlePointerDown = (event) => {
    if (event.button !== 0 || drag.current) return;
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const parent = el.offsetParent.getBoundingClientRect();
    el.setPointerCapture(event.pointerId);
    wasDragged.current = false;
    drag.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left - parent.left,
      originY: rect.top - parent.top,
    };
  };

  const handlePointerMove = (event) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    if (!wasDragged.current && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    wasDragged.current = true;
    setDragging(true);
    const el = event.currentTarget;
    const { clientWidth, clientHeight } = el.offsetParent;
    setPosition({
      x: clamp(d.originX + dx, 0, clientWidth - el.offsetWidth),
      y: clamp(d.originY + dy, 0, clientHeight - el.offsetHeight),
    });
  };

  const handlePointerEnd = (event) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (wasDragged.current) setPosition((p) => snap(p.x, p.y));
  };

  const handleClick = (event) => {
    // detail === 0: kích hoạt bằng bàn phím, không liên quan đến lần kéo trước.
    if (wasDragged.current && event.detail !== 0) return;
    onOpen();
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-label="Chăm sóc khách hàng, mở trò chuyện"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onClick={handleClick}
      style={position ? { left: position.x, top: position.y } : undefined}
      className={`absolute z-50 grid size-18 touch-none place-items-center rounded-full bg-transparent select-none ${
        position ? '' : 'right-4 bottom-24'
      } ${dragging ? 'scale-105 cursor-grabbing' : 'cursor-grab transition-[left,top,scale] duration-300 ease-out active:scale-95'}`}
    >
      <CskhRobot className="size-17 -translate-y-0.5 drop-shadow-[0_6px_12px_rgba(8,58,86,0.28)]" />
      <span className="absolute -bottom-0.5 rounded-full bg-brand/90 px-2 text-[10.5px] leading-[17px] font-semibold text-white shadow-xs">
        CSKH
      </span>
    </button>
  );
}
