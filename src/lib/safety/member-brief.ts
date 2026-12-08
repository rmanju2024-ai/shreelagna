/** Short post-login awareness — keep copy tight; full guidance lives in Safety centre. */
export const MEMBER_SAFETY_BRIEF_KEY = "mc-safety-brief-v1";

export const MEMBER_SAFETY_BRIEF = {
  kicker: "Stay safe",
  title: "Quick do’s and don’ts",
  lead: "A profile is only an introduction. Take time before you trust someone.",
  dos: [
    "Verify carefully — talk, ask questions, and involve family before you trust.",
    "Keep early chats on MarriageConnect until you feel comfortable.",
    "Block and report anyone who asks for money, OTPs, or secrecy.",
  ],
  donts: [
    "Don’t share your mobile number, email, or WhatsApp too soon.",
    "Don’t trust a profile photo or story alone — investigate first.",
    "Don’t send money, UPI PINs, passwords, or private documents.",
  ],
  moreHref: "/app/safety",
  moreLabel: "Safety centre",
} as const;
