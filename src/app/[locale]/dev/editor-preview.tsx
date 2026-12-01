"use client";

import { useState } from "react";
import { ArticleBody, ArticleEditorLazy } from "@/features/articles";

const SAMPLE =
  "A guide with **bold**, __italic__, ++underline++ and [a link](https://example.com).\n\n## A heading\n\n- a bullet\n- another\n\n1. first\n2. second";

/** The guide editor, the text it stores and how the guide page shows it. Development only (/dev). */
export function EditorPreview() {
  const [body, setBody] = useState(SAMPLE);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="grid gap-2">
        <p id="dev-editor-label" className="text-sm font-medium">
          Guide editor
        </p>
        <ArticleEditorLazy
          id="dev-editor"
          labelledBy="dev-editor-label"
          initial={SAMPLE}
          onChange={setBody}
        />
        <pre
          data-testid="dev-editor-body"
          className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap"
        >
          {body}
        </pre>
      </div>
      <div className="rounded-lg border p-4">
        <ArticleBody body={body} />
      </div>
    </div>
  );
}
