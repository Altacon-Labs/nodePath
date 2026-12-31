'use client';

import {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';

const ToastContext = createContext(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({children}) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const idRef = useRef(0);

  const dismiss = useCallback(id => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts(prev => prev.filter(item => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    id => {
      const existing = timersRef.current.get(id);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => dismiss(id), 5500);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  const toast = useCallback(
    (message, {error = false} = {}) => {
      if (!message) return;
      const id = ++idRef.current;
      setToasts(prev => [...prev, {id, message: String(message), error}].slice(-3));
      scheduleDismiss(id);
    },
    [scheduleDismiss]
  );

  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === 'Escape' && toasts.length) {
        dismiss(toasts[toasts.length - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toasts, dismiss]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current.values()) clearTimeout(timer);
      timersRef.current.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div id="toasts" className="toast-region" aria-live="polite" aria-label="Notifications">
        {toasts.map(item => (
          <div
            key={item.id}
            className={`toast ${item.error ? 'toast--error' : 'toast--success'}`}
            role={item.error ? 'alert' : 'status'}
            onMouseEnter={() => {
              const timer = timersRef.current.get(item.id);
              if (timer) clearTimeout(timer);
            }}
            onMouseLeave={() => scheduleDismiss(item.id)}
            onFocus={() => {
              const timer = timersRef.current.get(item.id);
              if (timer) clearTimeout(timer);
            }}
            onBlur={() => scheduleDismiss(item.id)}
          >
            <span className="toast-indicator" aria-hidden="true" />
            <p>{item.message}</p>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(item.id)}>
              <img className="icon" src="/assets/icons/x.svg" alt="" aria-hidden="true" width={16} height={16} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
