---
description: "Three zero-token image tools for DeepSeek Harness: image choice cards, inline reply images, and saving user-sent images for blind models."
kind: "package-bundle"
---

# dsh-plugin-image-tools

A DeepSeek Harness plugin that adds three image capabilities to the Web GUI, all rendered locally with zero model tokens: image choice cards, inline images in replies, and saving user-sent images as workspace files for models that cannot see them.

This is a fork of [Pasumao/dsh-plugin-image-tools](https://github.com/Pasumao/dsh-plugin-image-tools), adapted to newer DSH releases with an English-only UI.

## Summary

| Tool | Scenario | Effect |
|---|---|---|
| `ask_user_choice` | The model asks you to pick among options with images | Web GUI renders an image choice card with zoomable thumbnails; the answer protocol is identical to the native question UI |
| `show_images` | The model shows images inside a reply | Images render inline alongside the text, click to zoom |
| `save_received_images` | You send images to a model that cannot see them | Images are saved as workspace files the model can then analyze |

Zero configuration, no API keys, no external services.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Use this package

### Install

```bash
# npm
dsh plugin --profile <your-profile> add @johncarsalade/dsh-plugin-image-tools
# or GitHub
dsh plugin --profile <your-profile> add github:johncarsalade/dsh-plugin-image-tools
```

Restart the app afterwards. The package ships its own `cordis.patch.yml`, so the row is mounted automatically.

### ask_user_choice

Image, text, or mixed options in one question, with multi-select, custom answers, skip, and `(Recommended)` markers. Image options accept local paths, http(s) URLs, or base64 data URIs.

```jsonc
{
  "questions": [
    {
      "id": "cover",
      "question": "Pick a cover image",
      "options": [
        { "label": "Deep-sea whale (Recommended)", "image": { "path": "novel/assets/covers/whale.png" } },
        { "label": "Starry sky", "image": { "url": "https://example.com/stars.png" } },
        { "label": "None of these", "description": "Select to type a custom answer" }
      ]
    }
  ]
}
// Returns: { "answers": [ { "id": "cover", "selected": ["Deep-sea whale (Recommended)"] } ] }
```

### show_images

Shows 1–9 images with optional captions; the tool returns markdown snippets the model pastes verbatim into the reply.

### save_received_images

When a text-only model receives images, a pre-step rewrite turns them into `dshimg:<id>` placeholders so the request proceeds; the model then calls `save_received_images` to write them into `received/` as workspace files.

### Configuration

None required. One optional setting controls user-sent images (profile patch by plugin id):

| `userImages` | Behavior |
|---|---|
| `auto` (default) | Vision models keep images; others get placeholders handled by `save_received_images` |
| `offload` | Let the core project images away via the official `image/offload` decision |
| `always` | Rewrite unconditionally (0.7.1-and-earlier behavior) |
| `native` | Never rewrite — hand user images back to the core entirely |

## Understand the implementation

<details>
<summary>Maintainer details — click to expand</summary>

The browser parses question frames with a strict schema that strips unknown option fields, and assistant messages offer no structured image channel — so images cannot be embedded directly. Instead the plugin smuggles a marker through the standard `detail` string field and serves image bytes itself:

```mermaid
flowchart LR
    M["model → ask_user_choice"] --> N["normalize images (path/url/data)"]
    N --> R["bytes → in-memory registry (pickId)"]
    R --> Q["userQuestions.ask — marker in detail"]
    Q --> C["client composer slot reads marker → image card"]
    C --> U["user picks → native answer protocol"]
    U --> D["registry entry freed"]
```

```mermaid
flowchart LR
    M["model → show_images"] --> W["bytes → temp cache + registry"]
    W --> MD["markdown snippets (absolute paths)"]
    MD --> P["model pastes into reply"]
    P --> R["core renderer → host /api/file channel"]
    R --> I["images render inline, click to zoom"]
```

```mermaid
flowchart LR
    U["user sends images"] --> P["pre-step rewrite (auto/always) → dshimg:id placeholders"]
    P --> L["text-only model reads the placeholder"]
    L --> T["model → save_received_images"]
    T --> S["attachments.readImage → workspace files"]
    S --> A["file/command tools analyze"]
```

Server (`lib/index.js`, zero runtime dependencies) registers the three tools, the pre-step rewrite, the image registries, and the same-origin byte routes (`/dsh-plugin-image-tools/<pickId>/<index>`, `/show/<showId>/<index>`, `/attachment/<attachmentId>`). Client (`lib/client.js`, build-free) registers a priority `conversation.composer` entry that claims questions whose `detail` carries the `<!--dsh-pick:v1:<base64url JSON>-->` marker and renders the choice card, enhances legacy inline images, and echoes `dshimg:` placeholders in user bubbles; plain-text questions fall through to the native UI untouched.

Inline images ride the host's `/api/file` channel because the alternatives fail: loopback http(s) URLs are treated as cross-site without credentials in the Desktop window (403/401), and site-relative paths are mistaken for workspace file paths.

</details>

## Further Exploration

- [Upstream project](https://github.com/Pasumao/dsh-plugin-image-tools) — this fork tracks its development.
- The git history (and [GitHub releases](https://github.com/johncarsalade/dsh-plugin-image-tools/releases)) — version history and DSH compatibility notes.

## Model Experience

The model calls the three tools as ordinary function calls and receives only text (markdown snippets, answer payloads, file paths). Image bytes are rendered by the Web GUI and never sent to a model; rendering costs zero tokens. Images the user sends are rewritten to text placeholders before reaching text-only adapters, so requests never fail with unsupported-content errors.

## Known Limitations and Deferred Work

- Each image is capped at 20 MiB; PNG, JPEG, WebP, and GIF only, validated by magic numbers.
- Choice-card bytes live in process memory until answered; inline images and attachment echoes rely on a 30-minute TTL and the browser's long-lived immutable cache for historical messages.
- Inline-image markdown references are host-local cache paths: once the temp cache is cleaned, cold re-renders of old messages lose the images (already-loaded pages keep them via the browser cache).
- Adapted and verified against DSH 0.3.0-rc.3; earlier-version compatibility notes live in the git history.

### Dev Note

- `main` tracks the upstream repository; `our-changes` is the default branch carrying the fork's work. Release versions follow `x.y.z-ours.N`.
- Local checks: `npm run selfcheck` and `npm run smoke` (server + client integration).
- Publishing: `npm publish` from a checkout of `our-changes` publishes the fork's README and code to npm under the scoped name.
