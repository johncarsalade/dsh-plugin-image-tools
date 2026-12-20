<p align="center">
  <img src="docs/banner.svg" alt="dsh-plugin-image-tools banner" width="100%">
</p>

# dsh-plugin-image-tools

![npm version](https://img.shields.io/npm/v/dsh-plugin-image-tools)
![npm downloads](https://img.shields.io/npm/dm/dsh-plugin-image-tools)
![License](https://img.shields.io/github/license/Pasumao/dsh-plugin-image-tools)
![Stars](https://img.shields.io/github/stars/Pasumao/dsh-plugin-image-tools?style=social)
![AI Assisted](https://img.shields.io/badge/AI-Assisted-8A2BE2)

[中文](./README.md) | **English**

**The only plugin in the dsh market supporting image choice cards**: it adds image
capabilities to the DeepSeek Harness Web GUI, with three tools covering three scenarios —
the model has you pick images among options, displays images in the reply body, and you
send images to a blind model. All rendered locally with zero tokens:

| Tool | Scenario | Effect |
|---|---|---|
| `ask_user_choice` | Model asks the user to pick an image among **options** | The Web GUI renders image choice cards, zoomable; the answer protocol is identical to the native one |
| `show_images` | Model displays images in the **reply body** | Images render mixed with text in the chat; click to zoom |
| `save_received_images` | User **sends images to a blind model** (an adapter without vision input) | Images are saved as workspace files the model can download/analyze |

Three image sources are uniformly supported: **local paths** (relative to the session
workspace or absolute, including ComfyUI output), **http(s) URLs** (fetched and re-served
by the server), and **base64 data URIs**. Pure plugin implementation — no core package changes.

## Screenshots

### Image choice card (ask_user_choice)

![Image choice card](docs/mockup-choice.png)

The model asks you to "pick a cover"; each option carries an image, and you choose by
clicking the card (or the magnifier).

### Inline images in replies (show_images)

![Inline images in a reply](docs/mockup-inline.png)

The model calls `show_images` in its reply and pastes the returned markdown snippets into
the body, so the images appear alongside the text.

> Both screenshots are real Web GUI captures (maid-atelier skin); their Chinese button labels come from the earlier UI copy — since 0.7.5 the UI is English-only.

## Features

- The UI copy is English-only; the zh and en locales share the same English dictionary.
- **`ask_user_choice`** (image / mixed image+text options):
  - Each option can carry one image (`path` / `url` / `data`); pure-image, pure-text, and
    image+text options can be mixed within the same question;
  - Supports multi-question pagination, single/multi select, custom answers, skip, and
    recommended markers (a `(Recommended)` / `(推荐)` suffix on the label);
  - Clicking a thumbnail (or the magnifier button) opens a Lightbox with the full image;
    Esc / clicking the overlay / the close button dismisses it.
- **`show_images`** (inline images in replies):
  - Shows 1–9 images at a time, each with an optional `caption`;
  - The tool writes the image bytes into the system temp cache and returns markdown image
    snippets referencing absolute file paths; the model pastes them verbatim into the reply
    body and they render alongside the text;
  - The client plugin automatically enhances these images: rounded corners, captions on
    hover, click to zoom, and graceful fallback on load failure.
- **`save_received_images`** (images received by blind models → files):
  - When the user sends images into the chat, an `agent/pre-step` listener rewrites the
    image content blocks in the message into text placeholders (`dshimg:<attachmentId>`) —
    text-only adapters (such as DeepSeek) no longer fail with `UNSUPPORTED_CONTENT` over
    image blocks, and the turn proceeds as usual;
  - In the user's message bubble, the client enhancer replaces the placeholder with a
    zoomable image echo (attachment bytes are served through the
    `/dsh-plugin-image-tools/attachment/<id>` route);
  - Seeing the placeholder, the model calls `save_received_images` to save the images as
    workspace files by attachmentId (default directory `received/`), where file/command
    tools can then analyze them (dimensions, pixels, hashes, etc.);
  - Saved filenames prefer the attachment's own safe filename, otherwise they are
    generated as `image-<n>-<timestamp>.<ext>`;
  - The `dir` parameter accepts only **relative paths inside the workspace**
    (default `received/`); absolute paths and paths containing `..` are rejected
    (security hardening, preventing writes outside the workspace).
- Text-only questions without images are passed straight through to the native UI
  automatically; the two never interfere.

## Directory structure

```
lib/index.js          Server: three tool registrations + pre-step rewrite + image/attachment registry + web routes (zero runtime dependencies)
lib/client.js         Client: composer chain entry + image choice UI + inline/received-image enhancement (browser module loader format, build-free)
scripts/selfcheck.mjs     Pure-function self-check (node scripts/selfcheck.mjs)
scripts/smoke-server.mjs  Server integration smoke test (a fake ctx runs the full tools → routes → pre-step rewrite → disk persistence chain)
scripts/smoke-client.mjs  Client smoke test (real react rendering of the choice card + pure-function enhancement)
cordis.patch.yml      Bundle patch (mount lines)
docs/                 Screenshots (for README display)
```

## Configuration

No configuration needed — install and it works. The only optional setting is how images
sent by the user are handled:

```yaml
# In the profile's cordis.patch.yml (override by plugin id)
- id: dsh-plugin-image-tools
  config:
    userImages: auto # auto (default) | offload | always | native
```

| Value | Behavior |
|---|---|
| `auto` (default) | If the model declares image input, image blocks are kept as-is (originals go to the model, bubbles use the official attachment style, click to zoom); otherwise rewritten into text placeholders handled by `save_received_images` |
| `offload` | For models that cannot see images, let the core project them away via the official `image/offload` decision: message content is untouched, bubbles keep the official attachment style, and only the request projection replaces image blocks with placeholder text (including the full attachmentId); models that can see images are not touched at all |
| `always` | Rewrite unconditionally (the behavior of 0.7.1 and earlier); no model ever sees the original image |
| `native` | Never rewrite and skip the model-capability patch: user images are handed back to the core entirely (pure text models get rejected by the core with `MODEL_DOES_NOT_SUPPORT_IMAGES`) |

Everything else is zero-configuration:

- Reads no environment variables, needs no API Key / token, writes no config files;
- All three image source forms (local path / http(s) URL / base64 data URI) work directly,
  with no whitelist configuration;
- Inline image previews go through a same-origin byte route served by the host, with no
  external service dependencies;
- The package ships with `cordis.patch.yml` mount lines, applied automatically via
  `dsh.profile.bundles` — no manual configuration changes needed.

## Installation

```powershell
# npm (recommended)
dsh plugin --profile <your-profile> add dsh-plugin-image-tools
# or GitHub
dsh plugin --profile <your-profile> add github:Pasumao/dsh-plugin-image-tools
```

Install from source (local development / debugging):

```bash
git clone https://github.com/Pasumao/dsh-plugin-image-tools.git
cd dsh-plugin-image-tools
npm install
# Mount into the profile via link:
```

After installing, restart dsh (restart the Desktop app). The package
ships with `cordis.patch.yml` mount lines, applied automatically via `dsh.profile.bundles`
(same mechanism as dsh-notify) — no manual configuration changes needed.

## Model usage examples

### ask_user_choice: pick an option by image

```jsonc
{
  "questions": [
    {
      "id": "cover",
      "question": "Pick a cover image",
      "header": "Cover choice",
      "options": [
        { "label": "Deep-sea whale (Recommended)", "image": { "path": "novel/assets/covers/whale.png" } },
        { "label": "Starry sky",
          "image": { "url": "https://example.com/stars.png" } },
        { "label": "Hand-drawn style",
          "image": { "data": "data:image/png;base64,iVBORw0KGgo..." } },
        { "label": "None of these, I'll type my own", "description": "Select this to enter a custom answer below" }
      ],
      "multi_select": false
    }
  ]
}
// Returns: { "answers": [ { "id": "cover", "selected": ["Deep-sea whale (Recommended)"] } ] }
```

### show_images: show images in a reply

```jsonc
// Call show_images
{
  "images": [
    { "image": { "path": "novel/assets/covers/whale.png" }, "caption": "Deep-sea whale cover" },
    { "image": { "url": "https://example.com/stars.png" }, "caption": "Starry sky" }
  ]
}
// Returns: { "markdown": ["![Deep-sea whale cover](<system temp cache>/dsh-plugin-image-tools/show/<id>/0.png)", "![Starry sky](<system temp cache>/dsh-plugin-image-tools/show/<id>/1.png)"], "note": "..." }
```

The model pastes the snippets from the `markdown` array **verbatim**, line by line, into
the reply body, and the images appear alongside the text:

```markdown
Here are the cover candidates generated for you:

![Deep-sea whale cover](<system temp cache>/dsh-plugin-image-tools/show/<id>/0.png)

Let me know if you'd like the colors or composition adjusted.
```

## Implementation notes (why a plugin instead of core changes)

When the browser side consumes the `question/requested` frame it parses it strictly with a
zod schema, and unknown fields on option objects are stripped; assistant message content is
generated from model text and offers no channel for structured image blocks either. So
images **cannot** be stuffed into the option / content fields. Instead, this plugin:

1. The server normalizes image bytes into an in-memory registry and serves the bytes
   directly through custom web routes:
   `/dsh-plugin-image-tools/<pickId>/<index>` (choice cards),
   `/dsh-plugin-image-tools/show/<showId>/<index>` (inline in replies), and
   `/dsh-plugin-image-tools/attachment/<attachmentId>` (echo of images received from the
   user), loaded as same-origin `<img src>`;
2. Choice cards: an invisible HTML comment marker `<!--dsh-pick:v1:<base64url JSON>-->` is
   written at the start of the question's `detail` (a standard string field passed through
   verbatim), carrying the pickId and the indexes of image-bearing options; the client
   plugin registers an entry in the `conversation.composer` slot chain (smaller priority
   value, so it takes precedence over the native one) and renders the image choice card
   once it recognizes the marker; questions without the marker go to the native UI;
3. Inline in replies: `show_images` writes the image bytes into a system temp cache
   directory (`<temp>/dsh-plugin-image-tools/show/<showId>/<index>.<ext>`) and returns
   markdown snippets referencing absolute file paths; the model pastes them into the body
   and the core markdown renderer rewrites the file paths onto the host's `/api/file`
   media channel (same-origin in the Web GUI; `dsh-app://app/api/file` in DSH Desktop,
   forwarded by the desktop shell with its credentials), so images render on both clients
   with native styling and click-to-zoom/lightbox; the client additionally enhances images
   whose src starts with `/dsh-plugin-image-tools/show/` (legacy historical messages,
   bytes still served by the in-memory `/show/` route) via MutationObserver discovery +
   single-node style/event injection, pure DOM, no intrusion into the React render tree;
4. Images received by blind models: an `agent/pre-step` waterfall listener is registered
   (same mechanism as agent-instructions / time-context) and rewrites the image blocks in
   the message batches entering the LLM step into text placeholders (registering the
   attachment refs in a TTL registry), keeping session logs/UI plain-text safe; the client
   enhancer recognizes `dshimg:<id>` placeholders in user bubble text and replaces them
   with zoomable images; `save_received_images` fetches the attachment bytes via
   `ctx.attachments.readImage` and writes them to disk.

See `设计说明.md` for details.

## Security and limitations

- Choice-card image bytes live only in process memory and are freed as soon as the
  question is answered/canceled; inline images are additionally written to the system
  temp cache (rendered through the host's `/api/file` channel) and attachment echoes
  rely on a 30-minute TTL cleanup (they must survive until reply rendering completes);
  the inline-image cache directory is deleted together with the TTL cleanup.
- **Browser cache as a safety net**: image route URLs are content-addressed (pickId/showId
  are UUIDs, attachmentId is a content hash) and the bytes never change, so responses are
  sent with `Cache-Control: private, max-age=2592000, immutable` (30 days); inline images
  go through the host's `/api/file` channel, which serves versioned URLs with a one-year
  immutable cache. Once an image has loaded successfully in the browser, its bytes stay
  in the browser's local cache — afterwards, even if the source file is deleted/overwritten,
  the server-side TTL cleans up, or dsh restarts, refreshing the page or revisiting history
  hits the local cache directly and the images remain visible (no further requests to the
  server).
- Each image is capped at 20 MiB; only PNG / JPEG / WebP / GIF are supported (validated by
  magic numbers; a mismatch with the declared type raises an error).
- Image routes are plain same-origin HTTP routes (same trust level as the GUI) with no
  extra authentication.
- The markdown reference targets of inline images are absolute paths inside the system
  temp cache; the core renderer rewrites them onto the host's `/api/file` media channel
  (authentication and caching both happen there). Two alternatives do not work: absolute
  http(s) loopback URLs are treated as cross-site without credentials in the DSH Desktop
  native window and are rejected (403/401, GitHub issue #6); site-relative paths are
  mistaken for workspace file paths by the renderer and 404 on disk lookup. The trade-off:
  session records contain host-local cache paths, and once the temp cache is TTL-cleaned
  or the OS wipes the temp directory, historical messages no longer re-render on a cold
  cache (already-seen images remain covered by the browser's long cache).

## Compatibility

- **This fork is adapted to DSH `0.2.2-rc.3`**: that version's composer seat carries
  `will-change: transform`, which makes it the containing block for `position: fixed`
  descendants (the host's own comment requires fixed overlays inside the composer to portal
  to `document.body`). The choice-card lightbox is now rendered with `createPortal(…,
  document.body)`, so the enlarged image is no longer clipped to the bottom half of the
  window; wheel/double-click zoom now anchors the cursor to the image's actual layout
  top-left (overlay padding, the caption, and the zoom bar no longer skew the zoom).
- **Native-aligned theme**: the choice card now matches the native `ask_user_question`
  card (card chrome, option rows, number chips, checkboxes, "Recommended" badge, footer
  outline/primary buttons, custom-answer field), including the native hover/disabled
  state conventions. Image-card behaviors: the recommended option is preselected in
  single-select when exactly one option carries the `(Recommended)` marker; its badge
  sits on its own line under the image name; the custom-answer row highlights only while
  focused (with no option chosen) or once text has been typed.
- Tested on DSH `0.2.0-rc.2` (PendingQuestion cancel→dismiss adaptation): since 0.6.5 the
  choice-card entry is adapted to the 0.1.2-rc.1 protocol (the `conversation.composer` chain
  selector receives a single `pendingInteraction` (the native `PendingQuestion`), and answers
  go through `.answer({answers})` / `.cancel()`); **since 0.7.0, DSH 0.2.0 removed
  `PendingQuestion.cancel()` (replaced by `dismiss()` + `dismissal: 'hide'|'cancel'`), and this
  plugin adapts accordingly: the claim guard no longer requires `cancel` (compatible with both
  versions); dismissing the whole question batch prefers `cancel` and falls back to `dismiss`
  when missing; when `dismissal === 'hide'` (callId present — dismiss only hides the panel and
  does not end the request) the card shows an in-place hint asking the model to ask again
  instead of throwing or auto-resending**; since 0.6.6 the tests bundle their own
  react/react-dom and no longer depend on the host installation layout.
- The `data-chat-flow` container, the `dshimg:` placeholder protocol, and the lightbox —
  all anchors the chat image zoom relies on — were verified one by one against
  `dsh-client-ui-chat` in 0.1.2-rc.1; since 0.7.0 the generic chat image zoom is handed back
  to the native lightbox (provided natively by DSH 0.2.0's `dsh-client-ui-attachment`).
- Since 0.7.1, DSH 0.2.0's content-addressed attachment ids (`sha256:<64 hex>`) are supported:
  the `dshimg:` bubble-echo regex accepts `:`; when the in-memory registry is empty (historical
  messages / after a restart), `/attachment/<id>` reads the normalized object directly from
  attachment storage instead of returning 404.
- Since 0.7.4, re-verified against the DSH `0.2.2-rc.5` package tree (2026-11-28): every host API
  the plugin uses (`ctx.tools.register` / `ctx.userQuestions.ask` / `ctx.webServer.register` prefix
  routes / `ctx.attachments.readImage` + `imageHostPath` / `ctx.llm.resolveModelInfo` /
  `agent/pre-step` / session `ownEvents` + `append` + `deriveEventMessage` + the `image/offload`
  event; client-side `slots` / `locale` / the `conversation.composer` slot) is present with
  unchanged signatures.
- Since 0.7.5, adapted to DSH `0.3.0-rc.3` (2026-12-17): UI copy and the user-image placeholder
  are now English (`📷 Image sent by the user (name) dshimg:<attachmentId>`); the choice-card
  primary button / selected states use the `--dsw-alias-button-primary-*` and
  `--dsw-alias-label-primary*` theme tokens, the card shadow uses `--dsw-elevation-panel`,
  and the injected `<style>` content is refreshed on hot reload.
- Plain-text questions are unaffected (handed to the native UI).
- Depends on the client services `slots` / `locale`.

## Related plugins

This plugin is part of **Pasumao's dsh plugin ecosystem**; the published plugins in the
series can be used together:

| Plugin (npm) | GitHub | Description |
|---|---|---|
| [dsh-notify](https://www.npmjs.com/package/dsh-notify) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-notify) | Native Windows notifications |
| [dsh-plugin-dev-kb](https://www.npmjs.com/package/dsh-plugin-dev-kb) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-dev-kb) | Plugin development knowledge base (full mirror of the official docs + skill) |
| [dsh-plugin-table-zoom](https://www.npmjs.com/package/dsh-plugin-table-zoom) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-table-zoom) | Floating viewer for long chat tables + one-click copy as Markdown |
| [dsh-plugin-windows-guard](https://www.npmjs.com/package/dsh-plugin-windows-guard) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-windows-guard) | Windows environment safeguards: rules skills + garbled-text detection / dangerous-write blocking / encoding diagnosis & repair |
| [dsh-plugin-context-trim](https://www.npmjs.com/package/dsh-plugin-context-trim) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-context-trim) | Per-session injection gate: trim skills / tools / prompt sections per session |
| [dsh-plugin-future-session](https://www.npmjs.com/package/dsh-plugin-future-session) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-future-session) | Real/future sessions: tool calls are executed by a future session inheriting the full context; the main context keeps only "one call + one conclusion" |
| [dsh-plugin-agentos](https://www.npmjs.com/package/dsh-plugin-agentos) | [GitHub repo](https://github.com/Pasumao/dsh-plugin-agentos) | Agent OS scheduling gateway: concurrency / queues / retries / graceful shutdown + mixed-channel smart scheduling |

> For the rest of the series, see [Pasumao · dsh plugins](https://github.com/Pasumao);
> if you find them useful, feel free to give a ⭐ on GitHub.

## AI generation disclosure

The code and documentation were generated with AI assistance (DeepSeek Harness), and all
of it has undergone human review and verification on a live instance
(`npm run smoke`: selfcheck + full server-side pipeline with a fake ctx + fake client
rendering).

## License

[MIT](./LICENSE)
