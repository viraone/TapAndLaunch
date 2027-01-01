"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function HandwritingPad({
  onDone,
  onClose,
}: {
  onDone: (image: Blob) => void;
  onClose: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  const fillWhite = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }, []);

  useEffect(() => {
    fillWhite();
  }, [fillWhite]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvasRef.current!.getContext("2d")!;
    const { x, y } = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current!.getContext("2d")!;
    const { x, y } = getPoint(e);
    ctx.strokeStyle = "black";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineTo(x, y);
    ctx.stroke();
    if (!hasDrawn) setHasDrawn(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    fillWhite();
    setHasDrawn(false);
  };

  const handleTranslate = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) onDone(blob);
    }, "image/png");
  };

  return (
    <div className="flex flex-col gap-3 bg-white p-4 text-gray-900">
      <canvas
        ref={canvasRef}
        width={700}
        height={500}
        className="w-full touch-none rounded border bg-white"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
      />
      <div className="flex gap-2">
        <button
          type="button"
          className="min-h-11 flex-1 rounded border px-4 text-gray-900"
          onClick={onClose}
        >
          Cancel
        </button>
        <button
          type="button"
          className="min-h-11 flex-1 rounded border px-4 text-gray-900"
          onClick={handleClear}
        >
          Clear
        </button>
        <button
          type="button"
          className="min-h-11 flex-1 rounded bg-[#3b78e7] px-4 text-white disabled:opacity-50"
          disabled={!hasDrawn}
          onClick={handleTranslate}
        >
          Translate
        </button>
      </div>
    </div>
  );
}
