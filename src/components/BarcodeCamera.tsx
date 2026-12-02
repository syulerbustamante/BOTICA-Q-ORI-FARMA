import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { IScannerControls } from '@zxing/browser';

interface BarcodeCameraProps {
  onScan: (code: string) => void;
  onClose: () => void;
}

export function BarcodeCamera({ onScan, onClose }: BarcodeCameraProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState('Abriendo cámara…');
  const reportCode = useEffectEvent(onScan);

  useEffect(() => {
    const modal = dialog.current!;
    const video = preview.current!;
    modal.showModal();
    let running = true;
    let stream: MediaStream | undefined;
    let controls: IScannerControls | undefined;
    const stop = () => {
      running = false;
      controls?.stop();
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Abre la aplicación mediante HTTPS para usar la cámara.');
        return;
      }
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (!running) return;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
        if (!running) {
          stop();
          return;
        }
        video.srcObject = stream;
        setStatus('Coloca el código de barras frente a la cámara.');
        controls = await new BrowserMultiFormatReader().decodeFromVideoElement(video, (result, _, scanner) => {
          if (!running || !result) return;
          controls = scanner;
          stop();
          reportCode(result.getText());
        });
        if (!running) stop();
      } catch (error) {
        if (!running) return;
        stop();
        setStatus(error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Permite el acceso a la cámara y vuelve a abrir el escáner.'
          : 'No se pudo abrir la cámara. Comprueba que esté conectada y disponible.');
      }
    }

    void start();
    return () => {
      stop();
      modal.close();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="barcode-camera-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-xl backdrop:bg-slate-900/60"
    >
      <h2 id="barcode-camera-title" className="text-lg font-bold text-slate-900">Escanear código de barras</h2>
      <p role="status" className="my-2 text-sm text-slate-600">{status}</p>
      <video ref={preview} autoPlay playsInline muted className="aspect-video w-full rounded-xl bg-slate-900 object-contain" />
      <button type="button" onClick={onClose} className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">
        Cerrar cámara
      </button>
    </dialog>
  );
}
