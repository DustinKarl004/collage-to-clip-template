# collage-to-clip-template

Local Christmas collage studio: text-free six-photo templates sized for Facebook My Day / IG Story (9:16).

## Run

```bash
node serve.js
# open http://localhost:5173
```

- Put photos in `photos/` (auto-loaded) or drag them into the page. The first 6 are used. Drag thumbnails to reorder.
- On the preview: drag a photo to reposition it, scroll to zoom, double-click to reset.
- Templates: Christmas Lights (photos clipped to a string of big bulbs) and Candy Cane (candy-stripe frames).
- **Export → Original quality:** the canvas is scaled so every photo is drawn at 100% of its source pixels
  (e.g. 960×1280 photos → ~2200–2700px wide output). **1080×1920** gives the standard Story size.

No dependencies and no internet needed (fonts are bundled in `fonts/`).

## Video clips (`/clips.html`)

- **New Year Message:** type your message; the clip goes "Goodbye 2026 → Hello 2027", shows your message, then "Happy New Year" with fireworks. Length adapts to the message.
- **12 Months:** upload one photo per month; each month gets a full-bleed page (slow zoom, month name), plus an intro and a 12-photo ending.
- **Download MP4** renders every frame and encodes with ffmpeg (H.264, 30fps). "Same as photos" exports at your photos' exact resolution; "Story" exports 1080×1920. Needs `node serve.js` running and `ffmpeg` installed.
