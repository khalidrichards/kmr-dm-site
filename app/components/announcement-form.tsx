import { Form } from "react-router";
import { ANNOUNCEMENT_LIMITS, AUDIENCES, type Draft } from "../lib/announcements";

type Props = { draft: Partial<Draft>; games: { id: number; title: string }[]; button: string };

export function AnnouncementForm({ draft, games, button }: Props) {
  return (
    <Form method="post" className="stack">
      <fieldset>
        <legend>Who gets it</legend>
        {Object.entries(AUDIENCES).map(([value, label]) => (
          <label key={value} className="check">
            <input type="radio" name="audience" value={value} defaultChecked={draft.audience === value} required />
            {label}
          </label>
        ))}
      </fieldset>
      <label className="field">
        Game
        <select name="game_id" defaultValue={draft.game_id ?? ""}>
          <option value="">No particular game</option>
          {games.map((game) => (
            <option key={game.id} value={game.id}>
              {game.title}
            </option>
          ))}
        </select>
        <span className="hint">The button in the email leads to this game, or to the list of games.</span>
      </label>
      <label className="field">
        Subject
        <input name="subject" defaultValue={draft.subject} required maxLength={ANNOUNCEMENT_LIMITS.subject} />
      </label>
      <label className="field">
        Message
        <textarea name="message" defaultValue={draft.message} required rows={10} maxLength={ANNOUNCEMENT_LIMITS.message} />
        <span className="hint">Plain text. A blank line starts a new paragraph.</span>
      </label>
      <button className="button">{button}</button>
    </Form>
  );
}
