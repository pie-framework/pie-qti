---
'@pie-qti/pci-runner': patch
---

Build the runner bundle as a classic IIFE script instead of an ES module. Module scripts always fetch with CORS from the sandboxed frame's opaque origin (`null`), so the module bundle failed to load on any static host that sends no CORS headers; the IIFE needs none, keeping the page deployable anywhere with no server configuration.
