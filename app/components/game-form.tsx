import { useState } from "react";
import { Form } from "react-router";
import { EXPERIENCE, KINDS, MAX_SEATS, type GameDetails } from "../lib/games";
import { toLocalInput } from "../lib/time";

export function Problems({ list }: { list?: string[] | null }) {
  if (!list || list.length === 0) return null;
  return (
    <div role="alert">
      <p>Not saved yet:</p>
      <ul>
        {list.map((problem) => (
          <li key={problem}>{problem}</li>
        ))}
      </ul>
    </div>
  );
}

export function GameForm({ game, button }: { game?: GameDetails; button: string }) {
  const [kind, setKind] = useState<string>(game?.kind ?? "one-shot");
  const [rows, setRows] = useState(() =>
    game?.sessions.length
      ? game.sessions.map((session, key) => ({ key, start: toLocalInput(session.starts_at), hours: session.minutes / 60 }))
      : [{ key: 0, start: "", hours: 4 }],
  );
  const addRow = () =>
    setRows((list) => [...list, { key: Math.max(-1, ...list.map((row) => row.key)) + 1, start: "", hours: list.at(-1)?.hours ?? 4 }]);

  return (
    <Form method="post">
      <p>
        <label>
          Title <input name="title" defaultValue={game?.title} required maxLength={120} size={50} />
        </label>
      </p>
      <fieldset>
        <legend>Type</legend>
        {Object.entries(KINDS).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} /> {label}{" "}
          </label>
        ))}
      </fieldset>
      <p>
        <label>
          Game system <input name="system" defaultValue={game?.system} maxLength={80} placeholder="D&D 5e" />
        </label>
      </p>
      <p>
        <label>
          Description
          <br />
          <textarea name="description" defaultValue={game?.description} rows={8} cols={60} maxLength={5000} />
        </label>
      </p>
      <p>
        <label>
          Experience level{" "}
          <select name="experience" defaultValue={game?.experience ?? "any"}>
            {Object.entries(EXPERIENCE).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </p>
      <p>
        <label>
          Content warnings
          <br />
          <textarea name="content_warnings" defaultValue={game?.content_warnings} rows={3} cols={60} maxLength={1000} />
        </label>
      </p>
      <p>
        <label>
          Cover image link{" "}
          <input type="url" name="cover_image_url" defaultValue={game?.cover_image_url} placeholder="https://" size={50} />
        </label>
      </p>
      <p>
        <label>
          Seats <input type="number" name="seats" defaultValue={game?.seats ?? MAX_SEATS} min={1} max={MAX_SEATS} required />
        </label>
      </p>
      <p>
        <label>
          Address or join link (only confirmed players will see it)
          <br />
          <textarea name="location" defaultValue={game?.location} rows={2} cols={60} maxLength={1000} />
        </label>
      </p>
      <fieldset>
        <legend>Dates, in US Eastern time</legend>
        {rows.map((row, index) => (
          <p key={row.key}>
            <label>
              Date {index + 1} <input type="datetime-local" name="starts_at" defaultValue={row.start} />
            </label>{" "}
            <label>
              Hours <input type="number" name="hours" defaultValue={row.hours} min={0.5} max={24} step={0.5} />
            </label>{" "}
            <button type="button" onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))}>
              Remove date {index + 1}
            </button>
          </p>
        ))}
        {(kind === "campaign" || rows.length === 0) && (
          <button type="button" onClick={addRow}>
            Add a date
          </button>
        )}
        <p>Leave the date empty if it is not decided yet.</p>
      </fieldset>
      <p>
        <button>{button}</button>
      </p>
    </Form>
  );
}
