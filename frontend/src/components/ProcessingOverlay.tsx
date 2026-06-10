import { useEffect, useMemo, useRef, useState } from 'react';

type ProcessingDetail = {
  message?: string;
};

const DEFAULT_MESSAGE = 'Processing your request...';

export default function ProcessingOverlay() {
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState(DEFAULT_MESSAGE);
  const fallbackTimer = useRef<number | null>(null);

  const visible = count > 0;

  useEffect(() => {
    const start = (event: Event) => {
      const detail = (event as CustomEvent<ProcessingDetail>).detail || {};
      setMessage(detail.message || DEFAULT_MESSAGE);
      setCount((current) => current + 1);

      if (fallbackTimer.current) window.clearTimeout(fallbackTimer.current);
      fallbackTimer.current = window.setTimeout(() => {
        setCount(0);
        setMessage(DEFAULT_MESSAGE);
      }, 45000);
    };

    const stop = () => {
      setCount((current) => Math.max(0, current - 1));
    };

    const forceStop = () => {
      setCount(0);
      setMessage(DEFAULT_MESSAGE);
    };

    const submitFallback = (event: Event) => {
      const form = event.target as HTMLFormElement;
      if (!form || form.dataset.skipProcessing === 'true' || !form.dataset.processingMessage) return;
      if (form.checkValidity && !form.checkValidity()) return;
      window.dispatchEvent(new CustomEvent('naf:processing-start', { detail: { message: form.dataset.processingMessage || DEFAULT_MESSAGE } }));
    };

    window.addEventListener('naf:processing-start', start as EventListener);
    window.addEventListener('naf:processing-stop', stop as EventListener);
    window.addEventListener('naf:processing-reset', forceStop as EventListener);
    document.addEventListener('submit', submitFallback, true);
    window.addEventListener('pageshow', forceStop);

    return () => {
      window.removeEventListener('naf:processing-start', start as EventListener);
      window.removeEventListener('naf:processing-stop', stop as EventListener);
      window.removeEventListener('naf:processing-reset', forceStop as EventListener);
      document.removeEventListener('submit', submitFallback, true);
      window.removeEventListener('pageshow', forceStop);
      if (fallbackTimer.current) window.clearTimeout(fallbackTimer.current);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('processing-active', visible);
    if (!visible) {
      setMessage(DEFAULT_MESSAGE);
      if (fallbackTimer.current) {
        window.clearTimeout(fallbackTimer.current);
        fallbackTimer.current = null;
      }
    }
  }, [visible]);

  const displayMessage = useMemo(() => message || DEFAULT_MESSAGE, [message]);

  if (!visible) return null;

  return (
    <div className="processing-overlay" role="alert" aria-live="assertive" aria-busy="true">
      <div className="processing-card">
        <div className="processing-spinner" aria-hidden="true" />
        <div>
          <p className="processing-title">Please wait</p>
          <p className="processing-message">{displayMessage}</p>
        </div>
      </div>
    </div>
  );
}
