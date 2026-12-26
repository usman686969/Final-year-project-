import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IoCheckmarkCircle, IoAlertCircle, IoInformationCircle, IoClose, IoWarningOutline } from "react-icons/io5";

/**
 * App-wide feedback UI, replacing the browser's grey alert()/confirm() boxes:
 *
 *   const { toast, confirm } = useUI();
 *   toast.success("Application shortlisted");
 *   toast.error("Couldn't save");
 *   if (await confirm({ title: "Delete job?", message: "...", confirmLabel: "Delete", danger: true })) { ... }
 */
const UIContext = createContext(null);

const TOAST_ICONS = { success: IoCheckmarkCircle, error: IoAlertCircle, info: IoInformationCircle };
const TOAST_MS = 4000;

const ConfirmDialog = ({ options, onResult }) => {
  const confirmRef = useRef(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") onResult(false);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onResult]);

  const { title = "Are you sure?", message, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false } = options;

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onResult(false)}>
      <div className="confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
        <div className={`confirm-icon${danger ? " danger" : ""}`} aria-hidden="true">
          {danger ? <IoWarningOutline size={22} /> : <IoInformationCircle size={22} />}
        </div>
        <h3 id="confirm-title">{title}</h3>
        {message && <p id="confirm-msg">{message}</p>}
        <div className="confirm-actions">
          <button type="button" className="btn btn-outline" onClick={() => onResult(false)}>{cancelLabel}</button>
          <button
            type="button"
            ref={confirmRef}
            className={`btn ${danger ? "btn-danger-solid" : "btn-primary"}`}
            onClick={() => onResult(true)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const UIProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null); // { options, resolve }
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const show = useCallback(
    (type, message) => {
      if (!message) return;
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-3), { id, type, message }]);
      setTimeout(() => dismiss(id), type === "error" ? TOAST_MS + 2000 : TOAST_MS);
    },
    [dismiss]
  );

  const toastRef = useRef(null);
  if (!toastRef.current) {
    toastRef.current = {
      success: (m) => show("success", m),
      error: (m) => show("error", m),
      info: (m) => show("info", m),
    };
  }

  const dialogRef = useRef(null);

  const confirm = useCallback(
    (options = {}) =>
      new Promise((resolve) => {
        dialogRef.current?.resolve(false); // a newer dialog replaces an open one
        dialogRef.current = { options, resolve };
        setDialog(dialogRef.current);
      }),
    []
  );

  const closeDialog = useCallback((result) => {
    dialogRef.current?.resolve(result);
    dialogRef.current = null;
    setDialog(null);
  }, []);

  return (
    <UIContext.Provider value={{ toast: toastRef.current, confirm }}>
      {children}

      {createPortal(
        <div className="toast-stack" aria-live="polite" aria-atomic="false">
          {toasts.map((t) => {
            const Icon = TOAST_ICONS[t.type];
            return (
              <div key={t.id} className={`toast toast-${t.type}`} role={t.type === "error" ? "alert" : "status"}>
                <Icon size={20} className="toast-icon" aria-hidden="true" />
                <span className="toast-msg">{t.message}</span>
                <button type="button" className="toast-close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
                  <IoClose size={16} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body
      )}

      {dialog && <ConfirmDialog options={dialog.options} onResult={closeDialog} />}
    </UIContext.Provider>
  );
};

export const useUI = () => useContext(UIContext);
