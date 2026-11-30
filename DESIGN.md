# SpaceOne — Unified Design System Specification (`DESIGN.md`)

**Status:** Authoritative Design System (consolidated from Stitch `design.md`, `spaceone/DESIGN.md`, `spaceone_dark/DESIGN.md`, and `technical_precision/DESIGN.md`)

---

## 1. Design Philosophy
SpaceOne merges the structured clarity of Google Workspace, the surgical density of Linear, and modern developer IDE ergonomics. Interfaces eliminate decorative clutter, favor `1px` hairline structural boundaries over heavy drop shadows, and present the **exact same layout hierarchy, typography, and interaction patterns** in both Light and Dark themes.

---

## 2. Typography

| Role | Font Family | Size / Line Height | Weight | Tracking |
|---|---|---|---|---|
| **Interface UI** | `'Inter', -apple-system, BlinkMacSystemFont, sans-serif` | Base `14px / 20px` | `400`–`700` | `0` |
| **Code & Telemetry** | `'JetBrains Mono', ui-monospace, Consolas, monospace` | `12px–13px` | `400`–`500` | `0`, `tabular-nums` |
| **Display Stat** | `Inter` | `28px–30px / 36px` | `700`–`800` | `-0.025em`, `tabular-nums` |
| **H1 (Page Title)** | `Inter` | `24px / 32px` | `700` | `-0.02em` |
| **H2 (Section)** | `Inter` | `18px / 26px` | `600` | `-0.01em` |
| **H3 (Card Title)** | `Inter` | `15px / 22px` | `600` | `-0.005em` |
| **Label / Eyebrow** | `Inter` | `12px / 16px` (`11px` caps) | `500`–`600` | `0.01em` (`0.05em` caps) |
| **Button** | `Inter` | `13px–14px / 18px` | `500`–`600` | `0` |

---

## 3. Unified Color Tokens (`client/src/styles/tokens.css`)

### Light Theme (`[data-theme="light"]`)
- `--color-bg`: `#f9f9ff` (Primary canvas)
- `--color-bg-secondary`: `#f1f3ff` (Secondary / inset canvas)
- `--color-card`: `#ffffff` (Card & primary container surface)
- `--color-surface-subtle`: `#f4f6fa` (Recessed table headers, code blocks, pills)
- `--color-surface-hover`: `#eef1f8` (Row / item hover state)
- `--color-sidebar`: `#ffffff`
- `--color-border`: `#e2e8f0` (`1px` structural outline)
- `--color-border-subtle`: `#eef2f6`
- `--color-text-primary`: `#0f172a`
- `--color-text-secondary`: `#475569`
- `--color-text-muted`: `#64748b`
- `--color-primary`: `#4f46e5` (Hover: `#4338ca`, Light container: `#eef2ff`, Ink on primary: `#ffffff`)
- `--color-accent-warm`: `#d97706` (Warm container: `#fef3c7`)
- `--color-success`: `#065f46` / Border `#a7f3d0` / Bg `#ecfdf5` / Bar `#10b981`
- `--color-warning`: `#92400e` / Border `#fde68a` / Bg `#fffbeb` / Bar `#f59e0b`
- `--color-error`: `#991b1b` / Button bg `#dc2626` (`#ffffff` ink) / Border `#fecaca` / Bg `#fef2f2`
- `--color-info`: `#1e40af` / Border `#bfdbfe` / Bg `#eff6ff`

### Dark Theme (`[data-theme="dark"]` & `html.dark`)
- `--color-bg`: `#0d1117` (Deep charcoal canvas)
- `--color-bg-secondary`: `#161b22` (Near-black sidebars & recessed code/terminal panes)
- `--color-card`: `#1c2128` (Elevated card surface)
- `--color-surface-elevated`: `#22272e` (Dropdowns, modals, nested highlights)
- `--color-surface-subtle`: `#161b22`
- `--color-surface-hover`: `#262c36`
- `--color-sidebar`: `#161b22`
- `--color-border`: `#30363d`
- `--color-border-subtle`: `#262b33`
- `--color-text-primary`: `#f0f6fc`
- `--color-text-secondary`: `#adbac7`
- `--color-text-muted`: `#768390`
- `--color-primary`: `#6366f1` (Hover: `#4f46e5`, Light container: `rgba(99, 102, 241, 0.16)`, Ink: `#ffffff`)
- `--color-accent-warm`: `#e6d5b8` (Warm container: `rgba(230, 213, 184, 0.12)`)
- `--color-success`: `#3fb950` / Bg `rgba(63, 185, 80, 0.15)` / Border `rgba(63, 185, 80, 0.3)`
- `--color-warning`: `#d29922` / Bg `rgba(210, 153, 34, 0.15)` / Border `rgba(210, 153, 34, 0.3)`
- `--color-error`: `#f85149` / Button bg `#da3633` (`#ffffff` ink) / Bg `rgba(248, 81, 73, 0.15)` / Border `rgba(248, 81, 73, 0.3)`
- `--color-info`: `#58a6ff` / Bg `rgba(88, 166, 255, 0.15)` / Border `rgba(88, 166, 255, 0.3)`

---

## 4. Layout, Spacing, Radii & Elevation

- **Spacing scale:** `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `48px` (`--space-1`..`--space-8`).
- **Shell dimensions:**
  - Desktop expanded sidebar: `240px` | Collapsed icon rail: `64px`
  - Sticky topbar height: `56px`
  - Max content container width: `1440px`
  - Card padding: `20px` (compact `16px`)
- **Border radii:**
  - Buttons, inputs, compact chips: `8px` (`--radius-md`)
  - Cards, tables, workspace panels: `12px` (`--radius-lg`)
  - Modals & hero banners: `16px` (`--radius-xl`)
  - Status pills & filter tags: `9999px` (`--radius-full`)
- **Shadows:**
  - Light: `--shadow-card: 0 1px 2px rgba(15, 23, 42, 0.04)`, `--shadow-lg: 0 20px 25px -5px rgba(15, 23, 42, 0.08)`
  - Dark: `--shadow-card: 0 2px 6px rgba(0, 0, 0, 0.35)`, `--shadow-lg: 0 16px 32px rgba(0, 0, 0, 0.5)`
- **Responsive breakpoints:** Mobile `< 768px`, Tablet / Drawer transition `< 1024px`, Desktop `>= 1200px`.

---

## 5. Architecture & Honesty Rules

1. **Single Token Layer:** No competing `:root` accent tokens or raw hardcoded colors in page JSX.
2. **Iconography:** Unified `lucide-react` strokes (`1.75px`–`2px`) across navigation, actions, cards, and states.
3. **Six Non-Nested Route Shells:** `PublicLayout`, `AuthLayout`, `FocusLayout`, `AppLayout`, `AdminLayout (platform)`, `AdminLayout (institution)`.
4. **Zero Fabricated Metrics:** Only display persisted backend fields and genuine calculations; omit or render empty states for unavailable metrics (no fake GPA, placements, cohorts, heatmaps, proctoring claims, billing plans, team members, or API tokens).
5. **Canonical References:** `career_passport_2` + `career_passport_dark` govern Career Passport (`career_passport_1` retired). Coding Profiles use user-managed free-text `platformName` + external `profileUrl` only.
