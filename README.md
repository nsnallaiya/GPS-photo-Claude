# Field Mapper
Stitches drone photos into a georeferenced map, in the browser. Photos never leave the phone.

## Deploy
Upload all files to the repo root, including .github/workflows/deploy.yml. Set Settings > Pages > Source to GitHub Actions.
Open the HTTPS link in Safari, then Share > Add to Home Screen.

## Fly and load
- Camera straight down, constant height, 75% front and 65% side overlap, JPEG.
- Copy photos to the Files app and select them there. The Photos picker can strip GPS.
- Start with 20-40 photos; very large sets can run out of memory.

## Limits
- Flat-ground 2D mosaic, not a true orthophoto (no 3D or terrain correction).
- Accuracy follows drone GPS (often several metres). Not for legal survey; use FMB/DGPS.
- World file is WGS84 (EPSG:4326). Exports: PNG, PGW, KML, CSV.
