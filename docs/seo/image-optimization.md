# Responsive image variants

The six large source WebP files remain at their original paths for social previews and existing links. Responsive pages use 480, 800, and 1200 pixel-wide derivatives from `public/assets/optimized/`; source images remain the fallback and keep their intrinsic width and height to avoid layout shift. The home hero preload carries matching `imagesrcset` and `imagesizes`.

Generated with ImageMagick, without adding a package dependency:

```sh
for name in ignition-bay hero-outside-v3 rotors cabin-filters-real-v1 engine-service suspension-work; do
  for width in 480 800 1200; do
    magick "public/assets/$name.webp" -resize "${width}x" -strip -quality 82 "public/assets/optimized/$name-$width.webp"
  done
done
```

The source files are not overwritten. At mobile widths the browser can select the 480 pixel derivative; the larger source remains available for wide displays. Check the rendered files and visual detail before changing the quality setting.
