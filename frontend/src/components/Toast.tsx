export interface ToastMessage {
  id: number;
  type: "success" | "error";
  text: string;
}

export function ToastStack({ items }: { items: ToastMessage[] }) {
  if (items.length === 0) return null;
  return (
    <div className="toast-stack" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
