// PNG imports resolve to a data URI, inlined by the `dataurl` loader in
// tsup.config.ts, so the token icons survive host pages with strict img-src CSP.
declare module '*.png' {
  const source: string
  export default source
}
