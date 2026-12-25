# See it, Slam it: Letter Swat

A party word game for 2-6 players in the same house, each on their own phone, inspired by letter-and-picture slap card games.

1. One person opens the game and taps **Start a new game**.
2. Everyone else opens the same page and enters the 4-letter code.
3. Each player types a name and picks a color.
4. Optional: on a TV or laptop, open the page, enter the code and choose **Show this game on a TV**. It shows the picture, letter, scores and who slammed.

Flip a letter, slam, say a word starting with it that fits the picture. The others vote agree or disagree (a tie goes to the answerer). First to the target wins. The host can turn the point penalty off and set a time to slam.

Scan the QR code to join. If the host's phone closes the game, open the page again and tap **Resume**.

## How it works

A static site (GitHub Pages). Devices talk through a small Cloudflare Worker (`relay/`), so they can be on any network. It only passes messages along; the phone that started the game is the referee and must stay open. QR codes use [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (bundled, MIT license).

To redeploy the relay: `cd relay && npx wrangler deploy`, and set `RELAY_URL` in `relay.js` if the address changes.
