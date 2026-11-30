export function ChatIcon({ className }: { className?: string }) {
  return (
    <svg className={className ? `chat-icon ${className}` : "chat-icon"} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M6.2 5.8h11.6a2 2 0 0 1 2 2v6.2a2 2 0 0 1-2 2H11l-3.4 2.7v-2.7H6.2a2 2 0 0 1-2-2V7.8a2 2 0 0 1 2-2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M8 9.6h8M8 12.5h5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
