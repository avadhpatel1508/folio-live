# Folio Live

A collaborative plain-text editor for short, shared notes. Open the same link in two browsers to write together, see each other’s selections and undo your own edits. If the connection drops, keep the tab open and keep typing. Yjs merges the changes when the connection returns.

[Setup guide](SETUP.md) · [Architecture](#architecture) · [Conflict resolution](#conflict-resolution) · [Interface design](#interface-design) · [Tests](#testing) · [Limits](#limits-and-next-steps)

> **Demo storage** — Documents live in server memory. Download a text copy before stopping the server. Anyone who can reach a room can edit it.

## Quick start

Use Node.js 22, npm and Git.

```sh
git clone https://github.com/avadhpatel1508/folio-live.git
cd folio-live
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000/) to edit the sample itinerary. Choose **New document** for a blank room, then **Copy link** and open it in a second tab. Once both tabs show **Connected**, type in either one.

See [SETUP.md](SETUP.md) for port configuration, testing across devices, development commands and troubleshooting.

![Folio Live on desktop showing the sample itinerary, connection status and editing controls](docs/desktop.png)

## Architecture

Each browser edits a local copy of the document. This keeps typing responsive during network delays. One Node.js process serves the interface, holds a copy of each room and relays binary updates to connected peers.

```mermaid
flowchart LR
    A["Browser A · CodeMirror + Yjs"] <-->|WebSocket| R["Node.js · /sync/demo"]
    B["Browser B · CodeMirror + Yjs"] <-->|WebSocket| R
    R --- D["Y.Doc · shared text"]
    R --- P["Awareness · cursors and selections"]
```

### From keystroke to remote edit

1. **Join a room.** The browser reads the room ID from the URL. For example, `/?room=demo` connects to `/sync/demo` on the same host. Room IDs accept 1–64 ASCII letters, digits, underscores or hyphens. The default room, `kyoto`, starts with the sample text.
2. **Exchange missing changes.** Both sides send state vectors, compact summaries of the updates they already know about. Each side replies with the changes the other needs.
3. **Apply the edit locally.** The `y-codemirror.next` binding turns a CodeMirror edit into a transaction on the shared `Y.Text` named `body`.
4. **Propagate the update.** The browser sends the binary update through `y-websocket`. The server applies it to that room’s document and forwards it to the other connected peers. Their bindings update the visible text.
5. **Reconnect.** A returning client repeats the two-way exchange. Edits from the disconnected tab and edits made by everyone else can both travel during this step.

The server uses `ws` for transport, `lib0` for binary encoding and `y-protocols` for sync and awareness. Message type `0` carries document synchronization. Type `1` carries temporary presence data. Closing a connection removes its tracked participants from the room’s presence list.

## Conflict resolution

Folio uses the Yjs **conflict-free replicated data type (CRDT)** for text. Each writer can edit independently without waiting for the server to assign a global order to keystrokes. That makes temporary disconnection a normal part of the editing model.

Yjs gives inserted content stable identities using a client ID and a logical clock. Inserts reference neighboring content. Deletes target the content the writer saw. Concurrent inserts at the same location follow deterministic ordering rules, so replicas with the same updates converge even if messages arrive in different orders or more than once.

### When two writers replace the same letter

| Step | Writer A | Writer B |
| --- | --- | --- |
| Start with the same text | `abc` | `abc` |
| Disconnect and replace `b` | `aXc` | `aYc` |
| Reconnect, one possible result | `aXYc` | `aXYc` |

Both writers deleted the same original letter. Each inserted a distinct replacement, so both replacements survive. The other valid outcome is `aYXc` on **both** screens. The ordering depends on the operation identities. A writer still has to decide whether the sentence should contain X, Y or both.

**Undo** uses a local Yjs undo manager. Undoing a local insertion produces a new shared change while preserving independent edits from other writers. Cursor movement and text selection stay outside the shared text history.

## Interface design

The document occupies the center of the screen. Connection status, participant badges and sharing stay in the header so writers can check who is present without leaving the page.

| Interaction | Design choice |
| --- | --- |
| Title and sections | The first line supplies the title. A line above a list beginning with `•` appears bold. These styles are derived from plain text. |
| Presence | Temporary bird names and colors distinguish collaborators. Client IDs break color ties while colors remain available. |
| Reading size | Zoom ranges from 80% to 160%. Click the percentage to reset it. Zoom affects only the current browser. |
| Export | Download creates a UTF-8 text file. The footer shows word and character counts. |
| Narrow screens | The header hides the duplicate title and some button labels collapse to icons, leaving more space for the document. |

<details>
<summary>View the mobile layout with two collaborators</summary>

<img src="docs/mobile.png" width="375" alt="Mobile editor with two participant badges and a compact toolbar">

</details>

The client bundles Manrope through Fontsource and uses Lucide icons. Their licenses are included in the respective npm packages.

## Project files

| File | Responsibility |
| --- | --- |
| [server.js](server.js) | HTTP assets, WebSocket connections, room state and message forwarding |
| [client.js](client.js) | CodeMirror, Yjs bindings, presence, undo, sharing and text export |
| [index.html](index.html) | Editor shell, toolbar and status elements |
| [style.css](style.css) | Document typography, layout and responsive controls |
| [test.js](test.js) | WebSocket integration test and optional Chrome test |
| [package.json](package.json) | Dependencies and scripts for building, starting and testing |

## Testing

Run `npm test` to check concurrent offline replacements, reconnection, late joins and room isolation. Browser-to-browser broadcasting is disabled so the tests exercise the WebSocket server even on one machine.

The [optional Playwright test](SETUP.md#run-the-tests) opens two isolated Chrome contexts and checks editing in both directions, participant badges, local undo and horizontal overflow. It uses desktop and mobile viewport sizes.

Two issues surfaced during browser testing. The first mobile check waited for a hidden header title, so it now checks the editable document directly. Two collaborators also received identical badges. The client now uses a consistent ordering of client IDs to decide who changes colors.

## Limits and next steps

| Current behavior | Improvement |
| --- | --- |
| Restarting clears server memory. An open tab can repopulate a room and duplicate the seeded sample. Closing an offline tab loses unsent edits. | Persist Yjs updates and snapshots, cache pending edits in the browser and test recovery after a restart. Seed samples only for new documents. |
| The server listens on all interfaces. Room links grant access to anyone who can reach them. | Keep the demo on a trusted network. Before public use, add authentication, room permissions, origin checks, TLS and rate limits. |
| Rooms remain in one process indefinitely. Separate server instances do not share updates. | Evict idle rooms after saving their state and coordinate updates across processes. |
| Incoming WebSocket messages are capped at 4 MiB. Large updates can fail to sync. Formatting and counts scan the text on each edit. | Add visible size warnings, split large transfers and update formatting and counts incrementally. |

**Connected** means the sync handshake completed. The editor has no durable save confirmation.
