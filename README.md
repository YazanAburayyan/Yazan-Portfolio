# Yazan Aburayyan portfolio

Static single-file HTML/CSS/JavaScript portfolio, based on the original design in commit `8ba5086`, with approved content updates and glass materials. No framework or runtime dependencies were introduced.

## Local development

Node.js 22+; no npm package install or environment variables required.

```sh
npm run dev
```

Open http://127.0.0.1:4173. The preserved Three.js/Vanta animated background uses its original external CDN URLs and requires internet access.

```sh
npm run lint
npm test
npm run build
```

`dist/` contains only public site assets: HTML, certificate images, the approved CV PDF, and icon assets/licenses. Stop dev and run `npm run preview` to serve the production output on port 4173.

## Browser verification

With dev running, `npm run test:browser` uses locally installed Windows Chrome and the DevTools Protocol. It requires network access for the existing animation CDNs and debugging port 9222. Browser profiles, screenshots, original-reference snapshots, and results stay in ignored `.qa/`.

Structural checks validate the original CSS baseline, navigation destinations, section order, inline JavaScript, local asset existence, and library SVG provenance. There is no TypeScript in this project.

## Approved implementation

- Original section structure, typography, particle animation, card shapes, and responsive layout.
- Light/dark glass surfaces with opaque fallbacks and unfiltered nested cards.
- Full-name navbar branding, icon navigation, theme label, active-section indication, and working Download CV link.
- Barakat Alhoot Cars, Curafile, and Teeth reflect the latest CV; GitHub Portfolio is retained. Both ZANX cards remain removed.
- Compact Education, Professional Training, Languages, and Work Availability column. Training links use native accessible certificate dialogs; original certificate slider is preserved.
- Transparent footer, social links, dynamic copyright year, and smooth Back to Top.
- Official local Lucide and Simple Icons assets, licenses, and provenance in `assets/icons/`.

`assets/Yazan_Aburayyan_CV.pdf` is the latest owner-provided, two-page PDF and downloads as `Yazan_Aburayyan_CV.pdf`. The superseded PDF was removed. The professional headline is Software Developer | IT Engineer | Digital Solutions. No fabricated screenshots or unsupported project stack claims are included. The original site is English-only; directional layout checks do not imply a translated Arabic version.

## Deployment

Use the existing GitHub `main` branch and existing Vercel project/domain. Keep existing project settings; do not create a replacement project. The dependency-free `npm run build` produces `dist/`; source `index.html` remains directly deployable by a static configuration. No secrets or environment variables are needed by the site.

Only intended public source/support files are committed. `.claude-flow/`, `.qa/`, `.vercel/`, environment files, private key files, dependencies, and generated build output are excluded. Deployment results are reported in the completion message rather than guessed in advance.
