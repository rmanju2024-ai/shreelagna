/** Short post-login awareness — keep copy tight; full guidance lives in Safety centre. */
export const MEMBER_SAFETY_BRIEF_KEY = "mc-safety-brief-v1";

export const MEMBER_SAFETY_BRIEF = {
  kicker: "Stay safe",
  title: "Quick do’s and don’ts",
  lead: "A profile is only an introduction. Take time before you trust.",
  dos: [
    "Verify carefully — talk, ask family, then trust.",
    "Keep early chats on MarriageConnect.",
    "Block and report money, OTP, or secrecy asks.",
  ],
  donts: [
    "Don’t share mobile, email, or WhatsApp too soon.",
    "Don’t trust photos or stories alone.",
    "Don’t send money, UPI PINs, or private docs.",
  ],
  moreHref: "/app/safety",
  moreLabel: "Safety centre",
} as const;
