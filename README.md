# Pi Notif Bell

Get a Linux desktop notification when a [Pi Roam](https://pi.dev/roam) session finishes, even if the browser tab is closed.

## Install

Run this on the Linux computer hosting Pi Roam:

```sh
pi-roam plugin install git:github.com/CtrlVGustavo/pi-notif-bell
```

You need Pi Roam 1.10 or a compatible newer 1.x release, `notify-send` on the server's `PATH`, and a desktop notification service accessible to the Pi server. Omarchy is not required. To check your desktop, run `notify-send 'Pi Notif Bell' 'Test notification'` in a terminal.

## Use

Click the **bell beside Send** in an existing session. An outline means off (the default); a filled bell means on. Click again to turn it off. Your choice persists across messages and restarts. Only Pi owners can change it.

Pi Notif Bell waits for a new final answer and for all foreground work in that session to finish. It doesn't send alerts for tool calls, stopped runs, or failed runs. The Pi server must stay running.

## Privacy

- The plugin stores the IDs of enabled sessions in Pi Roam. It removes the entry when you disable notifications or permanently delete the session.
- Alerts appear on the **server's Linux desktop**, not necessarily the computer viewing the chat. They include the session title, not the transcript. Titles may appear on a lock screen or in notification history, depending on desktop settings.
- The plugin invokes `notify-send` directly, without a shell. It uses no external notification service, analytics, or browser notification permission.

## Development

Use Linux and Node.js 26.15.1 or newer. Pi Roam supplies the runtime packages; the development dependencies are for local checks and tests.

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run test:page
```

The server test uses a temporary stand-in for `notify-send` and a separate test server, so it doesn't send a real desktop alert.

## License

[MIT](LICENSE) © 2026 CtrlVGustavo
