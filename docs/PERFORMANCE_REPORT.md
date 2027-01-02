# Phase 5B performance report

## Method

`node scripts/benchmark-phase5b.mjs` builds production demo versions of baseline `9169eaf` and the current working tree into isolated temporary directories. It serves both with the same local gzip and HTTP cache settings. Chromium uses SwiftShader software rendering, with service workers blocked. Each scenario has five fresh browser contexts and a warm reload per context. Mobile is 390 × 844 and desktop is 1440 × 900. The slow profile uses 4× CPU throttling, 1.6 Mbps down, 750 Kbps up and 150 ms latency through CDP.

Shell time is the elapsed navigation time when the top bar is present. Map time is when MapLibre first reports idle. This includes rendering and settling and can be later than the first usable interaction. Timings are local browser observations, not real-device guarantees. The raw samples, resource sizes and CPU profiles are in [benchmark.json](screenshots/phase-5b/benchmark.json). All runs reported no horizontal overflow.

## Results

Values are minimum / median / maximum in milliseconds across five samples. Slow includes both CPU and network throttling.

| Profile | Cache | Baseline shell | Baseline map | Phase 5B shell | Phase 5B map |
| --- | --- | ---: | ---: | ---: | ---: |
| Mobile | Cold | 360 / 431 / 461 | 1393 / 1534 / 2543 | 221 / 378 / 505 | 1072 / 1511 / 1843 |
| Mobile | Warm | 252 / 275 / 346 | 1097 / 1239 / 1351 | 133 / 247 / 428 | 964 / 1761 / 1872 |
| Desktop | Cold | 470 / 570 / 649 | 2583 / 2877 / 3262 | 465 / 550 / 578 | 3367 / 3886 / 4897 |
| Desktop | Warm | 378 / 424 / 460 | 1868 / 2009 / 2736 | 400 / 430 / 573 | 2089 / 2632 / 3309 |
| Mobile slow | Cold | 1610 / 1678 / 2351 | 11261 / 11337 / 11909 | 1834 / 1987 / 2215 | 11059 / 11862 / 12082 |
| Mobile slow | Warm | 562 / 896 / 1055 | 1535 / 1894 / 2152 | 538 / 817 / 1547 | 1706 / 2570 / 2913 |
| Desktop slow | Cold | 1815 / 2057 / 2111 | 11869 / 12260 / 12548 | 1897 / 2501 / 2600 | 12127 / 12568 / 13286 |
| Desktop slow | Warm | 903 / 1070 / 1131 | 2215 / 2762 / 2961 | 836 / 1195 / 1558 | 3224 / 3300 / 3385 |

Cold transfer was 1,767,972 bytes baseline and 1,770,242 bytes in Phase 5B. Decoded resources were 3,242,911 and 3,250,413 bytes respectively. Encoded response bodies were 1,761,372 and 1,763,642 bytes. Warm transfer was 595 and 657 bytes. These totals exclude requests made solely by workers.

The normal mobile cold median was essentially unchanged. Desktop cold and warm map medians increased in this run, from 2.88 to 3.89 seconds and 2.01 to 2.63 seconds. A separate interleaved desktop diagnostic measured medians of 3.98 and 3.75 seconds, with ranges of 3.05–6.08 and 2.64–4.30 seconds. The differing results demonstrate substantial software-renderer variability. They do not establish a desktop speedup. The 2–3 second target remains unmet in several scenarios.

## Interpretation

The default map remains route-lazy and the perspective layer is a separate on-demand chunk. MapLibre dominates the map chunk. The production build warns about its size. The worker is a separate asset. Local fonts and public data avoid external glyph requests. Rendering, symbol placement and browser scheduling contribute to variable idle times. The measurements do not isolate label collision cost or prove a single cause for every outlier.

`node scripts/diagnose-phase5b.mjs` runs five interleaved desktop pairs with a fresh Chromium process for each pair. See [desktop-diagnostic.json](screenshots/phase-5b/desktop-diagnostic.json). This helps expose run-order and software-rendering variability. Marker decoding was measured after map idle, so the small remaining decode times exclude work already done. No duplicate main-thread resource paths were observed in those runs. Worker-only network requests were not visible in the page resource timing entries, including the map-data request in the diagnostic. A null map-data duration means it was unavailable.

The CPU samples include MapLibre rendering and symbol placement, as well as runtime and idle time. Minified function names and a single profile per revision limit attribution. Network and CPU traces on physical devices are still needed to distinguish GPU, label and image costs reliably. The slow cold profiles exceed the 2–3 second target substantially. No physical-device or production-network guarantee is made.

## Measurement limits

Resource sizes use browser navigation and resource timing entries. Transfer includes HTTP overhead, while decoded size is the uncompressed body size. Worker-only requests and GPU memory are excluded. Warm transfer reflects HTTP caching with service workers disabled. The benchmark uses demo data and omits hosted API latency. The local server's compression and cache headers may differ from a future host.
