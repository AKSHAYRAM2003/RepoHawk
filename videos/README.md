# Landing page videos

The silent looping videos on the RepoHawk landing page, made with [Remotion](https://remotion.dev).

## Edit

```
npm install
npm run studio
```

Each video is one file in `src/`. The numbers in capitals at the top of a file are the frames (30 a second) where each beat starts. The two sizes of the product walkthrough (`Diagram.tsx` and `DiagramCompact.tsx`) share their beats in `Walkthrough.tsx` and the dashboard panel in `Panel.tsx`, which copies the wording of `PropertiesPanel.tsx` and `QAChatPanel.tsx`. The chat answer is in `Answer.tsx`; every file and line it names was checked against microblog at `a975ef6`. Colours, fonts and shared parts are in `src/kit.tsx`.

## Render

```
npm run render                          # everything
npm run render -- chat                  # one video, light and dark
npm run render -- chat --sheet /tmp/s   # 12 stills across the timeline, no video
```

Videos and posters go to `frontend/public/videos/`. Posters need `ffmpeg`. The frame, scale and quality for each video are at the top of `render.mjs`.

Fonts are copied into `public/` (ignored by git) from `frontend/public/fonts` and the Geist Mono package.

## Content

Every path and line of code shown is real, from Miguel Grinberg's MIT-licensed [microblog](https://github.com/miguelgrinberg/microblog). Long lines are wrapped to fit, nothing is reworded. Line numbers are the ones in the real file.

## Licences

Remotion is free for individuals and companies of up to 3 people. Larger companies need a [company licence](https://remotion.dev/license). The pointer in `src/kit.tsx` comes from Stageshow (MIT).
