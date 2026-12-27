# SkyTrace Optics

[Open the planner](https://zchenrui712-cell.github.io/skytrace-optics/) · [Project background](https://zchenrui712-cell.github.io/skytrace.html) · [Original SkyTrace Live](https://github.com/zchenrui712-cell/skytrace-live)

I developed Optics as an independent follow-up to SkyTrace Live, the aircraft identification prototype my team built at SYNCS HACK 2026. Once I know the aircraft type, I can use its dimensions to plan a photograph.

## Try a shot

From the repository root, run `python3 -m http.server 8000` and open [the local planner](http://localhost:8000/skytrace-optics/). The app runs in the browser with no API keys.

With the default A350-900, 400 mm lens and 1,500 m distance, the fuselage spans about 49.6% of the frame width. Change tracking compensation from 0% to 50% to reduce the predicted motion blur from 2.23 to 1.11 pixels. The model assumes a constant transverse velocity and an idealised pan.

Field Lab saves the model inputs and observations in browser storage. Export a CSV before clearing site data. No images are uploaded. Heat haze prediction and image-based calibration remain research goals.

## Publishing updates

The [GitHub profile](https://github.com/zchenrui712-cell/zchenrui712-cell) reads the visible version (`#release`) and introductory sentence (`#profile-summary`) from [index.html](index.html). Keep those two elements as plain text when releasing changes. The profile also links to the latest commit touching this directory. The original team demo has its own stable URL.
