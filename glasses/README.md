# Nearly glasses app

Vite + TypeScript + `@evenrealities/even_hub_sdk` 0.0.16. Draws whatever `/api/screen` returns and reports gestures.

```bash
cp .env.example .env            # VITE_SERVER_URL = the server's PUBLIC_URL
npm run dev                     # http://localhost:5173
npm run simulate                # Even Hub simulator pointed at the dev server
npm run qr                      # QR for the Even Realities app on a real G2
npm run pack                    # out.ehpk for the submission
```

Put the same server URL in `app.json` → `permissions` → `network` → `whitelist`, or the WebView blocks the calls.
