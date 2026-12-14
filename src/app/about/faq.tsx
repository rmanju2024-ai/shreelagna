import Link from "next/link";
import { EVIDENCE_MAX_BYTES, EVIDENCE_MAX_FILES } from "@/lib/verification/evidence-rules";

type Answer = {
  q: string;
  a: string;
  link?: { href: string; label: string };
};

const topics: { title: string; answers: Answer[] }[] = [
  {
    title: "Getting your profile live",
    answers: [
      {
        q: "Can I create a profile for someone in my family?",
        a: "Yes, with their permission. Brides must be 18 or older; groom profiles must be 21 or older. Other members can see the relationship you selected, such as Self or Parent. One Google account can manage up to three profiles; switch between them on Home.",
        link: { href: "/app", label: "Go to Home" },
      },
      {
        q: "When will my profile appear in Discover?",
        a: "Complete the required fields and add a profile photo. Our team usually reviews completed profiles within two to three days. Check Home for anything you still need to do. Once the profile is Live, it can appear in Discover.",
      },
      {
        q: "Do I need WhatsApp to sign in?",
        a: "No. Sign in with a Google account. WhatsApp is used to send a code to confirm your mobile; the code is not sent by SMS. If you cannot receive it, contact Help.",
        link: { href: "?tab=help", label: "Get help with mobile confirmation" },
      },
    ],
  },
  {
    title: "Finding and connecting with matches",
    answers: [
      {
        q: "How do I find more relevant profiles?",
        a: "Start with Smart picks, or use Advanced filter to narrow your search by age, location, community and more. If you see few results, try widening one filter at a time. Smart picks are suggestions, not a sign of mutual interest.",
        link: { href: "/browse", label: "Open Discover" },
      },
      {
        q: "How do interests, chat and Shortlist work?",
        a: "Send an interest to introduce yourself. With an active plan, you can chat while the interest is pending. Give the other person time to reply. Shortlist saves a profile for later and notifies the other member.",
        link: { href: "/app/interests", label: "See your interests" },
      },
      {
        q: "Why are some photos or contact details hidden?",
        a: "Members can limit photos and profile details until an interest is accepted. Contact sharing has a separate setting, so a mobile number or email can remain private even after acceptance.",
        link: { href: "/app/settings", label: "Manage privacy controls" },
      },
    ],
  },
  {
    title: "Membership and profile limits",
    answers: [
      {
        q: "When does the welcome gift start, and how do I request a plan?",
        a: "The welcome gift starts when you create a profile and normally lasts 61 days. An active paid plan replaces it. Choose a plan under Membership to send a request; our team follows up. You do not pay when you submit the request.",
        link: { href: "/app/plans", label: "View membership plans" },
      },
      {
        q: "What counts towards my profile limit?",
        a: "Sending an interest or opening contact details counts towards your limit. A profile counts only once per plan, even if you do both. Browsing alone does not count. Check Membership for your usage.",
      },
      {
        q: "What can I do after my plan ends?",
        a: "You can still search, open short profiles and respond to interests you received, but you cannot send a new interest. Accepted chats can stay open after expiry.",
      },
    ],
  },
  {
    title: "Safety, verification and support",
    answers: [
      {
        q: "What does the verification badge mean, and can I ask for another review?",
        a: "The optional identity check confirms name, age and date of birth; it is not a background check. Use Verification to upload ID, appeal a rejection or request a new check after approval. Only one review can be open at a time, and you can withdraw it there.",
        link: { href: "/app/verification", label: "Open Verification" },
      },
      {
        q: "What if my verification document will not upload?",
        a: `Try a smaller PDF or JPG and check your connection. Each request accepts up to ${EVIDENCE_MAX_FILES} files, each no larger than ${EVIDENCE_MAX_BYTES / (1024 * 1024)} MB. If you ask Help for assistance, share the error message, not your document.`,
      },
      {
        q: "What if someone makes me feel unsafe?",
        a: "Use Block or Report on their profile. Block to stop contact through the app; report suspicious or abusive behaviour so our team can review it. For immediate danger in India, call 112.",
        link: { href: "/app/safety", label: "Open the Safety centre" },
      },
      {
        q: "How do I pause, mark a marriage or delete my profile?",
        a: "To take a break without deleting your profile, use Pause in Privacy controls. Marriage fixed removes your profile from Discover but keeps it on your account. Delete permanently removes the profile and cannot be undone.",
        link: { href: "/app/settings/closing", label: "Go to This profile" },
      },
    ],
  },
];

export function FaqList({
  showSupportLinks = true,
  basePath = "/about",
}: {
  showSupportLinks?: boolean;
  basePath?: string;
}) {
  return (
    <section className="faq-block" id="faq" aria-labelledby="faq-title">
      <h2 id="faq-title">FAQs</h2>
      <aside className="faq-safety">
        <p><strong>A quick safety reminder.</strong> Never send money to a match or share OTPs, UPI PINs, passwords or bank details. Upload identity documents only through Verification.</p>
        <Link href="/community-rules">Read the Community Rules</Link>
      </aside>
      {topics.map(({ title, answers }) => (
        <section key={title} className="faq-topic" aria-label={title}>
          <h3>{title}</h3>
          <div className="faq-list">
            {answers.map(({ q, a, link }) => (
              <details key={q} className="faq-item">
                <summary>{q}</summary>
                <p>{a}{link ? <> <Link href={link.href}>{link.label}</Link></> : null}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      {showSupportLinks ? (
        <p className="faq-footer">
          Something else? <Link href={`${basePath}?tab=help`} scroll={false}>Contact Help</Link> or follow up under{" "}
          <Link href={`${basePath}?tab=requests`} scroll={false}>Your requests</Link>.
        </p>
      ) : null}
    </section>
  );
}
