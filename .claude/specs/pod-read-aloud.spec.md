# [POD-READ-ALOUD] Read aloud for chat replies — development specification

**Source:** Pierre's request in the pod session, 2026-12-17, his answers to two intake rounds, and a Claude Desktop screenshot of its "Read aloud" row action · **Author:** pod · **Date:** 2026-12-17
**Status:** accepted by Pierre 2026-12-17 (holder row only); Amendment 1 (AC-13 to AC-17) chosen by Pierre 2026-12-17; both panel-reviewed (first pass) with findings folded in; first build on feat/read-aloud, code-reviewed (Opus), fixes in 740cd045476; Amendment 2 (AC-18 to AC-24) requested by Pierre 2026-12-31 through Forge (REQ-forge-auto-read-aloud-2026-12-31), built and merged in 5059db4dc69, tested by Pierre with real audio 2026-12-31

## 1. Summary & intent

Pierre wants to hear an Orca reply instead of reading it. A speaker button sits in the reply's row actions, next to the "Scroll this message to top" button, and reads aloud only the row that the top button jumps to. It should look and act like Claude Desktop's "Read aloud": a speaker icon with the tooltip "Read aloud".

Pierre's request named Parakeet, but Parakeet is speech-to-text only (Orca runs it through `transcribe-cpp`, `package.json:404-410`), and Orca has no text-to-speech engine. Intake decisions (Pierre, 2026-12-17):

- **Engine: OpenAI text-to-speech (cloud)**, using the OpenAI key slot that cloud dictation already uses.
- **Client data ruling:** sending chat replies to OpenAI only to be spoken is allowed in every repo, client repos included. This is a new exception to the CLAUDE.md client-models rule (D16/D17), recorded here; Pierre to add it to CLAUDE.md.
- **Content:** read prose and list text; silently skip code blocks, tables and bare URLs.
- **Controls:** a play/stop toggle. Starting another reply stops the current one. Voice and speed live in Settings → Voice.
- **Extra:** highlight the sentence being spoken.

**Acceptance criteria:**

- [ ] AC-1: Every assistant row that shows the "Scroll this message to top" button and has non-empty `words` also shows a "Read aloud" button directly before it, in the desktop app only. The button uses lucide `Volume2` with tooltip and aria-label "Read aloud", and the same classes as the scroll-to-top button (`NativeChatAgentControls.tsx:68`), so it is reachable by Tab and toggles on Enter or Space. Image-only rows and the web/paired-browser shell get no button.
- [ ] AC-2: Read aloud speaks the text of that one row, as displayed: the holder row that `scrollToTop` targets (`use-native-chat-row-navigation.ts:7-11` scrolls `rowRef`). Earlier prose rows of the same turn, tool runs, handoff cards and the row actions are not spoken. Folded bot answers are read as shown.
- [ ] AC-3: These are skipped with no spoken note: code blocks, tables, math (`.katex`), images, links whose text is a bare URL, and anything Find skips (`.sr-only`, `[hidden]`, `[data-native-chat-find-skip]` and invisible elements; `native-chat-find-visibility.ts:110`). Inline code, link text, list items and headings are read. If nothing remains (the reply is all code or tables), no request is made and a toast says "Nothing to read aloud".
- [ ] AC-4: While a reply plays (or its first sentence loads), its button shows lucide `Square` with the label "Stop reading". Clicking it pauses the audio and restores the speaker icon in the same click handler, without waiting for the IPC cancel.
- [ ] AC-5: Starting Read aloud on reply B while reply A plays stops A first. At most one reply plays at a time, and audio from a stopped or superseded request never plays (generation token, §4).
- [ ] AC-6: The sentence being spoken has the `orca-read-aloud` CSS highlight. The highlight moves when the next sentence's audio starts and is cleared when playback stops or ends. Where a find match overlaps it, the find match shows on top.
- [ ] AC-7: Playback continues if the row scrolls out of the virtualized window. When the row remounts during playback, the current sentence highlight returns.
- [ ] AC-8: Starting dictation or switching the active chat tab stops playback.
- [ ] AC-9: With no OpenAI key saved (the state on Pierre's Mac today: `~/.orca/openai-speech-token.enc` is absent), clicking Read aloud makes no request to OpenAI. It shows a toast, "Add an OpenAI key in Settings → Voice to read replies aloud", whose action opens Settings at the Voice pane.
- [ ] AC-10: Settings → Voice has a "Read aloud" section, shown whether or not dictation is enabled, containing:
  - an OpenAI key status row with Add, Change and Remove, reusing the existing key dialog;
  - a voice picker, default `marin`;
  - a speed choice: 0.75×, 1×, 1.25×, 1.5× or 2×, default 1×.

  A speed change applies immediately to the playing audio. A voice change applies to sentences requested after the change.

- [ ] AC-11: The API key never reaches the renderer or preload. Synthesis runs in the desktop main process. Any failure (no key, offline, rate limit, a prefetch failing mid-play, the key removed mid-play) stops playback and shows a toast with the provider's message, passed through `sanitizeOpenAiTranscriptionErrorMessage` (`openai-transcription-client.ts:19`).
- [ ] AC-12: No request's text exceeds 4096 characters, OpenAI's `input` maximum per its API reference. A longer sentence is split at the last whitespace before 4096, or at 4096 if there is none.

**Amendment 1 (Pierre, 2026-12-17: "select the model and provider for the readback"; built after the first build):**

- [ ] AC-13: The Settings → Voice "Read aloud" section has a **Provider** choice: "OpenAI" (default) or "OpenAI-compatible server". It is stored as `readAloudProvider?: 'openai' | 'openai-compatible'`; absent means `'openai'`.
- [ ] AC-14: With OpenAI selected, a **Model** choice offers `gpt-4o-mini-tts` (default), `tts-1` and `tts-1-hd`. It is stored as `readAloudModel?`. The voice picker lists only the voices that model supports:
  - `tts-1` and `tts-1-hd`: `alloy, ash, coral, echo, fable, onyx, nova, sage, shimmer`;
  - `gpt-4o-mini-tts`: all 13 voices.

  If the saved voice isn't valid for a newly chosen model, the picker falls back to `coral`, which every model supports. The voice lists come from OpenAI's text-to-speech guide and API reference, checked through context7 on 2026-12-17.

- [ ] AC-15: With "OpenAI-compatible server" selected, the section shows that server's base URL and model, plus Set up, Change and Remove actions. These open a dialog with base URL, model, API key (optional) and voice fields. Voice is free text, because Orca cannot list another server's voices. The setup is saved encrypted in its **own** file, `openai-compatible-tts-provider.enc`. This is separate from the transcription provider, because that slot holds a transcription model.
- [ ] AC-16: Saving the compatible-server dialog verifies the setup: Orca sends one short synthesis request ("Read aloud is ready."). The dialog saves only if that returns audio, and it plays that audio. On failure the dialog shows the provider's message, sanitized, and saves nothing.
- [ ] AC-17: Requests to a compatible server go to `<base>/audio/speech`. Orca accepts a base URL such as `http://localhost:8880/v1` or the full `.../audio/speech` URL. It rejects credentials embedded in the URL, the same rules as `openAiCompatibleTranscriptionUrl` (`src/shared/speech/openai-compatible-endpoint.ts`). The key is sent only to the host it was saved for: a blank key on Change keeps the saved key only while the endpoint is unchanged, mirroring `resolveOpenAiCompatibleSpeechProviderInput`. AC-11 and AC-12 apply unchanged.

**Amendment 2 (Pierre, 2026-12-31, relayed by Forge, `REQ-forge-auto-read-aloud-2026-12-31`): read replies automatically.** This takes "auto-reading new replies" out of §10.

- [ ] AC-18: The composer under-row of a structured chat has a "Read replies automatically" switch beside the show/hide Read aloud switch. It is off in every chat, is never saved, and is on in at most one chat at a time. Terminal sessions, terminal-backed chat views, bot group rooms, a chat still being created and the web shell do not get it. Like the show/hide switch, it needs Settings' composer details row to be on.
- [ ] AC-19: With the switch on, when a turn completes, its final reply (the row that holds the turn's actions) is read with the existing player, once its words have finished fading in, even if that row is scrolled out of view.
- [ ] AC-20: Turning the switch on never reads an older reply. A reply already being written is read when its turn ends. Stopped, superseded and failed turns, and a rewind to an older turn, read nothing.
- [ ] AC-21: Leaving the chat (another tab, workspace or view, or closing it) stops automatic speech and turns the switch off. Focusing another pane while the chat stays on screen does not.
- [ ] AC-22: When Orca's window loses focus, automatic speech stops at once and the switch stays on. A turn that ends while Orca is unfocused is never read. The next one that ends with Orca focused is. Focusing a browser pane inside Orca is not losing focus.
- [ ] AC-23: Automatic reading makes no toast for a reply with nothing to say, and stays silent during dictation. With no speech provider set up, the switch turns itself back off and shows the existing "Add an OpenAI key" message.
- [ ] AC-24: Speech started with the row's Read aloud button behaves as before, and an automatic reading never cuts it off. Hiding that button does not affect the automatic switch.

## 2. Classification

- **Kind:** enhancement.
- **Layer/owner:** renderer native-chat row actions and settings; main-process speech service and lazy IPC group; preload speech bridge. All of it is in this fork.
- **Fixable in this repo?** Yes. This is a fork-only feature: keep it in new files with one-line touch points in upstream files, so upstream merges stay small.

## 3. Affected files / modules

New files (kebab-case, matching the folders):

- `src/main/speech/openai-speech-synthesis.ts`
  - POSTs `{ model: 'gpt-4o-mini-tts', voice, input, response_format: 'mp3' }` to `https://api.openai.com/v1/audio/speech` through `getMainHttpClient().fetch` (`src/main/network/http-client.ts:78`; it returns a standard `Response`, so call `arrayBuffer()`).
  - Uses Bearer auth with no shared-session cookies, as `postOpenAiTranscription` does (`openai-transcription-client.ts:70-80`).
  - Reads the key with `readOpenAiSpeechApiKey` (`openai-api-key-store.ts:104`) and throws before any fetch if there is none.
  - Keeps a `requestId → AbortController` map for cancelling.
- `src/renderer/src/components/native-chat/read-aloud/read-aloud-text.ts`: the pure functions `extractReadAloudSentences(root)` and `splitForSynthesis(text)` (§5). The committed test covers these (§6).
- `src/renderer/src/components/native-chat/read-aloud/read-aloud-player.ts`: a module-level player outside React. It holds state, the generation token, prefetch, `HTMLAudioElement` playback and the highlight painting, plus a subscribe API for the button.
- `src/renderer/src/components/native-chat/read-aloud/NativeChatReadAloudButton.tsx`: the row action, covering the icon, the tooltip, the toggle and the `attachRow` mount/unmount effect.
- `src/renderer/src/components/settings/voice/VoiceReadAloudSettings.tsx`: the Settings → Voice section.

Touch points in upstream files:

- `src/renderer/src/components/native-chat/messages/actions/NativeChatAgentControls.tsx:65-79`: render the button just before the scroll-to-top `<Tooltip>`. Pass it in through a `readAloud?: React.ReactNode` slot built by the row, following the `action` prop pattern at `:29`.
- `src/renderer/src/components/native-chat/messages/rows/NativeChatAssistantMessageRow.tsx:143-148`: build `<NativeChatReadAloudButton messageId={message.id} rowRef={rowRef} />` when `words.length > 0` and `window.api.speech.synthesize` exists.
- `src/main/ipc/speech.ts`, inside `registerSpeechHandlers` next to the OpenAI key handlers at `:85-96`:
  - add `speech:synthesize` `{ requestId, text, voice }` → `ArrayBuffer`;
  - add `speech:cancelSynthesis` `requestId`.

  This is the same pair shape as `speech:cleanUpDictation` / `speech:cancelDictationCleanup` (`:51-81`). Use `abortWhenRendererGone` (imported at `:10`) so a closed window cancels in-flight requests. Reject text over 4096 characters and any voice not in the allowed list.

- **`src/main/ipc/lazy-speech-handlers.ts:7-25`:** add `'speech:synthesize'` and `'speech:cancelSynthesis'` to `SPEECH_IPC_CHANNELS`. Without this, Electron throws "No handler registered" (panel finding F1). The first click loads the speech group as a unit, which is acceptable.
- `src/preload/api/speech/speech-bridge.ts` and `src/preload/api/speech/speech-api.ts`: add `synthesize?` and `cancelSynthesis?` as optional methods, the same way `cleanUpDictation?` is optional (`speech-api.ts:43,48`), because the web client (`src/renderer/src/web/preload-api/agents/web-speech-api.ts`) does not provide them.
- `src/shared/speech/speech-types.ts:115-149` (`VoiceSettings`): add the optional fields `readAloudVoice?: string` (absent means `'marin'`) and `readAloudSpeed?: number` (absent means 1). No defaults change. The loader keeps unknown voice fields: `src/main/persistence/loading-store/profile-loading/normalize-loaded-global-settings.ts:95-97` spreads the stored voice object over the defaults.
- `src/renderer/src/components/settings/voice/VoicePane.tsx`: mount `VoiceReadAloudSettings` in the pane's top-level column (`:278`), outside the dictation-enabled gate. Reuse `openOpenAiDialog(null)` (`:147-151`) for Add and Change, so there is only one key dialog.
- `src/renderer/src/components/dictation/DictationController.tsx:210` (`startDictation`, the single start point): call `readAloudPlayer.stop()` first.
- Chat-tab switch: the player subscribes to the active native-chat session in the store (`appStoreActions` / `useAppStoreKey` per `src/renderer/src/store/AGENTS.md`) and stops when it changes.
- Toasts: use sonner `toast.error(message, { action })`, and use `openVoiceSettings()` from `src/renderer/src/components/dictation/dictation-toasts.ts:8` for the AC-9 action.
- `src/renderer/src/components/native-chat/viewport/find/native-chat-find.css`: add the `::highlight(orca-read-aloud)` rule beside the find rules, using the same `html.native-shell` / `html.web-shell` scoping.
- `src/renderer/src/components/settings/voice/voice-pane-search.ts`: add "read aloud" and "text to speech" search terms.
- i18n: see §7.

## 4. Change approach (design)

**Text source.** Speech and highlight both come from the rendered DOM, extracted at click time. The extractor reads the row's markdown container, found as `rowRef.current.querySelector('[data-native-chat-find-entry]')`. It searches within the row, never the whole document, because the same id appears on other row types and on split panes.

A `TreeWalker` collects text nodes and rejects any node that is:

- inside `pre`, `[data-native-chat-code-block]` (`NativeChatCodeBlock.tsx:66`), `table` or `.katex`;
- inside the Find skip selector (`.sr-only, [hidden], [data-native-chat-find-skip]`) or failing `checkVisibility({ visibilityProperty: true })`, as Find does (`native-chat-find-visibility.ts:110-124`);
- inside `img` or `svg`;
- inside an `a` whose text starts with `http://` or `https://`.

Block elements (`p`, `li`, `h1`–`h6`, `blockquote`) end a sentence. Within a block, `Intl.Segmenter(undefined, { granularity: 'sentence' })` splits the text, and each sentence keeps the `Range`s that cover it. Using the DOM rather than the `markdown` prop means what is spoken matches what is shown and highlighted, with no markdown-to-DOM mapping.

**Settled DOM only.** The paced renderer can still be revealing words, wrapped in `[data-word-group]` spans, just after a turn ends (`use-native-chat-paced-text.ts:302-332`). The button is disabled while the row contains `[data-word-group]`. The sentence texts are frozen at click time.

**Re-deriving ranges.** On remount (AC-7), or when a stored `Range` has collapsed or disconnected, the player re-runs the extractor on the current row. If the texts still match, it re-paints sentence `i`. If they differ (the content changed), it keeps playing the frozen texts and drops the highlight.

**Highlight.** Use the CSS Custom Highlight API, which `src/renderer/src/lib/text-search/dom-text-search-highlights.ts` already uses to paint find results without touching React-owned DOM. Register one `Highlight` named `orca-read-aloud` with a priority below the find highlights. Style it with `color-mix(in srgb, var(--accent) 60%, transparent)` (`--accent` is defined for both themes, `main.css:389,587`) and check that it reads in light and dark. There is no animation, so reduced motion needs nothing.

**Player.** A module singleton, outside React:

- **State:** `idle | loading | playing`, plus `messageId`, the frozen `sentences`, `sentenceIndex` and `generation`.
- **Click:** bumps `generation`, stops any audio and requests sentence 0. Each IPC reply is tagged with its generation, and replies from an older generation are discarded.
- **Prefetch:** when sentence `i` starts playing, the player requests sentence `i+1`, so there are no gaps.
- **Playback:** `new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' })))`, the pattern the microphone test uses (`use-voice-microphone-test.ts:137`). It sets `playbackRate = readAloudSpeed` and leaves `preservesPitch` at its default. Speed is applied on the client, so it works whatever the model supports and changes take effect at once.
- **Cleanup:** object URLs are revoked on end or stop, and stop cancels in-flight requests with `speech:cancelSynthesis`.
- **Row attachment:** `NativeChatReadAloudButton` calls `attachRow(messageId, rowRef.current)` on mount and `attachRow(messageId, null)` on unmount. Detaching clears the highlight but not the audio.

A throwaway model of these transitions explored 34,126 states without finding stale or ownerless audio. It covered two replies and the click, stop, supersede, dictate, chat-switch, unmount, error, audio-end and fetch-done events.

**Model and voice.** Use `gpt-4o-mini-tts`, the cheaper OpenAI speech model and one that accepts every voice in the picker. The API reference lists the voices `alloy, ash, ballad, coral, echo, fable, onyx, nova, sage, shimmer, verse, marin, cedar`. The default is `marin` (OpenAI's guide recommends `marin` or `cedar` for best quality). Amendment 1 adds a model picker and a compatible-server provider.

**Where it runs.** Synthesis always runs in the desktop's own main process, including for chats on remote hosts: the key lives on the desktop, and the text is already in the desktop renderer. The web shell gets no button, and mobile is out of scope.

**Rejected alternatives:**

- **Spoken text from the `markdown` prop:** the highlight would need a map from markdown offsets to the DOM.
- **One request for the whole reply:** there would be no sentence timings, so no highlight, and the first sound would wait for the whole reply.
- **Web Audio decoding:** `<audio>` with a blob URL already works in this renderer and gives `playbackRate` for free.

### Amendment 1: model and provider

Anchors to the first build (`feat/read-aloud` @ `71cdb53debb`):

- `src/shared/speech/read-aloud.ts`: add `READ_ALOUD_MODELS` and `readAloudVoicesFor(model)`; `isReadAloudVoice` takes the model.
- `src/main/speech/openai-speech-synthesis.ts`: the `SPEECH_URL` and `SPEECH_MODEL` constants (`:6`, `:62`) become a resolved target.
- `src/main/ipc/speech-synthesis-handlers.ts`: holds the new compatible-provider handlers beside `speech:synthesize`.

- **New `src/main/speech/openai-compatible-tts-provider-store.ts`:** uses `createEncryptedApiKeyFileStore`, as `openai-compatible-speech-provider-store.ts:15-20` does, with the file name `openai-compatible-tts-provider.enc` and envelope prefix `orca-openai-compatible-tts:v1:`. It stores `{ baseUrl, model, apiKey, voice }` and provides read, summarize (no key), resolve-input (blank key keeps the saved key only for the same endpoint) and clear.
- **New `src/shared/speech/openai-compatible-speech-url.ts`:** `openAiCompatibleSpeechUrl(baseUrl)`. It strips a trailing `/audio/speech`, then reuses the transcription URL's validation and replaces its `/audio/transcriptions` suffix with `/audio/speech`. There is no change to the upstream file.
- **`openai-speech-synthesis.ts`:** resolves a target `{ url, model, apiKey, voice, label }` from the provider setting, as `resolveCloudTranscriptionTarget` does (`cloud-transcription-target.ts:46-68`). The OpenAI target uses `readAloudModel`. The compatible target uses the stored setup; an empty key sends no `Authorization` header.
- **IPC** (also add each channel to `lazy-speech-handlers.ts` `SPEECH_IPC_CHANNELS`):
  - `speech:getReadAloudCompatibleProvider` returns the summary or null;
  - `speech:saveReadAloudCompatibleProvider` takes the input, verifies (AC-16), saves, and returns `{ summary, audio: ArrayBuffer }`;
  - `speech:clearReadAloudCompatibleProvider`.

  `speech:synthesize` no longer takes `voice` from the renderer for the compatible provider: main reads it from the store. For OpenAI it still validates the voice against the model's list.

- **`VoiceSettings`:** adds `readAloudProvider?` and `readAloudModel?`. The compatible voice lives in the encrypted store, not in settings.
- **Preload `SpeechApi`:** the three new methods, all optional (the web shell lacks them).
- **Settings UI:** a provider radio, the model select, the voice select filtered by model, and a compatible-server row and dialog. The dialog follows `OpenAiCompatibleProviderDialog.tsx` but is a separate component, so the transcription dialog is not touched.

### Amendment 2: read replies automatically

- **Turn end:** `auto-read-aloud-turns.ts` follows the host's newest turn record (`latestTurn`). The first observation after switching on is only a baseline. If a queued message opens the next turn in the same update, the ended turn's own journal record says whether it completed. A turn's key comes only from that turn, never from the last drawn row, and a turn whose `completedAt` is before Orca regained focus is skipped.
- **State:** `auto-read-aloud.ts` is a module store holding the one chat that is on, the tracker, and the turn whose reply is waited for (30 s at most).
- **Row:** `use-auto-read-aloud.ts` runs in `NativeChatMessageList`. It finds the turn's `endsResponse` slot, pins it in the virtual window until its text is taken, and waits for `data-native-chat-message-id` with no `[data-native-chat-drawing]` (set by `NativeChatPacedMarkdown` until all the text is drawn) or `[data-word-group]` left.
- **Focus:** `lib/window-activity/use-window-active.ts`, the main process's window report, because `document.hasFocus()` goes false when an in-app browser pane has focus.
- **Player:** `startAutomatic` and `stopAutomatic`. Automatic speech skips the tab and settings watch, since the switch owns leaving. The highlight code moved to `read-aloud-highlight.ts` for the line limit.
- **Client data:** the §1 ruling covers this. Automatic reading sends more text to the speech provider than pressing the button does.
- **Test:** `auto-read-aloud-turns.test.ts` (AC-20). Naming the wrong turn would speak an old reply and send its text out.

## 5. Contracts / props / interfaces touched

- **IPC `speech:synthesize`:** `(args: { requestId: string; text: string; voice: string }) => Promise<ArrayBuffer>`. It rejects with a sanitized message when there is no key, the text is too long, the voice is unknown, the request is cancelled, or the provider returns an error.
- **IPC `speech:cancelSynthesis`:** `(requestId: string) => void`.
- **`SpeechApi` (preload):** adds `synthesize?(args): Promise<ArrayBuffer>` and `cancelSynthesis?(requestId): Promise<void>`, both optional.
- **`VoiceSettings`:** adds `readAloudVoice?: string` and `readAloudSpeed?: number`.
- **`NativeChatAgentControls` props:** adds `readAloud?: React.ReactNode`. Existing callers are unaffected.
- **`read-aloud-text`:**
  - `extractReadAloudSentences(root: Element): { text: string; ranges: Range[] }[]`
  - `splitForSynthesis(text: string, max = 4096): string[]`, whose pieces, joined, equal the input.
- **`read-aloud-player`:** `toggle(messageId, rowEl)`, `stop()`, `attachRow(messageId, rowEl | null)`, and `subscribe(listener)`, which reports `{ messageId, status }`.

## 6. Test plan

| AC                                                     | Failure it guards                                                                                              | Test                                                                                                                                                                                                                                                                                                                                                                                                                                      | Oracle                                                                                                                                                                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-2, AC-3, AC-12                                      | Code, tables, math or URLs read aloud; text dropped or duplicated across splits; a request over the API limit  | Committed: `src/renderer/src/components/native-chat/read-aloud/read-aloud-text.test.ts` (parser-like logic, which AGENTS.md allows to have a test). One jsdom fixture: two sentences, a list item, inline code, a `[data-native-chat-code-block]` block, a table, a `.katex` span, a bare-URL link, a named link and a find-skip element. Plus `splitForSynthesis` on a 9,000-character string with no whitespace and on one with spaces. | `extractReadAloudSentences` texts equal a hard-coded array, with none of the skipped strings present. Every split piece is ≤ 4096 characters and the pieces join back to the input. Reverting the skip selector fails the test.                |
| AC-9, AC-11                                            | The key leaks to the renderer, or a request is sent with no key                                                | Committed, security boundary: `src/main/speech/openai-speech-synthesis.test.ts`, with the key store mocked to report no key                                                                                                                                                                                                                                                                                                               | `synthesize` rejects, the HTTP client's `fetch` is never called, and the rejection message contains no key-like string. A static check at review: `grep -rn "readOpenAiSpeechApiKey\|Authorization" src/renderer src/preload` returns nothing. |
| End-to-end (AC-1, AC-4, AC-5, AC-6, AC-7, AC-8, AC-10) | Real audio, icon, highlight, supersede, speed and voice, and stopping on dictation, chat switch and scroll-out | Advisory, run once at the end, never a gate. A dev build with `ORCA_BACKGROUND_LAUNCH=1` and a seeded chat, using CDP screenshots of the hidden renderer (AGENTS.md); it needs Pierre's OpenAI key. Read a three-paragraph reply, scroll it out and back, start reply B, change speed, then start dictation.                                                                                                                              | The speaker icon sits left of the arrow-up. During playback the stop icon shows and one sentence is highlighted. A stops when B starts, the speed change is heard at once, and dictation stops playback.                                       |

There is no committed test for AC-5's generation token: it is a two-line comparison, and the state model in §4 checked it. Code review covers it.

Commands:

1. `pnpm test src/renderer/src/components/native-chat/read-aloud/read-aloud-text.test.ts src/main/speech/openai-speech-synthesis.test.ts --maxWorkers=2`
2. `pnpm tc:web`, then `pnpm tc:node`
3. `pnpm sync:localization-catalog`, then `pnpm verify:localization-catalogs`
4. `pnpm check:changed`, once, before pushing

**Binding corrections from the amendment review (2026-12-17). Where these conflict with the bullets above, they win:**

- **Main reads provider, model and voice (review F1).** `registerSpeechSynthesisHandlers` takes the settings store, as `registerSpeechHandlers(store, …)` does, and `synthesizeSpeech` resolves `{ url, model, apiKey, voice }` from the store's `voice` settings and the compatible store. The renderer sends only `{ requestId, text }`. Delete the `voice` argument from `speech:synthesize`.
- **Credential migration (F2).** Register `openai-compatible-tts-provider.enc` in the orcad credential-file list at `src/main/orcad/credentials/orcad-plaintext-credential-migration.ts:68`, next to the transcription provider's file.
- **Readiness gate (F3).**
  - The player's key check (`read-aloud-player.ts:261`, `getOpenAiApiKeyStatus()`) becomes a provider-aware check. Add a new IPC call, `speech:getReadAloudReadiness`, that returns `{ ready: boolean, reason: 'no-openai-key' | 'no-compatible-provider' | null }`.
  - A keyless compatible server is ready.
  - The AC-9 toast names the missing piece for the selected provider.
  - The voice fallback in `read-aloud-support.ts:14` and `VoiceReadAloudSettings.tsx:36` uses `readAloudVoicesFor(model)`.
- **Verification on save (F4).** Verify against the unsaved input. Build the target from the dialog input, not the store, with a 15 s timeout. The dialog fails closed: nothing is saved if verification fails. This is deliberately stricter than the transcription provider's check, because a read-aloud server that cannot speak is useless. Say so in a one-line code comment.
- **URL derivation (F5).**
  - `openAiCompatibleSpeechUrl` parses with `URL`. It strips trailing slashes and a trailing `/audio/speech` or `/audio/transcriptions` from the pathname, appends `/audio/speech`, and keeps the query string.
  - The same-endpoint check for the read-aloud store compares speech URLs, using its own `isSameReadAloudEndpoint`.

### Amendment 1 tests

| AC                         | Failure it guards                                                                                                 | Test                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Oracle                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| AC-17                      | The key is sent to a different host, or the URL is built wrong (`/audio/speech` twice, or credentials in the URL) | Committed (security boundary and URL parser): `openai-compatible-speech-url.test.ts` covers a base URL, a full `/audio/speech` URL, a full `/audio/transcriptions` URL, trailing slashes, a query string, and credentials in the URL. Add `openai-compatible-tts-provider-store.test.ts` (security boundary): a blank key on Change for a different host does not reuse the saved key, and the OpenAI key is never sent to the compatible URL (provider cross-wiring). | Hard-coded expected URLs. The credentials-in-URL case throws. A changed host yields an empty key. |
| AC-13, AC-14, AC-15, AC-16 | Wrong voice list, a broken save flow                                                                              | Advisory end-to-end only. Point it at a local OpenAI-compatible text-to-speech server (for example a Kokoro server on this Mac, if Pierre has one), and run `tts-1` with a voice switch.                                                                                                                                                                                                                                                                               | The audio plays; `tts-1` lists 9 voices; the invalid-voice fallback is `coral`.                   |

## 7. i18n impact

- **Row action keys:** add readable keys to the `components.native-chat` group of `src/renderer/src/i18n/locales/en.json`, the group that starts at `:23087` and holds `scrollMessageToTop` (`:23861`). The keys are `readAloud` ("Read aloud"), `stopReading` ("Stop reading"), `readAloudNoKey` (the AC-9 toast), `readAloudNothing` ("Nothing to read aloud") and `readAloudFailed` (the toast prefix).
- **Settings keys:** the extraction tooling generates hashed `auto.components.settings.VoiceReadAloudSettings.<hash>` keys from the `t()` English fallbacks. Do not hand-write them. Run `pnpm sync:localization-catalog` (`package.json:151`), then `pnpm verify:localization-catalogs`, which `check:changed` also runs.

## 8. Implementation model (complexity → tier)

- **Estimated complexity:** medium. Five new files, about 12 small touch points, one IPC pair and one player state machine.
- **Proposed model/executor:** Sonnet (claude-sonnet), with an Opus `/code-review` as the review of record. The design is fully specified, and the risky parts (key handling, stale audio, lazy IPC registration) follow existing patterns, which the spec cites. Only the DOM sentence extraction is new logic, and it has the committed test.

## 9. Open questions / spec-blocking unknowns

- **Price per reply:** not stated here. Pierre checks OpenAI's pricing page for `gpt-4o-mini-tts`. Owner: Pierre.
- **End-to-end audio check** (§6, last row): needs Pierre's OpenAI key in Settings → Voice. Owner: Pierre, at install time.
- **CLAUDE.md exception wording:** "OpenAI text-to-speech may receive client chat replies for read-aloud only". Pierre adds it, or routes it to Forge. Owner: Pierre.
- **Packaged-build checks:** an `ArrayBuffer` returned through Electron IPC arrives in the renderer as an `ArrayBuffer`/`Uint8Array` (wrap it with `new Uint8Array(...)` before `Blob` either way), and `blob:` audio plays under the production CSP. The microphone test's blob audio suggests it does. Owner: implementer, first build.

- Which compatible server Pierre will use: a local Kokoro server, janus, or another. This affects only the advisory end-to-end run. Owner: Pierre.

## 10. Out of scope / non-goals

- **Extras Pierre left unticked:** a keyboard shortcut, the mobile client, and synthesis on remote hosts.
- **Web/paired-browser shell:** the button is hidden there.
- **Pause and resume, or a scrubber:** Pierre chose a play/stop toggle.
- **Escape to stop playback.**
- **Other engines:** no local or OS voices inside Orca (a local server works through the compatible provider).
- **Word-level highlighting.**
- **Reading user messages, tool runs, reasoning rows, subagent sheets, or earlier prose rows of the same turn.**
- **Spoken placeholders** for skipped code, tables or math.
