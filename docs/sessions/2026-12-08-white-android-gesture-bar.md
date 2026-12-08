# 2026-12-08 — Android's gesture bar white

**Asked:** the phone's own bar under the tab bar showed grey (#e4e7eb, measured off the
household's screenshot); it should be white like the tab bar.

**Done:** the manifest's `theme_color` is `#ffffff` instead of the band. Chrome on Android
is reported to paint an installed app's system bar from it. The status bar at the top
still gets the band from `<meta name="theme-color">` at runtime.

**Not verified:** no suite or container can show an installed WebAPK's system bar. The
manifest is read at install, so the phone has to reinstall the app (or wait for Chrome to
refresh the WebAPK) before this can be judged.

**What should have been quicker:** whether a strip in a screenshot is the app's or the
phone's. Sampling the pixel (a cool grey no app colour has) settled it in one step, and is
worth doing first next time.
