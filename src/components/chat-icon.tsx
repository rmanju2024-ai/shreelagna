export function ChatIcon({ className }: { className?: string }) {
  return (
    <svg className={className ? `chat-icon ${className}` : "chat-icon"} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v6A2.5 2.5 0 0 1 16.5 15H12l-3.2 2.6c-.7.55-1.8.05-1.8-.8V15H7.5A2.5 2.5 0 0 1 5 12.5v-6Z"
      />
    </svg>
  );
}
