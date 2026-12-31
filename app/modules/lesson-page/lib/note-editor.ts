import { MAX_NOTE_LENGTH } from "~/lib/notes";

export type NoteEditorInput = {
  /** What is in the box right now. */
  draft: string;
  /** The saved Note body, or null before the first save. */
  savedBody: string | null;
  saving: boolean;
  /** The last save's error, if it failed. */
  error?: string;
};

export type NoteStatus =
  | { kind: "empty" }
  | { kind: "saved" }
  | { kind: "unsaved" }
  | { kind: "saving" }
  | { kind: "error"; message: string };

const formatCount = (count: number) => count.toLocaleString("en");

/**
 * What the Note editor shows for a draft: whether Save does anything, the
 * character count, and one status line. The server trims before it saves, so
 * the count and the comparison with the saved body use the trimmed draft.
 */
export function noteEditorState({
  draft,
  savedBody,
  saving,
  error,
}: NoteEditorInput) {
  const trimmed = draft.trim();
  const tooLong = trimmed.length > MAX_NOTE_LENGTH;
  const changed = trimmed !== (savedBody ?? "");

  let status: NoteStatus;
  if (saving) status = { kind: "saving" };
  else if (tooLong)
    status = {
      kind: "error",
      message: `${formatCount(trimmed.length - MAX_NOTE_LENGTH)} characters over the limit`,
    };
  else if (error) status = { kind: "error", message: error };
  else if (changed) status = { kind: "unsaved" };
  else if (savedBody) status = { kind: "saved" };
  else status = { kind: "empty" };

  return {
    canSave: !saving && changed && trimmed.length > 0 && !tooLong,
    tooLong,
    count: `${formatCount(trimmed.length)} / ${formatCount(MAX_NOTE_LENGTH)}`,
    status,
  };
}
