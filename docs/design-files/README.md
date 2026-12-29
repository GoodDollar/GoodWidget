# Design files

Use the approved Penpot design to generate the build handoff without a browser or plugin. The implementing agent uses `design-spec.md` and `meta.json`; no Penpot access is needed.

- `scripts/penpot-extract-spec.mjs` reads Penpot's API and writes the local `<feature>/spec/` inputs.
- `scripts/spec-to-tamagui.mjs` translates those inputs with `meta.json` and the current GoodWidget preset.
- Commit `design-spec.md` and `meta.json` only. Do not commit raw exports, credentials or logs.

## Export and build

1. Confirm the approved file and the Components and Journey pages. Use the file UUID from the Penpot link; use exact page names or page UUIDs. Number the top-level journey frames, and put transitions in text layers named `Transition: <exact frame name>`. Put shared assumptions in the `Journey notes` layer. Use `WidgetSlot` for widgets that are mounted as-is.
2. Use Node 24. In DesignAgent, let OneCLI inject the existing Penpot PAT on `design.penpot.app/api/main/methods/get-file`; do not add an Authorization header yourself. For a proxy-aware Node run:

   ```sh
   NODE_USE_ENV_PROXY=1 node docs/design-files/scripts/penpot-extract-spec.mjs \
     docs/design-files/ecosystem-wrapper '<file-uuid>' \
     'Ecosystem Widget Components' 'Ecosystem Widget Journey'
   ```

   For a local test outside OneCLI, pass `PENPOT_PAT` using an untracked env file with Node's `--env-file` flag. Never paste the token into the command, Git or chat. If switching from an older export, move the old local `spec/` aside first.
3. Update `meta.json` only for approved component-to-code mapping or open-question changes, then regenerate and check:

   ```sh
   node docs/design-files/scripts/spec-to-tamagui.mjs docs/design-files/ecosystem-wrapper
   node docs/design-files/scripts/spec-to-tamagui.mjs docs/design-files/ecosystem-wrapper --check
   ```
4. Check the Markdown diff against the approved design and record the source revision reported by the exporter. Commit the reviewed handoff, not the raw input files.

`--check` rejects stale Markdown and validation errors (unknown tokens, missing code targets or unmapped instances). The existing Wrapper reference reports `input.disabledOpacity` as missing in `presets.ts`; resolve that separately with the design owner. Data export is not visual verification of Light/Dark or live implementation QA.
