'use client';

import {createContext, useCallback, useContext, useRef, useState} from 'react';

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
      const timer = setTimeout(() => dismiss(id), 8000);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  const toast = useCallback(
    (message, {error = false} = {}) => {
      const id = ++idRef.current;
      setToasts(prev => [...prev, {id, message, error}].slice(-3));
      scheduleDismiss(id);
    },
    [scheduleDismiss]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div id="toasts" className="toast-region" aria-label="Notifications">
        {toasts.map(item => (
          <div
            key={item.id}
            className="toast"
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
            <p>{item.message}</p>
            <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(item.id)}>
              <img className="icon" src="/assets/icons/x.svg" alt="" aria-hidden="true" width={20} height={20} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
