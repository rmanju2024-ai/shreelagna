import Link from "next/link";
import { GoogleSignIn } from "@/app/login/google-button";
import { pageInner } from "@/components/site-chrome";
import {
  guestPreviewActive,
  loadGuestPreviewCards,
  parseGuestPreviewQuery,
  type GuestPreviewCard,
  type GuestPreviewQuery,
} from "@/lib/match/guest-preview";
import { INDIAN_STATES } from "@/lib/profile/options";

/** Static list — avoids a faith-catalog DB round-trip on every guest homepage load. */
const GUEST_RELIGIONS = ["Hindu", "Muslim", "Christian", "Sikh", "Jain", "Buddhist", "Parsi", "Jewish", "Other"];

export function GuestCard({ card }: { card: GuestPreviewCard }) {
  const place = [card.city, card.state].filter(Boolean).join(", ");
  const facts = [card.age != null ? `${card.age} yrs` : null, place].filter(Boolean).join(" · ");
  const tags = [card.religion, card.community].filter(Boolean) as string[];
  return (
    <article className="home-guest-card">
      <div className="home-guest-card-inner">
        <div className={`home-guest-photo${card.photoHidden || !card.photoUrl ? " is-held" : ""}`}>
          {card.photoUrl && !card.photoHidden ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.photoUrl} alt="" />
          ) : (
            <span aria-hidden="true">Photo locked</span>
          )}
        </div>
        <div className="home-guest-body">
          <div className="home-guest-identity">
            <p className="home-guest-name">{card.name}</p>
            <p className="home-guest-kind">{card.kindLabel}</p>
            {facts ? <p className="home-guest-facts">{facts}</p> : null}
          </div>
          {tags.length ? (
            <ul className="home-guest-tags">
              {tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          ) : null}
          <p className="home-guest-lock-note">Full story unlocks after a free sign-in</p>
          <div className="home-guest-foot">
            <Link className="home-guest-unlock" href={`/login?next=${encodeURIComponent(`/browse/${card.id}`)}`}>
              Meet {card.name} →
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

function SearchForm({
  query,
  religions,
}: {
  query: GuestPreviewQuery;
  religions: string[];
}) {
  return (
    <form className="home-guest-form" method="get" action="/#quick-search">
      <p className="browse-kicker">Quick search</p>
      <h2 className="font-[family-name:var(--font-display)]">Peek at matches</h2>
      <p className="home-guest-lead">
        Real members are already here. Take a quick look — hundreds more profiles are waiting inside.
      </p>
      <div className="home-guest-fields">
        <label>
          Looking for
          <select name="looking" defaultValue={query.looking ?? ""} required>
            <option value="">Choose</option>
            <option value="vadhu">Bride</option>
            <option value="vara">Groom</option>
          </select>
        </label>
        <label>
          Age from
          <input
            type="number"
            name="age_min"
            min={18}
            max={80}
            inputMode="numeric"
            defaultValue={query.ageMin ?? ""}
            placeholder="21"
          />
        </label>
        <label>
          Age to
          <input
            type="number"
            name="age_max"
            min={18}
            max={80}
            inputMode="numeric"
            defaultValue={query.ageMax ?? ""}
            placeholder="35"
          />
        </label>
        <label>
          State
          <select name="state" defaultValue={query.state ?? ""}>
            <option value="">Any state</option>
            {INDIAN_STATES.map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
        </label>
        <label>
          City
          <input name="city" defaultValue={query.city ?? ""} placeholder="Any city" autoComplete="address-level2" />
        </label>
        <label>
          Religion
          <select name="religion" defaultValue={query.religion ?? ""}>
            <option value="">Any religion</option>
            {religions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <button type="submit" className="home-guest-submit">
        Show locked previews
      </button>
    </form>
  );
}

export async function HomeGuestSearch({
  params,
}: {
  params: Record<string, string | string[] | undefined>;
}) {
  const query = parseGuestPreviewQuery(params);
  const searched = guestPreviewActive(query);
  const cards = searched ? await loadGuestPreviewCards(query) : [];
  const religions = GUEST_RELIGIONS;

  return (
    <section id="quick-search" className="home-guest-search home-defer">
      <div className={pageInner}>
        <SearchForm query={query} religions={religions} />
        {searched ? (
          <div className="home-guest-results">
            {cards.length ? (
              <>
                <ul className="home-guest-grid">
                  {cards.map((card) => (
                    <li key={card.id}>
                      <GuestCard card={card} />
                    </li>
                  ))}
                </ul>
                <div className="home-guest-cta">
                  <p className="home-guest-cta-kicker">Only a glimpse</p>
                  <h3 className="home-guest-cta-title">Many more profiles are waiting for you inside</h3>
                  <p>
                    Photos, family details, kundali and chat stay with members. Sign in free — your match may already be here.
                  </p>
                  <GoogleSignIn label="Sign in free & explore more" tone="ivory" mark="google" />
                </div>
              </>
            ) : (
              <div className="home-guest-empty">
                <p className="home-guest-cta-kicker">Keep looking</p>
                <h3 className="home-guest-cta-title">Fresh matches are joining every day</h3>
                <p>Widen age or state — or sign in free to browse the full Discover feed waiting inside.</p>
                <GoogleSignIn label="Sign in free & explore more" mark="google" />
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
