# SkyTrace Optics

[Open the planner](https://zchenrui712-cell.github.io/skytrace-optics/) · [Project background](https://zchenrui712-cell.github.io/skytrace.html) · [Original SkyTrace Live](https://github.com/zchenrui712-cell/skytrace-live)

I developed Optics as an independent follow-up to SkyTrace Live, the aircraft identification prototype my team built at SYNCS HACK 2026. Once I know the aircraft type, I can use its dimensions to plan a photograph.

## Try a shot

From the repository root, run `python3 -m http.server 8000` and open [the local planner](http://localhost:8000/skytrace-optics/). The app runs in the browser with no API keys.

With the default A350-900, 400 mm lens and 1,500 m distance, the fuselage spans about 49.6% of the frame width. Change tracking compensation from 0% to 50% to reduce the predicted motion blur from 2.23 to 1.11 pixels. The model assumes a constant transverse velocity and an idealised pan.

Field Lab saves the model inputs and observations in browser storage. Export a CSV before clearing site data. No images are uploaded. The v0.2 storage key is unchanged and old records export with blank cells for new fields.

## Atmosphere · v0.3

[Compare conditions](https://zchenrui712-cell.github.io/skytrace-optics/#atmosphere) using a synthetic day, a forecast or manual readings. The example works offline and cannot be attached to observations. For a field test, select Forecast, choose a place, compare hours and use the link to Field Lab. Log actual observations separately from the forecast. Changing an atmosphere input clears the attachment selection.

* Open-Meteo provides [hourly weather](https://open-meteo.com/en/docs) and [location search](https://open-meteo.com/en/docs/geocoding-api) with GeoNames. Weather data is used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The free API is for [non-commercial use](https://open-meteo.com/en/terms). Review provider terms before commercial release.
* The browser requests a forecast only after a place is submitted or selected. Times use the model location’s timezone. The app compares the next 24 whole hours. A grid cell’s 0 cm temperature may differ substantially from actual pavement. The two height inputs assume flat terrain and a straight ray.
* The warm-surface screen uses the portion of the path below 10 m. A gap of 3 °C over at least 100 m triggers Watch, 8 °C over 500 m triggers Elevated. Colder surfaces at least 3 °C below air are flagged separately. Wind, hourly air change and surface type are context. All thresholds are provisional and have no calibrated relationship to sharpness.
* The daylight shortcut compares only the heat screen. To test it, collect paired bursts on the same sightline, compare visible shimmer with the saved label and repeat across surfaces. No atmospheric correction is applied to pixel span or motion blur.

Run `node --test skytrace-optics/test.cjs` from the repository root to check geometry, risk bands, missing data, forecast timing and CSV columns.

## Publishing updates

The [GitHub profile](https://github.com/zchenrui712-cell/zchenrui712-cell) reads the visible version (`#release`) and introductory sentence (`#profile-summary`) from [index.html](index.html). Keep those two elements as plain text when releasing changes. The profile also links to the latest commit touching this directory. The original team demo has its own stable URL.
