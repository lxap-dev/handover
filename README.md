# handover

**Move files between your phone and your computer. Scan, done.**

▶ **[Watch the 30-second video](https://youtube.com/shorts/W2HIWWQKvpU)**

![handover in a terminal, next to the page on a phone](https://raw.githubusercontent.com/lxap-dev/handover/main/docs/preview.png)

You need [Node.js](https://nodejs.org) 20 or newer on the computer. The phone needs nothing but its camera.

```sh
npx @lxap-dev/handover                    # phone to computer
npx @lxap-dev/handover photo.jpg a.pdf    # computer to phone (and back)
```

A QR code appears. Scan it, and the page that opens can send files to the computer and load the ones you offered. Received files land in your Downloads folder. Press Ctrl+C to stop.

| Option | What it does |
| :-- | :-- |
| `--to <folder>` | other folder for received files |
| `--host <ip>` | address to use if the wrong network is picked |
| `--port <n>` | fixed port, for a firewall rule |

## Is it safe?

- Files go straight from one device to the other inside your network.
- The link contains a random secret of 96 bits. Without it the server answers "Not found".
- Existing files are never replaced. A broken transfer leaves no half file.
- The connection is **not encrypted** (plain HTTP). Use it at home, not in a hotel or café Wi-Fi.

## It does not connect?

- Both devices must be in the same network. Guest networks often block devices from seeing each other.
- Windows asks once whether Node.js may use the network. Allow it for private networks.
- With a VPN or virtual machines the wrong address may be picked. Try `--host` with the address of your Wi-Fi.

## Contributing

No dependencies, no build step. Tests: `npm test`.

[MIT](https://github.com/lxap-dev/handover/blob/main/LICENSE) · made by [Lxap](https://github.com/lxap-dev)
