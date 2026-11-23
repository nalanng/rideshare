# Decisions

## Alternatives produced
| Id | Layout | Palette | Card |
|---|---|---|---|
| A — Clean | Top tab navigation, horizontal trip rows | Blue `#2459D6` | `cards/alt-a-clean.html` |
| B — Boarding pass | Dark sidebar, ticket-shaped cards | Teal `#0F766E` | `cards/alt-b-boarding-pass.html` |
| C — Antalya Yellow | User-supplied design system (travel-tech, BlaBlaCar-inspired): big search, vertical route timeline, pill buttons, 48 px controls | Yellow `#FFC400` + navy text | `cards/alt-c-antalya-yellow.html`, canvas https://claude.ai/artifact/AAa7EG6EnpZZbAhEg7Zy8L |
| Palettes | — | Indigo, Violet, Emerald, Ocean, Terracotta, Midnight, Plum (all AA) | `cards/palettes.html` |

## Chosen (2026-11-23)
**Layout and components of C, colour palette Terracotta.** User message: "bu tasarımı Terracotta bu paletle uygula".

Why (from the conversation): the user brought their own design system (C) for structure, typography
and components, and preferred the warm Terracotta accent from the palette card over the yellow.

Consequences of swapping the palette:
- Terracotta `#C2410C` takes white text (5.2:1), so primary buttons and the active navigation pill are
  terracotta with white text (C's yellow needed navy text).
- Terracotta is close to the error red, so destructive actions stay text buttons and every one goes
  through a confirmation dialog; error colour deepened to `#B91C1C` (6.5:1) to separate it further.
- Input outline `#7F8DA3` (3.4:1) from C is kept.

## Implementation approach (2026-11-23)
Proposed in chat, not objected to, applied with the "uygula" instruction:
- Keep the current stack (React + plain CSS). Tokens live as CSS custom properties in `src/styles.css`.
- Add only `lucide-react` (icons). Native `<dialog>` for confirmations.
- No Tailwind / shadcn / Radix / React Hook Form / Zod / TanStack Query: they would rewrite working
  form and data code a few weeks before the demo.
- Font: Inter (GT Eesti is commercial and not licensed here); "GT Eesti" stays first in the stack.

## Scope note
The remaining screens (Offer a ride, My trips, confirmation dialog, loading/empty/error states) were
not shown as separate cards before approval; they are derived from the approved C components and
shown to the user as screenshots after implementation.

## Change after review (2026-11-23)
"offer a ride ekranı daha az genişlik kullanmış o kısmı da düzenle": the 760 px form left most of the desktop width empty. Chosen: two columns, form + sticky live preview of the card passengers see, plus factual tips (no invented features). Below 960 px the preview sits under the form.
