# Third-party notices

This project is licensed under Apache-2.0. Runtime dependencies retain their own licenses.
The complete machine-readable dependency inventory is generated with:

```bash
pnpm licenses list --prod --json
```

Notable reciprocal or attribution licenses in the production dependency graph:

- `libheif-js` — LGPL-3.0. Used by `heic-decode` for HEIC/HEIF decoding.
- Sharp platform `libvips` packages — LGPL-3.0-or-later.
- `lightningcss` and its platform packages — MPL-2.0.
- `caniuse-lite` data — CC-BY-4.0.

Source, copyright and full license text are available from each package's registry metadata and
installed package directory. Distribution operators are responsible for retaining the applicable
notices when redistributing binaries or container images.
