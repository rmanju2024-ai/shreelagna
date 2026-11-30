export function ChatIcon({ className }: { className?: string }) {
  return (
    <svg className={className ? `chat-icon ${className}` : "chat-icon"} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M7.2 17.4 4.6 19.6c-.55.46-1.4.07-1.4-.64V7.2A2.2 2.2 0 0 1 5.4 5h13.2A2.2 2.2 0 0 1 20.8 7.2v7.6a2.2 2.2 0 0 1-2.2 2.2H7.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M8 10.2h8M8 13.2h5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}
