# Folio Live

A small multi-user plain-text editor built with CodeMirror 6, Yjs and WebSockets. Share a room link to edit together, see remote selections and undo your own changes.

## Project retrospective

I built Folio Live with CodeMirror, Yjs, and a Node.js WebSocket server. I chose a CRDT so people could keep typing during a connection drop. Each browser applies edits immediately. When it reconnects, it exchanges missing updates with the server. I kept cursor positions and selections separate from the document because they only matter while someone is editing.

The most revealing test involved two people replacing the same letter while offline. After reconnecting, both saw the same text, but it contained both replacements. Yjs resolved the ordering correctly. Deciding which letter belonged in the sentence still required human judgment.

Mobile testing exposed two problems. My browser test timed out because it looked for the document title in a header hidden on smaller screens. I changed it to check the editable text directly. I also saw two collaborators with identical badges, so I used client IDs to break color ties in each room.

I’d prioritize persistence. A server restart clears every room, and closing an offline tab loses unsent edits. I’d store updates on the server, cache pending edits in the browser, and test recovery after restarting both. Before opening the editor to public use, I’d add authentication and document permissions.

## Run locally

Use Node.js 22 and npm.

```sh
git clone https://github.com/avadhpatel1508/folio-live.git
cd folio-live
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000) in two tabs. The default room contains an editable sample itinerary. **New document** opens a blank room in a new tab. **Copy link** shares the current room. For another device on a trusted network, use the server's reachable hostname in place of localhost. Set `PORT` to change the listening port.

The first line doubles as the title. Lines above bullet lists appear bold. Download exports plain UTF-8 text. Keep a copy before stopping the server.

## How merging works

Each tab holds a Yjs document with one shared Y.Text. CodeMirror applies keystrokes locally without waiting for a round trip. The Node server keeps a replica per room and forwards binary updates to the other sockets. Browser-to-browser broadcast is disabled so even two tabs exercise the WebSocket path.

- Inserted content has stable IDs based on a client ID and logical clock. Yjs uses neighboring IDs and deterministic tie-breaking to order concurrent inserts. Deletes target known content by identity.
- On connection both sides exchange state vectors describing what they already have and send missing changes. Updates can arrive out of order or more than once. Replicas converge once they receive the same changes.
- For example, two offline users replace the middle letter of `abc` with `X` and `Y`. Both delete the original `b`. The merged text can be `aXYc` or `aYXc`. Everyone sees the same order, but a human still has to decide which replacement makes sense.
- Undo tracks local editor transactions. Names, cursors and selections travel separately through the awareness protocol and expire on disconnect or timeout.

## Limits

This is a trusted-network demo. Anyone who can reach a room can read and edit it. There are no accounts, access checks or rate limits. The server listens on all interfaces. Use authentication, origin checks, TLS and resource limits before exposing it publicly.

Rooms live in one process with no eviction, disk storage or cross-server replication. Closing an offline tab loses its unsent work. Restarting the server clears its state. Open clients may repopulate rooms on reconnect, including duplicating the freshly seeded sample. Connected indicates a sync handshake, with no durability guarantee.

Designed for short notes. Incoming WebSocket messages are capped at 4 MiB, so a large paste or accumulated history can prevent synchronization. The editor recomputes formatting and counts across the document on each change.

## Verify

`npm test` starts an ephemeral server and tests live updates, concurrent offline replacements, reconnection, late joins and room isolation.

For the optional desktop and mobile viewport test, install Google Chrome and run `npm run build` first. Then use `BROWSER_TEST=1 npm test` on macOS/Linux or `$env:BROWSER_TEST='1'; npm test` in PowerShell. Playwright opens two independent browser contexts, checks presence, edits from both sides and verifies local undo. Screenshots stay in the working directory.

The client bundles Manrope from Fontsource and Lucide icons. Their licenses ship with the respective npm packages.
