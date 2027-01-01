import { useState } from "react";
import { KINDS, STATUSES, type Session } from "../lib/games";
import type { PublicGame } from "../lib/games.server";
import { formatDayOfMonth, formatHours, formatMonth, formatWeekday, formatYear } from "../lib/time";

type Props = {
  game: Pick<PublicGame, "kind" | "status" | "cover_image_url" | "sessions">;
  /** Seconds since 1970, from the loader, so the server and the browser draw the same thing. */
  now: number;
};

/** The cover image, with the date tile hanging over its lower edge. */
export function GameCover({ game, now }: Props) {
  const next = game.sessions.find((session) => session.starts_at > now);
  const session = next ?? game.sessions[0];
  const hours = session && formatHours(session.starts_at, session.minutes);
  return (
    <div className="cover">
      <div className="cover-picture">
        <svg aria-hidden="true" viewBox="0 0 120 120" fill="none" stroke="#9297a1" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M60 6 L107 33 V87 L60 114 L13 87 V33 Z" />
          <path d="M60 30 L92 84 H28 Z M60 6 V30 M107 33 L60 30 L13 33 M13 87 L28 84 L13 33 M107 87 L92 84 L107 33 M28 84 L60 114 L92 84" />
        </svg>
        {game.cover_image_url && <Picture key={game.cover_image_url} url={game.cover_image_url} />}
      </div>
      <div className={`tile ${game.kind}`}>
        <svg aria-hidden="true" viewBox="0 0 86 86" width="86" height="86">
          <path d="M0 0 H86 V86 Z" />
          <text transform="translate(54 32) rotate(45)" textAnchor="middle" dominantBaseline="central">
            {KINDS[game.kind]}
          </text>
        </svg>
        <span className="sr-only">{KINDS[game.kind]}.</span>
        {session ? (
          <DateLines session={session} prefix={datePrefix(game, next)} now={now} />
        ) : (
          <>
            <span>Date</span>
            <strong className="tbd">TBD</strong>
            <span>Not set yet</span>
          </>
        )}
      </div>
      <div className="cover-time">
        {hours && <span>{hours}</span>}
        {game.status !== "open" && <span>{game.status === "closed" ? "Sign-up closed" : STATUSES[game.status]}</span>}
      </div>
    </div>
  );
}

// A campaign that is under way shows its next date instead of its first.
function datePrefix(game: Props["game"], next?: Session) {
  if (game.kind === "one-shot") return "";
  return next && next !== game.sessions[0] ? "Next " : "From ";
}

function DateLines({ session: { starts_at }, prefix, now }: { session: Session; prefix: string; now: number }) {
  const farAway = Math.abs(starts_at - now) > 300 * 24 * 3600;
  return (
    <>
      <span>
        {prefix}
        {formatWeekday(starts_at)}
      </span>
      <strong>{formatDayOfMonth(starts_at)}</strong>
      <span>
        {formatMonth(starts_at)}
        {farAway && ` ${formatYear(starts_at)}`}
      </span>
    </>
  );
}

/** A link that does not load leaves the plain panel behind it. */
function Picture({ url }: { url: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <img
      src={url}
      alt=""
      referrerPolicy="no-referrer"
      // The image may have failed before React took over the page.
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) setBroken(true);
      }}
      onError={() => setBroken(true)}
    />
  );
}

/** One dot for each seat. A filled dot is taken. */
export function Seats({ count, taken }: { count: number; taken: number }) {
  const left = Math.max(0, count - taken);
  return (
    <div className="seats">
      <span aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <i key={index} className={index < taken ? "taken" : undefined} />
        ))}
      </span>
      {left === 0 ? "Full" : `${left} of ${count} ${count === 1 ? "seat" : "seats"} left`}
    </div>
  );
}

/** How many players showed interest. Says nothing while there are none. */
export function Interested({ count, you = false }: { count: number; you?: boolean }) {
  if (count === 0) return null;
  return (
    <div className="seats">
      {count} {count === 1 ? "player" : "players"} interested{you && ", including you"}
    </div>
  );
}
