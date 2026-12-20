import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { WebSocketServer } from 'ws'
import * as Y from 'yjs'
import * as sync from 'y-protocols/sync'
import * as presence from 'y-protocols/awareness'
import * as enc from 'lib0/encoding'
import * as dec from 'lib0/decoding'

const types = { js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', woff: 'font/woff' }
const server = createServer(async (req, res) => {
  const file = req.url.split('?')[0]
  try {
    if (file !== '/' && !/^\/[\w.-]+\.(js|css|woff2?)$/.test(file)) throw Error()
    const data = await readFile(file === '/' ? 'index.html' : 'dist' + file)
    res.writeHead(200, { 'Content-Type': file === '/' ? 'text/html; charset=utf-8' : types[file.split('.').pop()] })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})

const rooms = new Map()
const packet = (kind, write) => {
  const out = enc.createEncoder()
  enc.writeVarUint(out, kind)
  write(out)
  return enc.toUint8Array(out)
}

function createRoom(name) {
  const doc = new Y.Doc()
  if (name === 'kyoto') doc.getText('body').insert(0, `Weekend in Kyoto

Two days on foot, with plenty of time for coffee and getting lost. Let’s keep the mornings slow and leave the afternoons open.

Saturday · East side
• Walk the Philosopher’s Path before breakfast
• Stop for matcha near Nanzen-ji
• Browse the bookshops along the Kamo River

Sunday · West side
• Take the early train to Arashiyama
• Pack a picnic for the riverbank
• Pick up tea to bring home`)
  const awareness = new presence.Awareness(doc)
  awareness.setLocalState(null)
  const peers = new Map()
  function broadcast(data, origin) {
    for (const ws of peers.keys()) if (ws !== origin && ws.readyState === 1) ws.send(data)
  }
  doc.on('update', (update, origin) =>
    broadcast(packet(0, out => sync.writeUpdate(out, update)), origin))
  awareness.on('update', ({ added, updated, removed }, origin) => {
    const owned = peers.get(origin)
    added.forEach(id => owned?.add(id))
    removed.forEach(id => owned?.delete(id))
    const delta = presence.encodeAwarenessUpdate(awareness, [...added, ...updated, ...removed])
    broadcast(packet(1, out => enc.writeVarUint8Array(out, delta)), origin)
  })
  return { doc, awareness, peers }
}

const sockets = new WebSocketServer({ server, maxPayload: 4 * 1024 * 1024 })
sockets.on('connection', (ws, req) => {
  const name = /^\/sync\/([a-zA-Z0-9_-]{1,64})$/.exec(req.url)?.[1]
  if (!name) return ws.close(1008)
  if (!rooms.has(name)) rooms.set(name, createRoom(name))
  const { doc, awareness, peers } = rooms.get(name)
  peers.set(ws, new Set())
  ws.on('error', () => ws.terminate())
  ws.on('close', () => {
    presence.removeAwarenessStates(awareness, [...peers.get(ws)], ws)
    peers.delete(ws)
  })
  ws.on('message', data => {
    try {
      const input = dec.createDecoder(data)
      const kind = dec.readVarUint(input)
      if (kind === 0) {
        const reply = packet(0, out => sync.readSyncMessage(input, out, doc, ws))
        if (reply.length > 1) ws.send(reply)
      } else if (kind === 1) {
        presence.applyAwarenessUpdate(awareness, dec.readVarUint8Array(input), ws)
      }
    } catch {
      ws.close(1003)
    }
  })
  // Both ends request missing updates, including edits made during a partition.
  ws.send(packet(0, out => sync.writeSyncStep1(out, doc)))
  const ids = [...awareness.getStates().keys()]
  ws.send(packet(1, out => enc.writeVarUint8Array(out, presence.encodeAwarenessUpdate(awareness, ids))))
})
server.listen(Number(process.env.PORT ?? 3000), () => console.log('Listening on', server.address().port))
