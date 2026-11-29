export default function StartupScreen() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="טוען את הספרייה"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-surface"
    >
      <img
        src="./icon.svg?v=20261012-goldbook"
        alt=""
        width={128}
        height={128}
        className="h-32 w-32 object-contain"
        style={{ opacity: 0.7 }}
      />
      <span className="sr-only">טוען את הספרייה...</span>
    </div>
  );
}
