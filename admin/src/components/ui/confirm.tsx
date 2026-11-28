"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

type ConfirmOptions = {
  title: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
};

type ConfirmRequest = ConfirmOptions & { resolve: (confirmed: boolean) => void };

const ConfirmContext = createContext<((options: ConfirmOptions) => Promise<boolean>) | null>(null);

/** 返回一个异步确认函数，用来替代 window.confirm：`if (!(await confirm({ title }))) return;` */
export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error("useConfirm must be used within <ConfirmProvider>");
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ ...options, resolve })),
    [],
  );

  useEffect(() => {
    if (request) dialogRef.current?.showModal();
  }, [request]);

  function close(confirmed: boolean) {
    request?.resolve(confirmed);
    setRequest(null);
    dialogRef.current?.close();
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <dialog
        aria-labelledby="confirm-dialog-title"
        className="confirm-dialog"
        onCancel={(event) => {
          event.preventDefault();
          close(false);
        }}
        ref={dialogRef}
      >
        {request && (
          <div className="flex flex-col gap-5 p-6">
            <div className="space-y-2">
              <h2 className="font-lab-display text-lg font-bold text-[var(--text-strong)]" id="confirm-dialog-title">
                {request.title}
              </h2>
              {request.description && <p className="text-sm text-[var(--muted)]">{request.description}</p>}
            </div>
            <div className="flex justify-end gap-2">
              <Button onClick={() => close(false)} variant="secondary">
                取消
              </Button>
              <Button autoFocus onClick={() => close(true)} variant={request.danger ? "danger" : "primary"}>
                {request.confirmLabel ?? "确定"}
              </Button>
            </div>
          </div>
        )}
      </dialog>
    </ConfirmContext.Provider>
  );
}
