import { useState } from "react";
import { Form } from "react-router";
import { EXPERIENCE, KINDS, MAX_SEATS, type GameDetails } from "../lib/games";
import { toLocalInput } from "../lib/time";

export function Problems({ list }: { list?: string[] | null }) {
  if (!list || list.length === 0) return null;
  return (
    <div role="alert" className="notice problem">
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
    <Form method="post" className="stack">
      <label className="field">
        Title <input name="title" defaultValue={game?.title} required maxLength={120} />
      </label>
      <fieldset>
        <legend>Type</legend>
        <div className="radios">
          {Object.entries(KINDS).map(([value, label]) => (
            <label key={value}>
              <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} /> {label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        Game system <input name="system" defaultValue={game?.system} maxLength={80} placeholder="D&D 5e" />
      </label>
      <label className="field">
        Description
        <textarea name="description" defaultValue={game?.description} rows={8} maxLength={5000} />
      </label>
      <label className="field">
        Experience level
        <select name="experience" defaultValue={game?.experience ?? "any"}>
          {Object.entries(EXPERIENCE).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        Content warnings
        <textarea name="content_warnings" defaultValue={game?.content_warnings} rows={3} maxLength={1000} />
      </label>
      <label className="field">
        Cover image link
        <input type="url" name="cover_image_url" defaultValue={game?.cover_image_url} placeholder="https://" />
        <span className="hint">Wide images work best. The list shows them at 16:9, with the date over the lower left corner.</span>
      </label>
      <label className="field short">
        Seats <input type="number" name="seats" defaultValue={game?.seats ?? MAX_SEATS} min={1} max={MAX_SEATS} required />
      </label>
      <label className="field">
        Address or join link
        <textarea name="location" defaultValue={game?.location} rows={2} maxLength={1000} />
        <span className="hint">Only confirmed players will see it.</span>
      </label>
      <fieldset>
        <legend>Dates, in US Eastern time</legend>
        <div className="date-rows">
          {rows.map((row, index) => (
            <div key={row.key} className="date-row">
              <label className="field short">
                Date {index + 1} <input type="datetime-local" name="starts_at" defaultValue={row.start} />
              </label>
              <label className="field short hours">
                Hours <input type="number" name="hours" defaultValue={row.hours} min={0.5} max={24} step={0.5} />
              </label>
              <button
                type="button"
                className="button outline"
                onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))}
              >
                Remove date {index + 1}
              </button>
            </div>
          ))}
          {(kind === "campaign" || rows.length === 0) && (
            <button type="button" className="button outline" onClick={addRow}>
              Add a date
            </button>
          )}
          <p className="hint">Leave the date empty if it is not decided yet.</p>
        </div>
      </fieldset>
      <button className="button">{button}</button>
    </Form>
  );
}
