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
import { loadFaithCatalog } from "@/lib/profile/load-form-lists";

const LOCKED_LINES = ["Education & work", "Family details", "Kundali & birth", "Contact & chat"];

function GuestCard({ card }: { card: GuestPreviewCard }) {
  const place = [card.city, card.state].filter(Boolean).join(", ");
  const faith = [card.religion, card.community].filter(Boolean).join(" · ");
  return (
    <article className="home-guest-card">
      <div className={`home-guest-photo${card.photoHidden || !card.photoUrl ? " is-held" : ""}`}>
        {card.photoUrl && !card.photoHidden ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.photoUrl} alt="" />
        ) : (
          <span aria-hidden="true">Photo locked</span>
        )}
      </div>
      <div className="home-guest-body">
        <p className="home-guest-name">Member · {card.kindLabel}</p>
        <ul className="home-guest-facts">
          {card.age != null ? <li>{card.age} yrs</li> : null}
          {place ? <li>{place}</li> : null}
          {faith ? <li>{faith}</li> : null}
        </ul>
        <ul className="home-guest-locks" aria-label="Locked until you register">
          {LOCKED_LINES.map((line) => (
            <li key={line}>
              <span className="home-guest-lock-mark" aria-hidden="true">
                Locked
              </span>
              {line}
            </li>
          ))}
        </ul>
        <Link className="home-guest-unlock" href={`/login?next=${encodeURIComponent(`/browse/${card.id}`)}`}>
          Sign in to unlock
        </Link>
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
        Names and full details stay locked. Sign in to open a profile and connect.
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
  const faith = await loadFaithCatalog();
  const religions = faith.religions
    .map((row) => (typeof row.name === "string" ? row.name.trim() : ""))
    .filter(Boolean);
  const cards = guestPreviewActive(query) ? await loadGuestPreviewCards(query) : [];
  const searched = guestPreviewActive(query);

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
                  <p>Like what you see? Register free and unlock full profiles.</p>
                  <GoogleSignIn label="Continue with Google" tone="ivory" mark="google" />
                </div>
              </>
            ) : (
              <div className="home-guest-empty">
                <p>No open previews for that search yet. Try a wider age or state, or register to browse Discover.</p>
                <GoogleSignIn label="Continue with Google" mark="google" />
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
