# Home header video (AppHeader.mp4)

`scene.html` draws the RAVU app screens (from the Figma "Ravu Client Share Ride App" designs) and animates them; `render.js` saves one PNG per frame. To remake the video after editing the scene:

    NODE_PATH=../../node_modules node render.cjs          # writes frames/0000.png … 0599.png (20 s at 30 fps)
    ffmpeg -framerate 30 -i frames/%04d.png -vf "scale=1920:864:flags=lanczos,format=yuv420p" \
      -c:v libx264 -preset slow -crf 23 -tune animation -movflags +faststart -an ../imgs/AppHeader.mp4
    ffmpeg -i frames/0000.png -vf scale=1600:720 -q:v 3 ../imgs/AppHeader.jpg

Phones (under 640px wide) play a smaller centre cut, so the page stays smooth while scrolling:

    ffmpeg -framerate 30 -i frames/%04d.png -vf "scale=1920:864:flags=lanczos,crop=1200:864:360:0,scale=1000:720:flags=lanczos,format=yuv420p" \
      -c:v libx264 -preset slow -crf 23 -tune animation -movflags +faststart -an ../imgs/AppHeader-mobile.mp4

The first and last frames match, so the video loops without a jump. No prices are shown, by design.
