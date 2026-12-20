import '@fontsource-variable/manrope/index.css'
import './style.css'
import { createIcons, Layers, Link, Undo2, Redo2, Minus, Plus, Download, FilePlus } from 'lucide'
import { EditorView, Decoration, keymap, placeholder } from '@codemirror/view'
import { defaultKeymap } from '@codemirror/commands'
import { yCollab, yUndoManagerKeymap } from 'y-codemirror.next'
import { WebsocketProvider } from 'y-websocket'
import * as Y from 'yjs'

createIcons({ icons: { Layers, Link, Undo2, Redo2, Minus, Plus, Download, FilePlus } })
const el = id => document.getElementById(id)
const room = new URLSearchParams(location.search).get('room') || 'kyoto'
if (!/^[\w-]{1,64}$/.test(room)) location.replace('/')
const doc = new Y.Doc()
const body = doc.getText('body')
const provider = new WebsocketProvider(location.origin.replace(/^http/, 'ws') + '/sync', room, doc, { disableBc: true })
const { awareness } = provider
const colors = ['#375bd2','#b34621','#098075','#aa3672','#604cb0','#337634']
const names = ['Robin','Finch','Wren','Swift','Lark','Jay']
function people() {
  // Break color ties in client ID order so both peers don't switch at once.
  const taken = new Set()
  for (const [id, state] of awareness.getStates()) {
    if (id < doc.clientID && state.user) taken.add(state.user.color)
  }
  let index = doc.clientID % colors.length
  for (let n = 0; n < colors.length && taken.has(colors[index]); n++) {
    index = (index + 1) % colors.length
  }
  if (awareness.getLocalState() && awareness.getLocalState().user?.color !== colors[index]) {
    awareness.setLocalStateField('user', { name: names[index] + ' ' + doc.clientID % 100, color: colors[index] })
  }
  const users = Array.from(awareness.getStates().values(), state => state.user).filter(Boolean)
  el('users').replaceChildren(...users.slice(0, 5).map(user => {
    const badge = document.createElement('span')
    badge.textContent = String(user.name).slice(0, 1)
    badge.title = user.name
    badge.style.backgroundColor = user.color
    return badge
  }))
  el('users').title = users.map(u => u.name).join(', ')
}
people()
awareness.on('change', people)
function status() {
  el('status').textContent = provider.synced ? 'Connected' : provider.wsconnected ? 'Syncing' : 'Reconnecting'
  el('status').classList.toggle('live', provider.synced)
}
provider.on('sync', status)
provider.on('status', status)

// Styling is derived locally. The shared value stays plain text.
const formatting = EditorView.decorations.compute(['doc'], ({ doc }) => {
  const marks = []
  for (let n = 2; n <= doc.lines; n++) {
    const line = doc.line(n)
    if (line.text.startsWith('•')) {
      marks.push(Decoration.mark({ class: 'bullet' }).range(line.from, line.from + 1))
    } else if (line.text && n < doc.lines && doc.line(n + 1).text.startsWith('•')) {
      marks.push(Decoration.line({ class: 'section' }).range(line.from))
    }
  }
  return Decoration.set(marks)
})
const undoManager = new Y.UndoManager(body)
const view = new EditorView({
  parent: el('editor'),
  extensions: [
    EditorView.lineWrapping, formatting, placeholder('Start writing…'),
    EditorView.contentAttributes.of({ 'aria-label': 'Shared document' }),
    keymap.of([...yUndoManagerKeymap, ...defaultKeymap]),
    yCollab(body, awareness, { undoManager })
  ]
})
function counts() {
  const text = body.toString()
  const words = text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu)?.length || 0
  el('count').textContent = words + (words === 1 ? ' word' : ' words') + '   ·   ' + [...text].length + ' characters'
  el('title').textContent = text.split('\n', 1)[0].trim().slice(0, 80) || 'Untitled'
  document.title = el('title').textContent + ' — Folio'
}
counts()
body.observe(counts)
function historyButtons() {
  el('undo').disabled = !undoManager.canUndo()
  el('redo').disabled = !undoManager.canRedo()
}
undoManager.on('stack-item-added', historyButtons)
undoManager.on('stack-item-popped', historyButtons)
for (const action of ['undo', 'redo']) {
  el(action).onclick = () => { undoManager[action](); view.focus() }
}
let zoom = 100
function resize(value) {
  zoom = Math.min(160, Math.max(80, value))
  el('zoom').textContent = zoom + '%'
  el('editor').style.setProperty('--size', 17 * zoom / 100 + 'px')
  view.requestMeasure()
}
el('smaller').onclick = () => resize(zoom - 10)
el('larger').onclick = () => resize(zoom + 10)
el('zoom').onclick = () => resize(100)
el('new').onclick = () => {
  const id = crypto.getRandomValues(new Uint32Array(4)).join('-')
  window.open('/?room=' + id, '_blank', 'noopener')
}
el('download').onclick = () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([body.toString()], { type: 'text/plain' }))
  a.download = el('title').textContent + '.txt'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
el('share').title = 'Copy link'
el('share').onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href)
    const label = el('share').querySelector('span')
    label.textContent = 'Copied!'
    el('share').style.backgroundColor = '#098075'
    setTimeout(() => {
      label.textContent = 'Copy link'
      el('share').style.backgroundColor = ''
    }, 1600)
  } catch {
    prompt('Copy this document link', location.href)
  }
}

