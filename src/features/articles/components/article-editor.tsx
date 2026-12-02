"use client";

import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
  Unlink,
  type LucideIcon,
} from "lucide-react";
import { useId, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MessageKey } from "@/i18n";
import { useT } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { bodyToDoc, docToBody, type DocNode } from "../rich-doc";
import { EditorSkeleton } from "./article-editor-skeleton";

/** A typed address → a link the body format keeps (http(s), no spaces or brackets), else null. */
function cleanHref(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.href.replace(/\(/g, "%28").replace(/\)/g, "%29");
}

function ToolButton({
  icon: Icon,
  label,
  active,
  disabled,
  onClick,
  controls,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  controls?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active ?? undefined}
      aria-controls={controls}
      disabled={disabled}
      // Keep the text selection: a click would otherwise blur the editor first.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-(--radius-md) text-muted-foreground transition-colors duration-(--motion-fast) outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4.5",
        active && "bg-primary/12 text-primary hover:bg-primary/16 hover:text-primary",
      )}
    >
      <Icon aria-hidden="true" strokeWidth={2.2} />
    </button>
  );
}

interface ToolbarState {
  heading: boolean;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  bullet: boolean;
  ordered: boolean;
  link: boolean;
  linkHref: string;
  undo: boolean;
  redo: boolean;
}

/**
 * Which buttons are on, kept in step with the editor. A string snapshot (not
 * Tiptap's useEditorState, which never saw the editor arrive here): it
 * changes by value, so React re-renders and the compiler can't keep a stale copy.
 */
function useToolbarState(editor: Editor | null): ToolbarState | null {
  const snapshot = useSyncExternalStore(
    (notify) => {
      if (!editor) return () => {};
      editor.on("transaction", notify);
      editor.on("focus", notify);
      editor.on("blur", notify);
      return () => {
        editor.off("transaction", notify);
        editor.off("focus", notify);
        editor.off("blur", notify);
      };
    },
    () =>
      editor && !editor.isDestroyed
        ? JSON.stringify({
            heading: editor.isActive("heading", { level: 2 }),
            bold: editor.isActive("bold"),
            italic: editor.isActive("italic"),
            underline: editor.isActive("underline"),
            bullet: editor.isActive("bulletList"),
            ordered: editor.isActive("orderedList"),
            link: editor.isActive("link"),
            linkHref: (editor.getAttributes("link").href as string | undefined) ?? "",
            undo: editor.can().undo(),
            redo: editor.can().redo(),
          } satisfies ToolbarState)
        : "",
    () => "",
  );
  return snapshot ? (JSON.parse(snapshot) as ToolbarState) : null;
}

const Divider = () => <span aria-hidden="true" className="mx-1 h-6 w-px shrink-0 bg-border" />;

/**
 * The guide editor: headings, lists, bold, italic, underline and links from
 * a toolbar (or Ctrl+B / I / U), stored as the body's plain-text format so
 * nothing is ever saved or shown as HTML. Loaded only on the writing page.
 */
export function ArticleEditor({
  id,
  labelledBy,
  describedBy,
  initial,
  onChange,
  invalid,
}: {
  id: string;
  labelledBy: string;
  describedBy?: string;
  initial: string;
  onChange: (body: string) => void;
  invalid?: boolean;
}) {
  const t = useT();
  const linkId = useId();
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const [linkError, setLinkError] = useState(false);

  const editor = useEditor({
    immediatelyRender: false,
    // The page's own styles (below) replace Tiptap's injected ones.
    injectCSS: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2] },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        hardBreak: false,
        link: {
          openOnClick: false,
          autolink: true,
          linkOnPaste: true,
          defaultProtocol: "https",
          isAllowedUri: (url) => cleanHref(url) !== null && /^https?:\/\//i.test(url),
          HTMLAttributes: { rel: "nofollow ugc noopener noreferrer", target: "_blank" },
        },
      }),
    ],
    content: bodyToDoc(initial),
    editorProps: {
      attributes: {
        id,
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelledBy,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        class: cn(
          "min-h-80 px-(--control-px) py-3 text-base leading-relaxed [overflow-wrap:anywhere] whitespace-pre-wrap text-foreground outline-none md:text-[0.9375rem]",
          "[&_h2]:mt-5 [&_h2]:font-heading [&_h2]:text-xl [&_h2]:leading-snug [&_h2]:font-bold [&>*+*]:mt-3",
          "[&_li]:ps-1 [&_li]:marker:text-primary [&_li+li]:mt-1 [&_ol]:list-decimal [&_ol]:ps-6 [&_ul]:list-disc [&_ul]:ps-6",
          "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4 [&_strong]:font-semibold",
        ),
      },
    },
    onUpdate: ({ editor: e }) => onChange(docToBody(e.getJSON() as DocNode)),
  });

  const state = useToolbarState(editor);
  if (!editor || !state) return <EditorSkeleton />;

  const tools: { icon: LucideIcon; label: MessageKey; active: boolean; run: () => void }[][] = [
    [
      {
        icon: Heading2,
        label: "art.ed.heading",
        active: state.heading,
        run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
    ],
    [
      {
        icon: Bold,
        label: "art.ed.bold",
        active: state.bold,
        run: () => editor.chain().focus().toggleBold().run(),
      },
      {
        icon: Italic,
        label: "art.ed.italic",
        active: state.italic,
        run: () => editor.chain().focus().toggleItalic().run(),
      },
      {
        icon: Underline,
        label: "art.ed.underline",
        active: state.underline,
        run: () => editor.chain().focus().toggleUnderline().run(),
      },
    ],
    [
      {
        icon: List,
        label: "art.ed.bullets",
        active: state.bullet,
        run: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        icon: ListOrdered,
        label: "art.ed.numbers",
        active: state.ordered,
        run: () => editor.chain().focus().toggleOrderedList().run(),
      },
    ],
  ];

  function openLink() {
    setHref(state?.linkHref ?? "");
    setLinkError(false);
    setLinkOpen((o) => !o);
  }

  function applyLink(e?: FormEvent) {
    e?.preventDefault();
    if (!editor) return;
    const url = cleanHref(href);
    if (!url) return setLinkError(true);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive("link"))
      chain.insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
    else chain.extendMarkRange("link").setLink({ href: url }).run();
    setLinkOpen(false);
    setHref("");
  }

  function onLinkKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") applyLink(e); // not the article form's submit
    if (e.key === "Escape") {
      e.preventDefault();
      setLinkOpen(false);
      editor?.commands.focus();
    }
  }

  return (
    <div
      className={cn(
        "rounded-(--field-radius) border-(length:--border-w) border-(--field-line) bg-(--field-bg) p-px shadow-(--shadow-field) transition-[border-color,box-shadow] duration-(--motion-fast) focus-within:border-ring focus-within:shadow-(--shadow-field-focus) focus-within:ring-3 focus-within:ring-ring/50",
        invalid && "border-destructive ring-3 ring-destructive/20",
      )}
    >
      <div
        role="toolbar"
        aria-label={t("art.ed.toolbar")}
        aria-controls={id}
        className="sticky top-[4.25rem] z-[1] flex flex-wrap items-center gap-0.5 rounded-t-[calc(var(--field-radius)-1px)] border-b border-border bg-card/95 p-1.5 backdrop-blur supports-[backdrop-filter]:bg-card/85"
      >
        {tools.map((group, g) => (
          <span key={g} className="contents">
            {g > 0 ? <Divider /> : null}
            {group.map((tool) => (
              <ToolButton
                key={tool.label}
                icon={tool.icon}
                label={t(tool.label)}
                active={tool.active}
                onClick={tool.run}
              />
            ))}
          </span>
        ))}
        <Divider />
        <ToolButton
          icon={Link2}
          label={t("art.ed.link")}
          active={state.link || linkOpen}
          controls={linkOpen ? linkId : undefined}
          onClick={openLink}
        />
        {state.link ? (
          <ToolButton
            icon={Unlink}
            label={t("art.ed.unlink")}
            onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()}
          />
        ) : null}
        <span className="ms-auto flex">
          <ToolButton
            icon={Undo2}
            label={t("art.ed.undo")}
            disabled={!state.undo}
            onClick={() => editor.chain().focus().undo().run()}
          />
          <ToolButton
            icon={Redo2}
            label={t("art.ed.redo")}
            disabled={!state.redo}
            onClick={() => editor.chain().focus().redo().run()}
          />
        </span>
      </div>

      {linkOpen ? (
        <div id={linkId} className="grid gap-1.5 border-b border-border bg-muted/40 p-2.5">
          <label htmlFor={`${linkId}-href`} className="text-xs font-medium">
            {t("art.ed.linkLabel")}
          </label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`${linkId}-href`}
              value={href}
              autoFocus
              inputMode="url"
              autoComplete="url"
              spellCheck={false}
              placeholder="https://"
              aria-invalid={linkError || undefined}
              aria-describedby={linkError ? `${linkId}-error` : undefined}
              onChange={(e) => {
                setHref(e.target.value);
                setLinkError(false);
              }}
              onKeyDown={onLinkKey}
              className="h-9 min-w-0 flex-1 basis-56"
            />
            <Button type="button" size="sm" onClick={() => applyLink()} className="h-9">
              {t("art.ed.linkApply")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-9"
              onClick={() => {
                setLinkOpen(false);
                editor.commands.focus();
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
          {linkError ? (
            <p id={`${linkId}-error`} role="alert" className="text-xs font-medium text-destructive">
              {t("art.ed.linkInvalid")}
            </p>
          ) : null}
        </div>
      ) : null}

      <EditorContent editor={editor} />
    </div>
  );
}
