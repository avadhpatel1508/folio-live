# Setting up Folio Live

[Project overview](README.md) · [Tests](#run-the-tests) · [Troubleshooting](#troubleshooting)

## Requirements

- Node.js 22 with npm. Run `node --version` and `npm --version` to check your installation.
- Git to clone the project, or download and extract the repository ZIP.
- A modern browser for editing. The optional Playwright test specifically launches Google Chrome.

The editor and WebSocket server run in one process. No database, API keys, environment file or separate collaboration service is required.

## Install and start

```sh
git clone https://github.com/avadhpatel1508/folio-live.git
cd folio-live
npm ci
npm start
```

If you already have the source, run the last two commands from the folder containing `package.json`. Keep development dependencies installed because the build uses esbuild.

Wait for `Listening on 3000`. Open [the sample document](http://localhost:3000/) and look for **Connected**. Leave the terminal running. Download any work you want to keep before pressing Ctrl+C to stop the server.

## Check collaboration

1. Open [the demo room](http://localhost:3000/?room=demo) in two tabs. A newly created room starts empty.
2. Wait for both tabs to show **Connected** and two participant badges.
3. Type a line in the first tab. Add a different line in the second. Both tabs should display both edits.
4. Click **Undo** in the first tab. The second writer’s addition should remain.
5. Open [a different room](http://localhost:3000/?room=separate). Edits there should stay separate.

For two devices on a trusted network, open the page using the server computer’s reachable hostname or LAN address. Keep the same port and room name. A copied localhost URL points back to the device opening it. Anyone who can reach the room can change its contents.

## Choose a port

The HTTP and WebSocket endpoints share `PORT`, which defaults to `3000`. For example, use port 4000 and open [localhost:4000](http://localhost:4000/).

**PowerShell**

```powershell
$env:PORT = '4000'
npm start
```

**macOS or Linux**

```sh
PORT=4000 npm start
```

## Development workflow

| Command | Effect |
| --- | --- |
| `npm ci` | Installs the versions in the lockfile and replaces any existing local dependency installation. |
| `npm run build` | Bundles the client, CSS and fonts into `dist/`. |
| `node server.js` | Serves an existing build and handles WebSocket connections. |
| `npm start` | Builds the client and then starts the server. |
| `npm test` | Runs the protocol test on a temporary port. |

After changing client JavaScript or CSS, rebuild in a second terminal and refresh the page. HTML changes only need a refresh. Restart the process after editing server code. Restarting clears the server’s in-memory documents.

## Run the tests

Run `npm test` after installation. The default test starts its own server, disconnects two clients, replaces the same character on both sides, and reconnects them. It also checks a late joiner and a separate room. No running editor or Chrome installation is needed for this test.

To include the browser test, install Google Chrome, build the client and run the following from the project root.

**PowerShell**

```powershell
npm run build
$env:BROWSER_TEST = '1'
npm test
Remove-Item Env:BROWSER_TEST
```

**macOS or Linux**

```sh
npm run build
BROWSER_TEST=1 npm test
```

Expect two passing tests. Playwright uses separate Chrome contexts at desktop and phone viewport sizes. It checks horizontal overflow, presence, edits in both directions and local undo. It writes `desktop.png` and `mobile.png` in the project root. These local captures are ignored by Git.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `EADDRINUSE` | Another process is using the port. [Choose a different port](#choose-a-port). |
| Missing styles or an empty editor | Run `npm run build`, reload the page and check that you opened the server URL instead of the HTML file directly. |
| Stuck on **Reconnecting** | Check that the server is running. If using a proxy, forward WebSocket upgrades on `/sync/` to the same process. Keep the tab open while disconnected. |
| Two editors show different text | Compare the hostname, port and exact room ID. **New document** creates a fresh room each time. |
| **Copy link** shows a prompt | Copy the URL from the prompt when the browser blocks clipboard access. |
| Browser test cannot launch Chrome | Install Google Chrome on the test machine. The test selects the `chrome` channel explicitly. |
| Text disappeared after a restart | There is no disk backup. If an open tab still has the text, download it before refreshing. |
