---
"@pie-qti/qti-processing": patch
"@pie-qti/pie-to-qti2": patch
"@pie-qti/to-pie": patch
"@pie-qti/ims-cp-core": patch
"@pie-qti/ims-cp-browser": patch
"@pie-qti/ims-cp-node": patch
"@pie-qti/transform-cli": patch
"@pie-qti/transform-core": patch
---

Drop eight third-party runtime dependencies and about 75 transitive packages from the published graph: `uuid`, `decimal.js`, `xml-formatter`, `fast-xml-parser`, `jszip`, `unzipper`, `image-size` and `@oclif/core`. Rounding, XML pretty-printing and image measurement are now owned code with unchanged output; both content-package loaders read archives through one `fflate` reader, exported as `@pie-qti/ims-cp-core/archive-zip`.

Breaking: `@pie-qti/to-pie` measures PNG, JPEG, GIF, WebP, SVG and BMP only; other formats (TIFF, AVIF) need `width` and `height` on the image element. `@pie-qti/ims-cp-node` drops `extractZipToDir` and `extractZipToDirStream`; call `extractZipToDirSafe`, which takes the same arguments. `run` from `@pie-qti/transform-cli` now takes the argument list and resolves to the exit code. The CLI requires Node.js 20.19 or later.

`@pie-qti/transform-core` workflow and activity timeouts no longer keep the process alive after the work settles.
