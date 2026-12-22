# Split

A workout calendar and log for your phone. Each day is a weight plate colored by
what you did: push, pull, legs, arms and shoulders, mobility, run, yoga or jiu
jitsu. A day with two workouts is split in two, and a steel ring means abs.

- Drag exercises up from the tray, or tap them, then log sets of weight and reps.
- Blank sets suggest last time's numbers. Tick a set to accept them.
- The stopwatch button starts a rest, using the rest time of whatever you ticked last.
- The Cardio button adds a block with minutes, speed and incline.
- The play button times the whole workout, across rests and app restarts, until you pause it.
- Abs exercises and circuits can go on any day.
- Works offline. There is no account and no server.

## Your data

Workouts are saved in the browser on your device and never leave it. Clearing the
site's data or deleting the home-screen app deletes them, so save a backup from
Settings now and then. On an iPhone the home-screen app and Safari keep separate
data: add the app to the home screen first and log only there.

## Working on it

Plain HTML, CSS and JavaScript with no dependencies. Needs Node 22.

    npm test        # logic tests
    npm run build   # writes dist/ with the offline worker filled in

Starter exercises and circuits are in `site/js/data.js`. Every push to `main` is
tested and published to GitHub Pages.

Fonts: Anybody and Sofia Sans, both under the SIL Open Font License.
