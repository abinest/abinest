# Design

## Context

`MessageComposer` uses an `NInput` textarea for chat, private rooms, groups and thread replies. `ThreadComposer` keeps the title as a plain `NInput` and the body as a textarea. Both validate the `body` string with the existing Zod schema. `MessageStream` and `ThreadCard` print the body with `NText`. A message is not edited after it is sent. The panel has no test runner. See proposal.md and `specs/message-composer/spec.md`.

## Goals / Non-Goals

**Goals:**

- One field component that works at two densities: `compact` and `thread`.
- The stored value and the screen use the same markdown string. The editor is not opened again in the stream.
- The set of formats stays limited to the list in the spec. The light and dark themes come from Naive variables.

**Non-Goals:**

- Paid TipTap extensions, collaborative editing, a new test runner for the panel.
- Parsing markdown on the server.

## Decisions

### TipTap, headless

The field is built with `@tiptap/vue-3` `useEditor` and `EditorContent`. Packages: `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/markdown`, `@tiptap/extension-link`, `@tiptap/extension-placeholder`. Heading, strike, blockquote and horizontal rule are turned off inside StarterKit. Link and placeholder are added separately. The markdown extension makes the body a string: `getMarkdown()` on send, `contentType: 'markdown'` for the empty field.

Milkdown Crepe was an alternative. Its document is markdown; it has a Vue 3 binding. Crepe brings its own theme and block surface. It does not fit a single-line chat field and the Naive theme. Mention and image will later want an atom node; that pattern lives in a TipTap extension.

Paid TipTap packages are not installed.

### Two densities, one component

`RichMessageField` holds a markdown string as `v-model`. `density` is `compact` or `thread`.

`MessageComposer` uses this field on the same row as the send button. On a selection, a Naive `NPopover` opens the format controls; it does not add a control row. Shortcuts are also open: `**bold**`, `` `code` ``, `- ` and `1. ` at the start of a line.

`ThreadComposer` leaves the title as an `NInput`. The body has `thread` density. A row of `NButton` above the body runs the same commands: bold, italic, inline code, code block, bullet list, numbered list, link.

At both densities the link is taken with an `NInput` inside an `NPopover`. An address other than `http`, `https` and `mailto` is not written into the editor. Clicking a link in the editor does not open the page.

Enter:

- At `compact` density, while the caret is outside a code block, Enter sends. Inside a code block, Enter adds a line.
- Shift+Enter always opens a new paragraph and does not send.
- In the `thread` body, Enter does not send. Outside a code block it is a new paragraph, in a list item it is TipTap's list behavior, in a code block a new line.

The outer margin of paragraphs is zero. A new paragraph looks like a line break on screen. The placeholder is the existing `rooms.body` text. `disabled` makes the editor `setEditable(false)`.

Validation stays at send. `getMarkdown().trim()` goes into the existing `createChatMessageSchema` or the thread body schema. The 4000 limit applies to this string. No separate counter is shown.

Pasted images and files are ignored. Pasted HTML falls to the marks that remain in the set; nodes outside the set become plain text.

### Separate renderer

`renderMessageMarkdown` is a pure function. `markdown-it` runs with `html: false`, and the heading, blockquote, hr, lheading, image and table rules are turned off. The output goes through DOMPurify. The allowed tags are `p`, `br`, `strong`, `em`, `code`, `pre`, `a`, `ul`, `ol`, `li`. The allowed attributes are `href`, `rel`, `target`. An `href` other than `http`, `https` and `mailto` is removed. `http` and `https` open in a new tab with `rel="noopener noreferrer"`.

`MessageBody` prints this string. The `MessageStream` row, the live-added row, and the `ThreadCard` root and reply use it. An empty body renders no component. `vue/no-v-html` asks for one exception at this single binding, naming the sanitized string.

```mermaid
flowchart TD
  subgraph write [Write]
    MC[MessageComposer compact]
    TC[ThreadComposer body]
    Field[RichMessageField TipTap]
    MD[markdown string]
    Zod[existing body schema]
    Post[POST messages]
    MC --> Field
    TC --> Field
    Field -->|getMarkdown| MD
    MD --> Zod
    Zod --> Post
  end
  subgraph read [Read]
    Http[list and create response]
    Live[message.created]
    Render[renderMessageMarkdown]
    Body[MessageBody]
    Stream[MessageStream]
    Card[ThreadCard]
    Post --> Http
    Http --> Stream
    Http --> Card
    Live --> Stream
    Stream --> Body
    Card --> Body
    Body --> Render
  end
```

### Style

The field is drawn with scoped CSS. `style` and `:style` are not used. The `.ProseMirror` color and the code background come from the Naive text and surface variables. The texts of the format controls are added to `en` and `tr`.

## Risks / Trade-offs

- [TipTap's markdown output and `markdown-it` parse the same set differently] → The set is kept small. In the browser, bold, code block, list and link are written with the same body and read back.
- [The API accepts every string] → The renderer turns HTML off, does not recognize rules outside the set, and applies DOMPurify and a scheme filter.
- [If an old body has `*` or `#`, it now becomes formatting or plain text] → There is no backward conversion. Plain sentences stay as sentences.
- [Marks also count toward the 4000 limit] → The user writes less visible text. No counter is added.
- [If Enter sent inside a code block, the block could not be written] → Compact Enter sends only outside a code block.
- [`panel-directory-shell` writes a textarea] → This change replaces that screen's composer and body printing. The other change's file is not edited.
- [On rollback, new messages look like raw markdown] → Rollback is reverting the panel diff. The stored string stays valid.

## Migration Plan

The schema does not change. Only the panel ships. Deployment is a panel release. Rollback is reverting this change's panel diff.
