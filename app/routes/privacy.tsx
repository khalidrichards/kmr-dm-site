import { Link } from "react-router";
import { pageMeta } from "../lib/site";

export const meta = () => pageMeta("Privacy");

export default function Privacy() {
  return (
    <main className="narrow">
      <h1>Privacy</h1>
      <p>Khalid runs this site to organize games for a small group of adults. It has no ads and no tracking.</p>

      <h2>What the site keeps</h2>
      <ul className="plain">
        <li>Your email address, and what you put in your profile.</li>
        <li>The games you sign up for or show interest in, with any note you add.</li>
        <li>Which announcements were emailed to you.</li>
        <li>When you ask for a sign-in link, your IP address, to stop abuse. It goes once a day has passed and someone asks for a new link.</li>
      </ul>

      <h2>Who sees it</h2>
      <p>
        Only Khalid sees your profile, email address and notes. Visitors see how many players signed up or are interested, but never
        who. Games are also posted to Khalid's Discord server, without any player's details. The location of a game is shown only to players who have a seat.
      </p>

      <h2>Companies that handle it</h2>
      <ul className="plain">
        <li>Cloudflare runs the site and stores its data. It keeps technical logs of visits for 7 days.</li>
        <li>Resend delivers the emails, and keeps a copy of them for 30 days.</li>
        <li>Some cover images load from other websites, which can see your IP address when they do.</li>
      </ul>

      <h2>Cookies</h2>
      <p>There is one cookie. It keeps you signed in for 30 days, and signing out removes it.</p>

      <h2>Your choices</h2>
      <p>
        You can change your details, turn off emails about new games, or delete your account in <Link to="/profile">your profile</Link>.
        Deleting your account removes your details right away. They are gone from the backups after 7 days.
      </p>
      <p className="hint">Last changed on January 1, 2027.</p>
    </main>
  );
}
