import { useEffect, useRef, useState } from 'react';

type SignaturePadProps = {
  value?: string;
  onChange: (dataUrl: string) => void;
  height?: number;
  disabled?: boolean;
};

export default function SignaturePad({ value = '', onChange, height = 180, disabled = false }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const loadedValueRef = useRef('');
  const [hasSignature, setHasSignature] = useState(Boolean(value));

  function getCanvasPoint(evt: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return { x: evt.clientX - rect.left, y: evt.clientY - rect.top };
  }

  function context() {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
    return ctx;
  }

  function emit() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    loadedValueRef.current = dataUrl;
    setHasSignature(true);
    onChange(dataUrl);
  }

  function clearCanvas(notify = true) {
    const canvas = canvasRef.current;
    const ctx = context();
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    loadedValueRef.current = '';
    setHasSignature(false);
    if (notify) onChange('');
  }

  function resizeCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(320, Math.floor(rect.width));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
  }

  function loadSignature(dataUrl: string) {
    resizeCanvas();
    const canvas = canvasRef.current;
    const ctx = context();
    if (!canvas || !ctx || !dataUrl?.startsWith('data:image')) {
      clearCanvas(false);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, rect.width, height);
      const pad = 10;
      const availableW = Math.max(1, rect.width - pad * 2);
      const availableH = Math.max(1, height - pad * 2);
      const scale = Math.min(availableW / img.width, availableH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      ctx.drawImage(img, (rect.width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
      setHasSignature(true);
    };
    img.src = dataUrl;
  }

  useEffect(() => {
    resizeCanvas();
    if (value?.startsWith('data:image')) loadSignature(value);
    const onResize = () => loadSignature(loadedValueRef.current || value || '');
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (value === loadedValueRef.current) return;
    loadedValueRef.current = value || '';
    if (value?.startsWith('data:image')) loadSignature(value);
    if (!value) clearCanvas(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function start(evt: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    evt.preventDefault();
    const canvas = canvasRef.current;
    const ctx = context();
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(evt.pointerId);
    drawingRef.current = true;
    const { x, y } = getCanvasPoint(evt);
    ctx.beginPath();
    ctx.moveTo(x, y);
  }

  function move(evt: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current || disabled) return;
    evt.preventDefault();
    const ctx = context();
    if (!ctx) return;
    const { x, y } = getCanvasPoint(evt);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function end(evt: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    evt.preventDefault();
    drawingRef.current = false;
    emit();
  }

  return <div className="rounded-2xl border border-slate-200 bg-white p-3">
    <canvas
      ref={canvasRef}
      className="block w-full rounded-xl border border-dashed border-slate-300 bg-white shadow-inner"
      style={{ touchAction: 'none', cursor: disabled ? 'not-allowed' : 'crosshair' }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      aria-label="Certifying officer signature pad"
    />
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs font-bold text-slate-500">Sign above with mouse, stylus/pen, touchpad, or finger.</p>
      <button type="button" disabled={disabled || !hasSignature} onClick={() => clearCanvas()} className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-black text-slate-700 disabled:opacity-40">Clear Signature</button>
    </div>
  </div>;
}
