import { describe, it, expect } from "vitest";
import { MAX_NOTE_LENGTH } from "~/lib/notes";
import { noteEditorState } from "../note-editor";

const idle = { saving: false };

describe("the Note editor", () => {
  it("has nothing to save and no status before the Student writes", () => {
    expect(noteEditorState({ ...idle, draft: "", savedBody: null })).toEqual({
      canSave: false,
      tooLong: false,
      count: "0 / 2,000",
      status: { kind: "empty" },
    });
  });

  it("offers Save and says the changes are unsaved once the Student types", () => {
    const state = noteEditorState({ ...idle, draft: "Hi", savedBody: null });

    expect(state.canSave).toBe(true);
    expect(state.status).toEqual({ kind: "unsaved" });
  });

  it("says the Note is saved when the box matches the saved body", () => {
    const state = noteEditorState({
      ...idle,
      draft: "Rewatch 4:20",
      savedBody: "Rewatch 4:20",
    });

    expect(state.canSave).toBe(false);
    expect(state.status).toEqual({ kind: "saved" });
  });

  it("ignores surrounding whitespace, as the server trims it", () => {
    const state = noteEditorState({
      ...idle,
      draft: "  Rewatch 4:20\n",
      savedBody: "Rewatch 4:20",
    });

    expect(state.status).toEqual({ kind: "saved" });
    expect(state.count).toBe("12 / 2,000");
  });

  it("offers no Save for a box of only whitespace", () => {
    const state = noteEditorState({ ...idle, draft: "   ", savedBody: "Old" });

    expect(state.canSave).toBe(false);
    expect(state.status).toEqual({ kind: "unsaved" });
  });

  it("blocks Save and says by how much a Note is over the limit", () => {
    const state = noteEditorState({
      ...idle,
      draft: "a".repeat(MAX_NOTE_LENGTH + 1234),
      savedBody: null,
    });

    expect(state.canSave).toBe(false);
    expect(state.tooLong).toBe(true);
    expect(state.count).toBe("3,234 / 2,000");
    expect(state.status).toEqual({
      kind: "error",
      message: "1,234 characters over the limit",
    });
  });

  it("allows a Note of exactly the limit", () => {
    const state = noteEditorState({
      ...idle,
      draft: "a".repeat(MAX_NOTE_LENGTH),
      savedBody: null,
    });

    expect(state.tooLong).toBe(false);
    expect(state.canSave).toBe(true);
  });

  it("shows the server's error from the last save", () => {
    const state = noteEditorState({
      ...idle,
      draft: "Hi",
      savedBody: null,
      error: "Something broke",
    });

    expect(state.status).toEqual({ kind: "error", message: "Something broke" });
    expect(state.canSave).toBe(true);
  });

  it("disables Save while a save is in flight", () => {
    const state = noteEditorState({
      draft: "Hi",
      savedBody: null,
      saving: true,
      error: "Old error",
    });

    expect(state.canSave).toBe(false);
    expect(state.status).toEqual({ kind: "saving" });
  });
});
