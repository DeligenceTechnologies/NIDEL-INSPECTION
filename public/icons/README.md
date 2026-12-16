# App icons

Code-drawn, not generated images. `icon.svg` (rounded tile) and
`icon-maskable.svg` (full square with more space around the mark, for Android's
round masks) are the sources: the NIDEL house-and-check mark on Blueprint navy (#00236f) with a brass check, the same
mark as `LogoMark` in `src/features/accounts/Brand.jsx`. `public/favicon.svg`
is a copy of `icon.svg`.

The PNGs were rendered from them with sharp (Node): icon-512, icon-192,
apple-touch-icon (180), icon-maskable-512. Edit the SVG and render again to
change them.
