# RAVU website: instructions for Claude

## Git workflow (always)

1. Start every change from the latest `staging` branch, on a new branch named for the change.
2. Push the branch and open a pull request **into `staging`** (never into `main`).
3. Once the build passes and the PR has no merge conflicts, **merge the PR into `staging`** yourself. Don't stop at an open PR.
4. Never push directly to `staging` or `main`, and never merge into `main`. Promoting `staging` to `main` is done by the team.

## Skills

Project skills live in `.claude/skills/` (list and sources in its README). For UI work use
`impeccable` and `design-taste-frontend` (tasteskill), with `shadcn` for component and icon conventions (icons come from `lucide-react`); for Laravel and data work use
`laravel-patterns` and the `backend-design` discipline skills.

## Helper text goes behind an info icon (always)

Explanations never sit inline under a field or heading: form hints, formats and file limits,
section and card descriptions, rules like "changes go live right away", and option descriptions
go in `resources/js/Components/InfoTip.jsx` (an (i) icon with a popover), placed next to the label
or heading they explain. Labels, values, status, empty states and error messages stay visible.
Shared pieces already take this: `Field hint`, `Dialog info`, and `info` on the admin `Card`,
`SectionHeading` and `ChartCard`.

## Dropdowns use the shared Select (always)

Every dropdown in every form (partner portal and Super Admin) uses `resources/js/Components/Select.jsx`,
styled like the Business category picker: a field-style button with a chevron and a white list card that
ticks the chosen row. Don't add a native `<select>`. Use `size="sm"` for compact admin filters; long lists
get a search box automatically. Where people may add their own entry (business and product categories), pass `creatable`.

## Before opening a PR

- Run `npm run build` and fix anything it reports.
- For changes to the public pages, check them in a browser at phone (390px) and desktop (1440px) widths.
- Page copy lives in `resources/content/*.json`. These are only the defaults: anything published through the Super Admin content editor overrides them, so mention that in the PR when copy changes.
