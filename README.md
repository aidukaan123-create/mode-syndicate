# Mode Syndicate

3D storefront for polo and round-neck T-shirts. It is a static site, so GitHub Pages serves this folder as it is.

## Change prices, colours, sizes or the WhatsApp number

Edit `src/config.js`, then rebuild:

    npm install
    npm run build

Commit `src/config.js` and `app.js`. The page updates about a minute after you push.
Set `whatsapp` to your number (country code first, digits only) to turn on "Order on WhatsApp" in the bag.
If you add or change a colour, its still pictures in `assets/stills` need rendering again.

## What is in here

- `index.html`, `style.css`: the page
- `src/`: the page logic and the 3D stage. `app.js` is the built version
- `assets/male.bin`, `assets/female.bin`: walking models with simulated clothes, 16 frames per walk cycle, sizes S to XXL
- `tools/`: the scripts that made the models, for reference

## Credits

Body base mesh: MakeHuman (CC0). Fonts: Anybody and Instrument Sans (SIL Open Font License). 3D: three.js (MIT).
