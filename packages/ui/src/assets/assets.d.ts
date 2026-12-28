/** Image imports resolve to a data URI, inlined by the `dataurl` loader in tsup.config.ts. */
declare module '*.png' {
  const source: string
  export default source
}

declare module '*.webp' {
  const source: string
  export default source
}
