// Photos imported into the bundle (esbuild's dataurl loader) arrive as data: URLs.
declare module '*.webp' {
  const src: string;
  export default src;
}
