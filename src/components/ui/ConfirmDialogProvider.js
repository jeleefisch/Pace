"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const ConfirmDialogContext = createContext(null);

export function ConfirmDialogProvider({ children }) {
  const dialog = useRef(null);
  const resolveRequest = useRef(null);
  const [request, setRequest] = useState(null);

  const confirm = useCallback((options) => new Promise((resolve) => {
    if (resolveRequest.current) {
      resolve(false);
      return;
    }
    resolveRequest.current = resolve;
    setRequest({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel ?? "Continue",
      destructive: options.destructive !== false,
    });
  }), []);

  const settle = useCallback((confirmed) => {
    const resolve = resolveRequest.current;
    resolveRequest.current = null;
    setRequest(null);
    if (dialog.current?.open) dialog.current.close();
    resolve?.(confirmed);
  }, []);

  useEffect(() => {
    if (request && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [request]);

  useEffect(() => () => {
    resolveRequest.current?.(false);
    resolveRequest.current = null;
  }, []);

  return <ConfirmDialogContext.Provider value={confirm}>
    {children}
    <dialog
      ref={dialog}
      data-pace-dialog=""
      aria-labelledby="pace-confirm-title"
      onClose={() => {
        const resolve = resolveRequest.current;
        resolveRequest.current = null;
        setRequest(null);
        resolve?.(false);
      }}
      className="fixed inset-0 m-auto max-h-[min(90dvh,28rem)] w-[calc(100%-2rem)] max-w-md rounded-panel border border-line bg-surface p-0 text-ink shadow-panel backdrop:bg-ink/50"
    >
      {request && <div className="p-5 sm:p-6">
        <h2 id="pace-confirm-title" className="font-display text-2xl font-medium">{request.title}</h2>
        <p className="mt-3 text-sm leading-6 text-muted">{request.message}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={() => settle(false)} className="min-h-11 rounded-full border border-line px-5 text-sm font-bold hover:bg-tint">Cancel</button>
          <button type="button" onClick={() => settle(true)} className={`min-h-11 rounded-full px-5 text-sm font-bold text-white ${request.destructive ? "bg-red-700 hover:bg-red-800" : "bg-accent hover:bg-purple-deep"}`}>{request.confirmLabel}</button>
        </div>
      </div>}
    </dialog>
  </ConfirmDialogContext.Provider>;
}

export function useConfirmDialog() {
  const confirm = useContext(ConfirmDialogContext);
  if (!confirm) throw new Error("useConfirmDialog must be used within ConfirmDialogProvider");
  return confirm;
}
