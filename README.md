# Khalid's Game Table

A site where players find, follow and sign up for games. It runs on Cloudflare's free plan
(Workers and D1), with React Router. Sign-in is a small module of its own, `app/lib/auth.server.ts`,
because the free plan allows only 10 ms of CPU per request.

So far: a public list of games, admin pages to manage them, sign-in by
emailed link, player profiles, sign-up with a waitlist,
announcements by email, and posts to Discord.

The live site is https://kmrgametable.com. Its address is `HOST` in `app/lib/site.ts`; the domain has
to be in the same Cloudflare account. The older workers.dev address redirects to it.

## Put it online the first time

You need Node.js 22.19 or newer (`node --version`).

```sh
npm install
npx cf auth login   # opens your browser to sign in to Cloudflare
npm run setup       # asks for your email, Resend key and Discord webhook, puts the site online, creates the database
```

Stay on the free plan. If Cloudflare asks for a card or offers Workers Paid, stop.

## Email

Sign-in links go out through [Resend](https://resend.com)'s free plan. Its API key is the
`RESEND_API_KEY` line in `.env.live`, a file that stays on your computer. `npm run deploy` sends it
to Cloudflare as a secret.

Emails come from `FROM` in `app/lib/email.server.ts`. Its domain has to be verified in Resend.

## Discord

A game is posted to one Discord channel when it starts gauging interest, opens, changes date or is cancelled. In Discord, go to **Server Settings**,
**Integrations**, **Webhooks** and create a webhook for the channel. Its URL is the `DISCORD_WEBHOOK_URL` line in
`.env.live`. Anyone who has the URL can post there, so treat it like a password. The posts are written in
`app/lib/discord.server.ts`.

## Work on this computer

```sh
cp .env.example .env
npm run db:local
npm run dev
```

Sign-in links appear in the same terminal. Sign in as `gm@example.com`, then choose **Manage games**.

Run `npm test` and `npm run typecheck` before each deploy. The rules for games are in
`app/lib/games.ts`, and the database work is in `app/lib/games.server.ts`
and `app/lib/signups.server.ts`. All styles are in
`app/app.css`. The font, Hanken Grotesk, is served from the site itself (`app/fonts`).

## Undo a mistake

Cloudflare keeps the last 7 days of the live database. This takes it back 15 minutes, after asking:

```sh
npm run db:restore -- 15
```

It also takes a time, such as `"2027-01-02 18:30"`. Everything saved since then is lost, so the script
first prints the command that undoes the restore.

## Later changes

```sh
npm run db:live     # only when migrations/ has new files
npm run deploy
```
