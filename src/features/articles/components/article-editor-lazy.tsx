"use client";

import dynamic from "next/dynamic";
import { EditorSkeleton } from "./article-editor-skeleton";

/** The guide editor (Tiptap), loaded on its own after the page: no other page pays for it. */
export const ArticleEditorLazy = dynamic(() => import("./article-editor").then((m) => m.ArticleEditor), {
  ssr: false,
  loading: () => <EditorSkeleton />,
});
