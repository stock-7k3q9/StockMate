import React, { useEffect, useRef, useState } from 'react';
import { Flashlight, FlashlightOff, X } from 'lucide-react';

interface ScannerModalProps {
  open: boolean;
  title?: string;
  placeholder?: string;
  currentValue?: string;
  manualDefault?: boolean;
  recentLocations?: string[];
  onResult: (res: { code: string; typed?: boolean; cleared?: boolean }) => void;
  onClose: () => void;
}

interface NativeBarcodeDetector {
  detect: (source: HTMLCanvasElement) => Promise<Array<{ rawValue: string }>>;
}

interface ZXingGlobal {
  BarcodeFormat: Record<string, number>;
  DecodeHintType: { POSSIBLE_FORMATS: number; TRY_HARDER: number };
  MultiFormatReader: new () => {
    decode: (bmp: unknown, hints: Map<number, unknown>) => { getText: () => string } | null;
  };
  BinaryBitmap: new (bin: unknown) => unknown;
  HybridBinarizer: new (src: unknown) => unknown;
  HTMLCanvasElementLuminanceSource: new (canvas: HTMLCanvasElement) => unknown;
}

let zxingPromise: Promise<ZXingGlobal> | null = null;
function loadZXing(): Promise<ZXingGlobal> {
  const w = window as unknown as { ZXing?: ZXingGlobal };
  if (w.ZXing) return Promise.resolve(w.ZXing);
  if (zxingPromise) return zxingPromise;
  zxingPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = '/zxing.min.js';
    s.onload = () => {
      if (w.ZXing) resolve(w.ZXing);
      else reject(new Error('load'));
    };
    s.onerror = () => {
      zxingPromise = null;
      reject(new Error('load'));
    };
    document.head.appendChild(s);
  });
  return zxingPromise;
}

function playScanFeedback() {
  try {
    if (navigator.vibrate) navigator.vibrate(30);
  } catch {
    // ignore
  }
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 1046;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.08);
    setTimeout(() => ctx.close().catch(() => {}), 180);
  } catch {
    // audio feedback optional
  }
}

export const ScannerModal: React.FC<ScannerModalProps> = ({
  open,
  title = 'Point the camera at the barcode',
  placeholder = 'Type barcode or location',
  currentValue = '',
  manualDefault = true,
  recentLocations = [],
  onResult,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const [status, setStatus] = useState('Starting camera...');
  const [cameraFailed, setCameraFailed] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manualText, setManualText] = useState('');
  const [hasTorch, setHasTorch] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const trackRef = useRef<MediaStreamTrack | null>(null);

  useEffect(() => {
    if (!open) return;
    setManualText(currentValue);
    setShowManual(false);
    setCameraFailed(false);
    setHasTorch(false);
    setTorchOn(false);
    setStatus('Starting camera...');

    const prevFocus = document.activeElement as HTMLElement | null;
    setTimeout(() => cancelBtnRef.current?.focus(), 20);

    let cancelled = false;
    let timer = 0;
    let stream: MediaStream | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);

    const fail = (msg: string) => {
      if (cancelled) return;
      setCameraFailed(true);
      setStatus(msg);
      if (manualDefault) {
        setShowManual(true);
        setTimeout(() => {
          manualInputRef.current?.focus();
          manualInputRef.current?.select();
        }, 60);
      }
    };

    const start = async () => {
      if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) {
        fail('Camera access is not available here. Type the code instead.');
        return;
      }

      // Prefer native BarcodeDetector when supported (faster on Android/Chrome), fallback to local ZXing
      let detector: NativeBarcodeDetector | null = null;
      let zxing: ZXingGlobal | null = null;
      let mfr: { decode: (bmp: unknown, hints: Map<number, unknown>) => { getText: () => string } | null } | null = null;
      let hints: Map<number, unknown> | null = null;

      try {
        const w = window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => NativeBarcodeDetector;
        };
        if (w.BarcodeDetector) {
          detector = new w.BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code', 'data_matrix'],
          });
        }
      } catch {
        detector = null;
      }

      if (!detector) {
        try {
          zxing = await loadZXing();
          const F = zxing.BarcodeFormat;
          hints = new Map();
          hints.set(zxing.DecodeHintType.POSSIBLE_FORMATS, [
            F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.ITF, F.QR_CODE, F.DATA_MATRIX,
          ]);
          hints.set(zxing.DecodeHintType.TRY_HARDER, true);
          mfr = new zxing.MultiFormatReader();
        } catch {
          fail('The scanner engine could not load. Connect once online, or type the code.');
          return;
        }
      }

      if (cancelled) return;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') {
          fail('Camera permission is blocked. Enable it in browser settings, or type the code.');
        } else if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') {
          fail('No camera found on this device. Type the code instead.');
        } else {
          fail('Could not start the camera. Type the code instead.');
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play().catch(() => {});
      if (cancelled) return;

      setStatus(title);

      try {
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        const caps = track?.getCapabilities ? (track.getCapabilities() as { torch?: boolean }) : {};
        if (caps.torch) setHasTorch(true);
      } catch {
        // torch unsupported
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const tick = async () => {
        if (cancelled) return;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0 && ctx) {
          // Crop to the central viewfinder band to boost speed and prevent scanning adjacent boxes
          const cropW = Math.round(vw * 0.82);
          const cropH = Math.round(Math.min(vh * 0.44, cropW / 2.0));
          const sx = Math.round((vw - cropW) / 2);
          const sy = Math.round((vh - cropH) / 2);
          const scale = Math.min(1, 960 / cropW);
          canvas.width = Math.round(cropW * scale);
          canvas.height = Math.round(cropH * scale);
          ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

          try {
            if (detector) {
              const found = await detector.detect(canvas);
              if (found && found.length > 0 && found[0].rawValue && !cancelled) {
                playScanFeedback();
                onResultRef.current({ code: found[0].rawValue.trim() });
                return;
              }
            } else if (zxing && mfr && hints) {
              const bmp = new zxing.BinaryBitmap(
                new zxing.HybridBinarizer(new zxing.HTMLCanvasElementLuminanceSource(canvas))
              );
              const res = mfr.decode(bmp, hints);
              if (res && !cancelled) {
                playScanFeedback();
                onResultRef.current({ code: String(res.getText()).trim() });
                return;
              }
            }
          } catch {
            // no barcode in frame yet
          }
        }
        timer = window.setTimeout(tick, detector ? 100 : 120);
      };

      timer = window.setTimeout(tick, 120);
    };

    start();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      trackRef.current = null;
      prevFocus?.focus?.();
    };
  }, [open, title, currentValue, manualDefault, onClose]);

  const toggleTorch = async () => {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setTorchOn(next);
    } catch {
      // ignore if browser rejects constraint
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualText.trim();
    if (!cleaned) return;
    onResult({ code: cleaned.toUpperCase(), typed: true });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Scan a barcode"
    >
      <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-cover" />

      {/* Top controls */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pb-6 pt-3 safe-top bg-gradient-to-b from-black/75 to-transparent">
        <button
          ref={cancelBtnRef}
          type="button"
          onClick={onClose}
          className="min-h-[46px] px-4 rounded-xl bg-white/20 backdrop-blur-md text-white font-semibold text-sm flex items-center gap-1.5 hover:bg-white/30 active:opacity-80 whitespace-nowrap"
        >
          <X className="w-4 h-4" />
          Cancel
        </button>

        {hasTorch && !cameraFailed && (
          <button
            type="button"
            onClick={toggleTorch}
            className="min-h-[46px] px-4 rounded-xl bg-white/20 backdrop-blur-md text-white font-semibold text-sm flex items-center gap-1.5 hover:bg-white/30 active:opacity-80 whitespace-nowrap"
          >
            {torchOn ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
            {torchOn ? 'Light off' : 'Light'}
          </button>
        )}
      </div>

      {/* Viewfinder overlay with precision corner brackets */}
      {!cameraFailed && (
        <div className="relative z-10 flex-1 flex items-center justify-center pointer-events-none px-6">
          <div
            className="relative w-full max-w-[500px] rounded-3xl overflow-hidden"
            style={{
              aspectRatio: '2.2 / 1',
              boxShadow: '0 0 0 100vmax rgba(0,0,0,0.56)',
            }}
          >
            {/* Corner reticle brackets */}
            <span className="absolute top-0 left-0 w-9 h-9 border-t-4 border-l-4 border-white rounded-tl-3xl" />
            <span className="absolute top-0 right-0 w-9 h-9 border-t-4 border-r-4 border-white rounded-tr-3xl" />
            <span className="absolute bottom-0 left-0 w-9 h-9 border-b-4 border-l-4 border-white rounded-bl-3xl" />
            <span className="absolute bottom-0 right-0 w-9 h-9 border-b-4 border-r-4 border-white rounded-br-3xl" />
            {/* Subtle animated laser scan line */}
            <div className="absolute inset-x-6 top-1/2 h-[2px] -mt-px rounded-full bg-white/85 shadow-[0_0_12px_rgba(255,255,255,0.8)] anim-scanline" />
          </div>
        </div>
      )}

      {/* Bottom manual entry & message */}
      <div className="relative z-10 px-5 pt-6 pb-5 safe-bottom bg-gradient-to-t from-black/85 via-black/70 to-transparent text-center">
        <p className="text-sm font-medium text-white/95 mb-3 max-w-md mx-auto" role="status">
          {status}
        </p>

        {recentLocations.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5 max-w-md mx-auto">
            {recentLocations.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => onResult({ code: loc, typed: true })}
                className="min-h-[34px] px-3 rounded-lg bg-white/15 backdrop-blur-md text-white font-num font-semibold text-xs hover:bg-white/25 active:opacity-80 whitespace-nowrap"
              >
                {loc}
              </button>
            ))}
          </div>
        )}

        {!showManual ? (
          <button
            type="button"
            onClick={() => {
              setShowManual(true);
              setTimeout(() => {
                manualInputRef.current?.focus();
                manualInputRef.current?.select();
              }, 40);
            }}
            className="min-h-[46px] px-5 rounded-xl bg-white/20 backdrop-blur-md text-white font-semibold text-sm hover:bg-white/30 active:opacity-80"
          >
            Type it instead
          </button>
        ) : (
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2 max-w-md mx-auto">
            <input
              ref={manualInputRef}
              type="text"
              value={manualText}
              onChange={(e) => setManualText(e.target.value)}
              placeholder={placeholder}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={40}
              className="flex-1 min-w-0 h-12 rounded-xl bg-white text-slate-900 px-3.5 font-semibold text-base font-num uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="h-12 px-4 rounded-xl bg-white text-slate-900 font-semibold text-sm whitespace-nowrap shrink-0 active:opacity-80"
            >
              Use
            </button>
            {currentValue && (
              <button
                type="button"
                onClick={() => onResult({ code: '', cleared: true })}
                className="h-12 px-3 rounded-xl bg-white/20 text-white font-semibold text-sm whitespace-nowrap shrink-0 active:opacity-80"
              >
                Clear
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
