// The studio's own photographs and where they appear on the welcome page. The files in public/img are
// made by scripts/images.mjs from the originals in assets/photos/studio: each photo comes as a full
// portrait and as a 3:2 crop around the nails ("wide"), at a few widths, in AVIF and WebP.

export const photos = {
  'square-french': { alt: 'Short square nails in soft pink with white French tips and a white 3D flower', focus: '50% 52%' },
  'almond-blossom': { alt: 'Almond nails in pink with white French tips and a pink hand-painted flower', focus: '50% 62%' },
  'gold-detail': { alt: 'Long almond nails in pink with white French tips, gold line work and white 3D flowers', focus: '42% 48%' },
  'red-hearts': { alt: 'Long pointed nails in nude pink with red and white French tips and small painted hearts', focus: '45% 62%' },
} as const
export type PhotoName = keyof typeof photos

// The photo behind the studio's name on the welcome screen.
export const heroPhoto: PhotoName = 'gold-detail'

// "In the details": four recent sets, in this order. Captions are not shown on the page (the alt text describes each photo).
export const workPhotos: { name: PhotoName; caption: string }[] = [
  { name: 'almond-blossom', caption: 'Almond · soft French · painted flower' },
  { name: 'square-french', caption: 'Short square · French tips · 3D flower' },
  { name: 'gold-detail', caption: 'Long almond · gold line work' },
  { name: 'red-hearts', caption: 'Long pointed · red and white French · hearts' },
]

// The short film (its section is hidden for now). It loads only when someone presses play.
export const film = { src: 'square-french.mp4', poster: 'square-french-poster', label: 'Short film: soft pink square French nails' }
