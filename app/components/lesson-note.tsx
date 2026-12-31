import { useState } from "react";
import { useFetcher } from "react-router";
import { Lock, NotebookPen } from "lucide-react";
import {
  noteEditorState,
  type NoteStatus,
} from "~/modules/lesson-page/note-editor";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { LessonSection } from "~/components/lesson-section";
import { cn, formatRelativeTime } from "~/lib/utils";

type SavedNote = { body: string; updatedAt: string } | null;

export function LessonNote({ note }: { note: SavedNote }) {
  const fetcher = useFetcher<{ ok: boolean; error?: string }>();
  const [draft, setDraft] = useState(note?.body ?? "");
  const { canSave, tooLong, count, status } = noteEditorState({
    draft,
    savedBody: note?.body ?? null,
    saving: fetcher.state !== "idle",
    error: fetcher.data?.error,
  });

  return (
    <LessonSection
      icon={NotebookPen}
      title="Your notes"
      aside={
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="size-3" />
          Only you can see these
        </span>
      }
    >
      <fetcher.Form method="post" className="space-y-2">
        <input type="hidden" name="intent" value="save-note" />
        <Textarea
          name="body"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          rows={5}
          placeholder="Jot down key ideas, questions or timestamps as you watch."
          aria-label="Your notes"
          aria-invalid={tooLong || undefined}
          className="min-h-32 resize-y"
        />
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" disabled={!canSave}>
            {status.kind === "saving" ? "Saving..." : "Save note"}
          </Button>
          <NoteStatusLine status={status} updatedAt={note?.updatedAt} />
          <span
            className={cn(
              "ml-auto text-xs",
              tooLong ? "text-destructive" : "text-muted-foreground"
            )}
          >
            {count}
          </span>
        </div>
      </fetcher.Form>
    </LessonSection>
  );
}

function NoteStatusLine({
  status,
  updatedAt,
}: {
  status: NoteStatus;
  updatedAt: string | undefined;
}) {
  if (status.kind === "error") {
    return (
      <span role="alert" className="text-sm text-destructive">
        {status.message}
      </span>
    );
  }
  if (status.kind === "unsaved") {
    return (
      <span className="text-xs text-muted-foreground">Unsaved changes</span>
    );
  }
  if (status.kind === "saved" && updatedAt) {
    return (
      <span suppressHydrationWarning className="text-xs text-muted-foreground">
        Saved {formatRelativeTime(updatedAt)}
      </span>
    );
  }
  return null;
}
