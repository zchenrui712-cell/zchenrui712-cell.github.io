# SkyTrace Optics

[Open the planner](https://zchenrui712-cell.github.io/skytrace-optics/) · [Project background](https://zchenrui712-cell.github.io/skytrace.html) · [Original SkyTrace Live](https://github.com/zchenrui712-cell/skytrace-live)

I developed Optics as an independent follow-up to SkyTrace Live, the aircraft identification prototype my team built at SYNCS HACK 2026. Once I know the aircraft type, I can use its dimensions to plan a photograph.

## Tool guide and Shot advisor · v0.7

The [guide](https://zchenrui712-cell.github.io/skytrace-optics/) groups tools by workflow. Use All tools, / or Ctrl / Cmd + K to search. Arrow keys and Enter select a result. Press ? to see or disable single-key shortcuts. Keys 0–8 switch tools without clearing loaded frames. Landscape photographs by Chenrui (Zach) Zhang. The A320 example retains its [source and licence](https://commons.wikimedia.org/wiki/File:Airbus_A320-214,_Airbus_Industrie_JP7617615.jpg).

[Shot advisor](https://zchenrui712-cell.github.io/skytrace-optics/#advisor) shares the optical engine’s scene. It checks one focal length per compatible converter, ranks full-subject framing and motion tolerance ahead of target fill, then favours less magnification for tied errors. The shutter limit is user-supplied. A recommendation still requires exposure and focus checks. See Methods for assumptions.

Run `node --test skytrace-optics/*.cjs` from the repository root. Serve locally and open `skytrace-optics/tests/layout.html` to check phone and tablet layouts. Red outlines indicate horizontal overflow.

## Try a shot

From the repository root, run `python3 -m http.server 8000` and open [the local planner](http://localhost:8000/skytrace-optics/). The app runs in the browser with no API keys.

With the default A350-900, 400 mm lens and 1,500 m distance, the fuselage spans about 49.6% of the frame width. Change tracking compensation from 0% to 50% to reduce the predicted motion blur from 2.23 to 1.11 pixels. The model assumes a constant transverse velocity and an idealised pan.

Field Lab saves the model inputs and observations in browser storage. Export a CSV before clearing site data. No images are uploaded. The v0.2 storage key is unchanged and old records export with blank cells for new fields.

## Burst Lab · v0.6

[Run the synthetic chart](https://zchenrui712-cell.github.io/skytrace-optics/#burst) or choose 3–24 matching JPEG, PNG or WebP files (64 MiB each at most). Sort order is numeric by filename. Images are decoded sequentially, downscaled to at most 960 pixels on the long edge and kept in memory as working frames. The shorter working side must be at least 240 px. The reference is the first frame. Fixed subjects, a stable camera and matching exports matter.

For each of 24 positions, the algorithm matches a 20 × 20 patch by zero-mean normalised cross-correlation within ±8 working pixels. It excludes weak texture (SD below 8), peaks below 0.75, boundary matches and competitors within 0.04 more than two pixels from the peak. A parabolic fit approximates fractional displacements. The common shift is the component-wise median. Each frame needs six matches for an RMS residual. The burst median excludes the reference and unusable frames. Separate whole-frame Laplacian variance includes the reference.

Frame export includes the method, resolution and measurements in input order. A real burst with at least two usable comparisons can be saved as one Field Lab record. Use consistent site and setup labels, dimensions, distance and surface for repeated bursts. Enter observed temperatures only. The chart compares surface minus air temperature with motion or detail and shows descriptive Pearson correlation for three or more nonconstant pairs. TEST and PLAN IDs are ignored. No inference about atmospheric strength follows from this correlation. The synthetic example is excluded from field logging.

## Equipment comparison · v0.5

[Compare setups](https://zchenrui712-cell.github.io/skytrace-optics/#equipment) for the same subject, shutter, tracking and distance. Search the 12 lens profiles by name or code. **Use lens** selects its longest focal length and widest aperture at that end, with no converter. Adjust the bare lens inputs in the engine. **Compare on** switches cameras. Source links in the interface point to the manufacturer specifications for each camera and lens. The generic APS-C preset is illustrative.

The α1 II and α7R V crop options approximate an unscaled centre region from the largest 3:2 output dimensions. At fixed pixel pitch the subject keeps its projected span while occupying more of the frame. The predicted span includes any part outside the frame. The Sony converter options scale both focal length and f-number. Intermediate maximum apertures on variable zooms are flagged when uncertain. The model does not check minimum apertures, AF limits or lens MTF.

Field Lab model records include the bare inputs, converter, crop, lens ID and warnings. Existing focal and aperture columns hold combined values. Applying Photo Lab settings uses the reported EXIF values directly and clears the converter and lens preset. Check the sensor mode separately.

## Photo Lab and field sequences · v0.4

[Open Photo Lab](https://zchenrui712-cell.github.io/skytrace-optics/#photos) · [分阶段实拍与验证清单](FIELD-GUIDE.zh.md)

Compare one or two local JPEG, PNG or WebP exports up to 64 MiB each. EXIF is optional. The reader scans the first 16 MiB for camera, lens, exposure and original camera time. Check the clock and time zone before copying it. File names, GPS tags and images are excluded from the photo record. Check any free text and forecast place names before sharing a CSV.

The A320 example uses [Pedro Aragão’s photograph](https://commons.wikimedia.org/wiki/File:Airbus_A320-214,_Airbus_Industrie_JP7617615.jpg) and a simulated 5 × 5 box blur under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Example measurements cannot be logged.

Select the same detail in each frame. Arrow keys move the crop, Shift takes larger steps. Unlink positions to follow a moving subject. Images are limited to 2048 px on the long edge for analysis. The reported value is the population variance of the four-neighbour Laplacian of display luma in the selected patch. Noise, processing, alignment and scene texture affect it. The percentage compares this metric only. It cannot identify the cause of softness or measure atmospheric turbulence.

Use **Send to Field Lab** for one frame at a time. Choose **Fixed target** to exclude the aircraft model, fill in a sequence ID and a unique frame ID, then save. The next photo needs a fresh attachment. Record visible shimmer before reviewing the scores. Keep all frames and use the same camera, settings, browser and export process for a series. Save the CSV alongside the originals.

## Atmosphere · v0.3

[Compare conditions](https://zchenrui712-cell.github.io/skytrace-optics/#atmosphere) using a synthetic day, a forecast or manual readings. The example works offline and cannot be attached to observations. For a field test, select Forecast, choose a place, compare hours and use the link to Field Lab. Log actual observations separately from the forecast. Changing an atmosphere input clears the attachment selection.

* Open-Meteo provides [hourly weather](https://open-meteo.com/en/docs) and [location search](https://open-meteo.com/en/docs/geocoding-api) with GeoNames. Weather data is used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The free API is for [non-commercial use](https://open-meteo.com/en/terms). Review provider terms before commercial release.
* The browser requests a forecast only after a place is submitted or selected. Times use the model location’s timezone. The app compares the next 24 whole hours. A grid cell’s 0 cm temperature may differ substantially from actual pavement. The two height inputs assume flat terrain and a straight ray.
* The warm-surface screen uses the portion of the path below 10 m. A gap of 3 °C over at least 100 m triggers Watch, 8 °C over 500 m triggers Elevated. Colder surfaces at least 3 °C below air are flagged separately. Wind, hourly air change and surface type are context. All thresholds are provisional and have no calibrated relationship to sharpness.
* The daylight shortcut compares only the heat screen. To test it, collect paired bursts on the same sightline, compare visible shimmer with the saved label and repeat across surfaces. No atmospheric correction is applied to pixel span or motion blur.

Run `node --test skytrace-optics/*.cjs` from the repository root to check geometry, risk bands, missing data, forecast timing, equipment changes, EXIF parsing, image metrics and CSV columns.

## Publishing updates

The [GitHub profile](https://github.com/zchenrui712-cell/zchenrui712-cell) reads the visible version (`#release`) and introductory sentence (`#profile-summary`) from [index.html](index.html). Keep those two elements as plain text when releasing changes. The profile also links to the latest commit touching this directory. The original team demo has its own stable URL.
