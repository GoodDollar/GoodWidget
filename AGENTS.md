# GoodWidget agent instructions

Before exploring code, running commands, or preparing changes, read the [GoodDollar contribution guidelines](https://github.com/GoodDollar/.github/blob/master/CONTRIBUTING.md) in full. Then read [README.md](README.md) for the repository overview and instructions. Follow the relevant issue and scoped repository instructions. If a required reference is unavailable, stop and report it.

## Building widgets

- Read [ARCHITECTURE.md](ARCHITECTURE.md) and [the widget author instructions](docs/widget-author-instructions.md) before building a widget. Use the [theming contract](docs/architecture/theming-contract.md) for changes to tokens, themes, primitives, or override behavior.
- Put each new widget and its widget-specific components in its own `packages/` package. Add components to `packages/ui` only when they are reusable across widgets. Keep provider/runtime logic in `packages/core` and the web-component bridge in `packages/embed`.
- Use existing design-system primitives first. Use tokens for static values and themes for semantic values. Keep Tamagui configuration in `packages/ui`; derive themes from the effective tokens before creating the configuration. Do not put base tokens or themes in `packages/core`, deep-merge created Tamagui objects as the main override model, or bypass the provider-first runtime.
- Treat public component names and theme targets as API. Ask before adding public theme targets, changing override precedence, moving logic across package boundaries, or adding wallet/provider abstractions or dependencies.
- Render `<WidgetVersion name="..." version={version} />` from `@goodwidget/ui` in every widget. Document significant changes, modularize large components and hooks where useful, and preserve existing comments when refactoring unless asked otherwise.

## Widget stories and tests

- For new widgets, components, and UI changes, add Storybook examples and Playwright smoke tests in widget-specific folders. Cover main flows and states, including empty and error states. Use the custodial and non-custodial fixtures in `examples/storybook/src/fixtures/` where applicable.
- Use `pnpm test:storybook` for story interaction tests and `pnpm test:demo` for Playwright. See [demo environment](docs/demo-environment.md) and the [QA guide](docs/qa-guide.md) for setup, fixtures, and evidence.
- Capture relevant UI states with Playwright `page.screenshot()` calls, name screenshots by flow and state, and keep the evidence current. Curated widget screenshots belong in `tests/widgets/<widget-name>/test-results/`; transient Playwright artifacts belong in the root `/test-results/`. Preserve the anchored root ignore rule and nested tracked evidence.

## Planning a widget issue

When asked to create or refine a widget plan, follow the **Create the plan** section of the [spec template](.github/ISSUE_TEMPLATE/goodwidget-spec-template.yml). Ask for missing details. Create the plan as a new `[DRAFT][PLAN]` Task sub-issue without changing the parent; request review rather than implementing it. Only an assigned `[PLAN]` issue without `[DRAFT]` may be executed. If an assigned issue is marked `[DRAFT]`, ask for clarification before changing code.

---

## Project Structure

```text
GoodWidget/
  AGENTS.md                          # this file — agent operating guide
  ARCHITECTURE.md                    # system overview and package responsibilities
  packages/
    ui/            # design-system: tokens, themes, config, primitives
    core/          # runtime: GoodWidgetProvider, hooks, host detection, wallet context
    embed/         # web-component bridge: Shadow DOM, CSS custom property reading
    claim-widget/  # example publishable widget
  examples/
    react-web/     # React web demo
    html/          # plain HTML web-component demo
    expo/          # Expo / React Native demo
    storybook/
      src/
        stories/
          <widget-name>/          # one subfolder per widget
            *.stories.tsx
          design-system/          # stories not tied to a specific widget
  tests/
    design-system/                # Playwright tests mapped to design-system stories
    widgets/<widget-name>/        # Playwright tests mapped to widget stories
  docs/
    PACKAGING.md                     # packaging and distribution guide
    demo-environment.md              # Storybook, Playwright, demo routes, fixtures
    architecture/
      theming-contract.md            # detailed Tamagui/theming rules
```

### Package boundaries

| Package          | Owns                                                                           |
| ---------------- | ------------------------------------------------------------------------------ |
| `packages/ui`    | UI primitives, tokens, themes, presets, config assembly, design-system exports |
| `packages/core`  | runtime/provider/context, theming boundary wiring                              |
| `packages/embed` | web-component bridge behavior, CSS property reading                            |
| widget packages  | feature-specific UI and SDK-backed flows                                       |

---

## Testing And QA (Summary)

- Story interaction checks: `pnpm test:storybook`.
- Playwright QA/state-flow checks: `pnpm test:demo`.
- Root Playwright runtime artifacts (trace/video/attachments): `/test-results/` (gitignored).
- Curated widget screenshots are tracked evidence in `tests/widgets/<widget-name>/test-results/`.
- Keep the anchored `/test-results/` ignore rule; do not ignore or relocate nested widget evidence.
- Detailed workflow, fixture behavior, and QA reporting template live in
  [`docs/demo-environment.md`](docs/demo-environment.md) and [`docs/qa-guide.md`](docs/qa-guide.md).

---

## Formatting And Commit Hygiene

- Save edited files and run `pnpm exec prettier --write <touched-files>` before final
  validation or staging. Format only files touched by the task, not the whole repository.
- Run `pnpm exec prettier --check <touched-files>`, the relevant lint command, and scoped
  tests before committing. ESLint passing does not imply Prettier-clean files.
- Review the final diff and run `git diff --check` before staging. Include intended
  formatting changes in the same commit rather than leaving them for editor format-on-save.
- After committing, pushing, or creating a PR, check `git status --short` again. Report
  remaining changes accurately; do not claim a clean working tree without checking it.
- If formatting changes appear later, inspect them and report their origin when known.
  Do not discard or commit someone else's changes without authorization.
- Commit and push only when explicitly requested.

---

## Always / Ask First / Never

### Always

- Use tokens for static design primitives and themes for contextual semantic values.
- Keep Tamagui config assembly in `packages/ui`.
- Derive themes from the effective token source before creating the Tamagui config.
- Treat public component names and theme targets as API surface (renaming is a breaking
  change for integrators).
- Mirror the issue checklist in the PR body.
- Render `<WidgetVersion name="..." version={version} />` (from `@goodwidget/ui`) in every widget; see `docs/widget-author-instructions.md`.
- Preserve existing code comments when refactoring files unless explicitly asked to remove
  them.

### Ask first

- Adding new public theme targets.
- Changing override precedence.
- Moving logic across package boundaries.
- Adding wallet/provider abstractions or dependencies.
- Expanding the scope of a bounty beyond what the issue body specifies.

### Never

- Author base tokens or base themes in `packages/core`.
- Deep-merge already-created Tamagui token/theme objects as the primary override model.
- Bypass the provider-first runtime path.
- Refactor unrelated primitives or packages while completing a bounty.
- Infer major missing behavior from vague wording in the issue.

---

## PR Requirements

- PR title and description must reference the issue number.
- PR description must include a checklist mirroring the issue's acceptance criteria.
- Do not change code outside the scope described in the issue.
- Do not remove or disable existing tests unless the issue explicitly authorizes it.
- Validate changes against any verification commands listed in the issue.

---

## Reference Routing

Use the right document for each type of task:

| Topic                                                                                            | Reference                                                                        |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- |
| System overview, package responsibilities, data flow                                             | [`ARCHITECTURE.md`](ARCHITECTURE.md)                                             |
| Storybook, Playwright, demo routes, stories, fixtures, test evidence, test folder conventions    | [`docs/demo-environment.md`](docs/demo-environment.md)                           |
| Manual QA flow and reporting template                                                            | [`docs/qa-guide.md`](docs/qa-guide.md)                                           |
| Creating new widgets and widget-local components                                                 | [`docs/widget-author-instructions.md`](docs/widget-author-instructions.md)       |
| Tamagui config, tokens, themes, presets, UI primitives, component names, public override targets | [`docs/architecture/theming-contract.md`](docs/architecture/theming-contract.md) |
| Packaging and distribution                                                                       | [`docs/PACKAGING.md`](docs/PACKAGING.md)                                         |
| Bounty scope, acceptance criteria, verification commands                                         | GitHub issue body                                                                |
