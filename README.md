# KMR games

A site where players find, follow and sign up for games. It runs on Cloudflare's free plan
(Workers and D1), with React Router. Sign-in is a small module of its own, `app/lib/auth.server.ts`,
because the free plan allows only 10 ms of CPU per request.

This is step 1: test pages that prove the site, database and sign-in work. They have no styling yet.

## Put it online the first time

You need Node.js 22.19 or newer (`node --version`).

```sh
npm install
npx cf auth login   # opens your browser to sign in to Cloudflare
npm run setup       # asks for your email, puts the site online, creates the database
```

Stay on the free plan. If Cloudflare asks for a card or offers Workers Paid, stop.

## Sign in before email works

Email sending arrives in step 4. Until then only the gamemaster can sign in, and the link goes to
the site's private logs.

1. Run `npm run logs` and leave it open.
2. On the site, choose **Sign in** and enter your email.
3. Open the link that appears in the logs and press **Sign in**. It works once, for 10 minutes.

## Work on this computer

```sh
cp .env.example .env
npm run db:local
npm run dev
```

Sign-in links appear in the same terminal. Sign in as `gm@example.com`.

## Later changes

```sh
npm run db:live     # only when migrations/ has new files
npm run deploy
```
