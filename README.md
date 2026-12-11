# Fit coach (version 1.1: phases 1 and 2)

## New in 1.1
- **Timer:** a Timer card on the Train tab starts a countdown any time (0:30 to 3:00, or your own seconds). The bar sits above the tab bar on every screen, has -15s/+15s/Skip, and survives a reload. It still starts by itself when you tick a set.
- **Swap exercises before you start:** every exercise in today's plan has Swap and a remove button. Chest press machine offers Barbell bench press, Smith machine bench press, dumbbell bench press, incline machine and more, or pick any exercise.
- **Make it permanent:** tick "Make this my default" when swapping and that session keeps the new exercise from then on. Swapping during a workout works the same way.
- **More > Sessions:** edit each session's exercises: swap, reorder, remove, add, reset.
- **More > Exercises:** edit each exercise's alternatives.
- New exercises: barbell bench press, Smith bench press, incline chest press machine, pec deck, barbell overhead press, barbell row, barbell curl, walking lunges.


A personal gym coach for your Pixel. It works offline once installed, needs no paid AI service, and keeps your data on the phone.

## Install on your Pixel
1. Put these files in one folder on any HTTPS host. Easiest: a GitHub repository with GitHub Pages switched on (Settings > Pages > deploy from the main branch).
2. Open the address in Chrome on the Pixel, tap the three dots, then **Install app** (or Add to Home screen).
3. Open it once with signal so it can cache itself. After that it works offline.

## What is implemented
- Today's workout picked from your 4-day rotation (Upper A, Lower A, Upper B, Lower B), adjusted for recently trained muscles, a long gap away, and your check-in.
- 20/30/45/60 minute sessions. Lower priority exercises are dropped, or sets trimmed, to fit.
- Double progression with Easy/Moderate/Hard/Failed ratings, with a plain-English reason for each suggestion. It never raises weight just because a new session started.
- Separate records per gym. Machine weights are not compared across gyms. Free weights are. Padiham has no shoulder press machine, so an alternative is swapped in.
- Live logging: kg and reps per set, one-tap tick, repeat set, warm-up sets, difficulty, machine/seat notes, previous performance, auto rest timer, swap/skip/add exercise, "short on time", autosave, finish early.
- Your 26 historical records imported as editable reference records (not treated as maximums).
- History you can edit. Personal records. Strength charts per gym. Weekly sets per muscle, weekly volume, workouts per week, monthly comparison, neglected muscles.
- Body weight and waist log with trend. Estimated recovery body diagram.
- Daily check-in (sleep, energy, soreness, fatigue, symptoms). Reported symptoms switch the app to a "rest today" recommendation, and a "Something feels wrong" button works during a workout.
- Exercise library you can edit (weight step, rep range, sets, rest, which gyms have it). JSON and CSV export, restore from backup.

## Assumptions to check
- Records with no gym named are filed under Roefield (Peter's records under Peter's gym), including the weighted incline sit-ups.
- Weight steps are guesses (2.5 kg most machines, 5 kg leg press and calves). Fix them under More > Exercises.
- The imported deadlift starts from the 100 kg easy single, not 120 or 130.
- Exercises at Peter's gym other than the ones you listed are assumed available there. Edit in the library.

## Not built yet (phase 3)
Running log, nutrition and saved meals, progress photos, optional AI coaching. Cardio and the 5K plans are not in this version.

## Known limitations
- Data lives in the browser's storage on the phone. Use More > Data > Download backup regularly. The app reminds you after 14 days.
- Clearing Chrome's site data deletes the app's data.
- Recovery and "estimated 1RM" figures are rough guides, not medical or exact measurements.

## What to test at the gym
1. Start a workout, change a weight, tick sets, rate the last set Hard. Finish. Check the Next time advice.
2. Start another workout and check it holds the weight and shows the last session beside it.
3. Switch to Padiham and check the shoulder press swap.
4. Kill the app mid-workout and reopen. The workout should still be there.
5. Download a backup and restore it.

## Files
index.html (the whole app), manifest.webmanifest, sw.js, icon-192.png, icon-512.png. The source/ folder holds the readable code and tests: run `python3 build.py` to rebuild, `node tests/engine.test.js` for the logic tests. Change `CACHE` in sw.js whenever you update index.html.
