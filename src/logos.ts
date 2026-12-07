// Client logos, keyed by business slug, inlined as data: URIs (like photos.ts).
// Use the client's own file as-is: never redraw it. To add one, run
//   node scripts/logo-to-ts.mjs <slug> <path-to-logo.png|jpg|svg|webp>
// A business without a logo shows its name in the heading only.
export const LOGOS: Record<string, string> = {};
