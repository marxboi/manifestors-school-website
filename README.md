# Manifestors School Website

A modular Next.js website prototype updated with the school's supplied identity materials.

## Included

- Manifestors School branding and cropped crest from the supplied exercise-book cover
- Purple and lime-green visual palette sampled from the book cover
- Mission and vision transcribed from the photographed school display board
- Motto: Total Excellence
- Address: 3, Unity Street, Gbesoke Bus Stop, Agbede Transformer Centre, Ikorodu, Lagos State
- Phone numbers: 08052675642 and 08025558933
- Learning stages: Kindergarten, Nursery, Basic and College
- Core values that are legible in the supplied display-board photograph
- Responsive homepage and editable modular components

## Run locally

1. Install Node.js LTS.
2. Extract the ZIP and open this project folder in VS Code.
3. Run `npm install`.
4. Run `npm run dev`.
5. Visit http://localhost:3000.

## Editing

- `data/school.ts`: school name, motto, address, phone, mission, vision, learning stages and values.
- `components/layout/`: brand, header, top bar and footer.
- `components/sections/`: homepage content sections.
- `app/globals.css`: colours, typography, spacing and responsive styling.
- `public/images/school-building.jpg`: replace the temporary school photograph later.
- `public/images/manifestors-crest.svg`: official school crest supplied by the school.

## Confirm before public launch

The board appears to say “royal and excellent attention”; that wording is transcribed as visible and should be confirmed by management. Some core-value text is obscured in the photograph, so the values list is limited to clearly readable items. Confirm the official public names for the four learning stages. The Parent Portal is still a demo notice; no live student records or authentication are connected. Do not add real student information until the school authorizes deployment and access controls are in place.

## Phase 2 — Administrator dashboard

- Use the **Admin** button in the homepage navigation, or visit `/admin/login`, to sign in. After signing in, you are redirected to the `/admin` dashboard.
- Dashboard figures, activities and student profiles are fictional demonstration data.
- Search in the sample student directory works in the browser.
- Quick actions are placeholders and do not save data yet.
- Initial database foundation: `supabase/migrations/001_initial_school_schema.sql`.
- Phase notes: `docs/PHASE-2-ADMIN-DASHBOARD.md`.

### Supabase setup (not connected yet)

Copy `.env.example` to `.env.local` when we begin integration and add the Supabase project URL and anon/publishable key. Never expose the service-role key in frontend code.

## Official school logo

The supplied Manifestors School crest is stored at `public/images/manifestors-crest.svg`.
The website header and administrator dashboard use this asset. Replace this file to update the crest in both places.

## Latest visual update

- `public/images/manifestors-crest.svg` is the flat 2D purple/green school crest used in the header and admin area.
- `public/images/school-building.jpg` is the enhanced, correctly oriented school courtyard photograph used as the homepage hero background.
- Replace either asset in `public/images/` to update the branding or school photograph later.
