# Knowledge Index

Browse compact A–Z groups, search titles and metadata, and save favorites in your browser. Open Tags to filter by any or all selected tags, or by topic, theorist, and related concept. Refresh Library reloads the published catalog.

## Open locally

Open `index.html` in a modern browser. To refresh the local catalog after adding guides, run `node scripts/build-index.mjs` from the repository root.

## Add a guide

Place the standalone HTML file under `documents/`. Include exactly one `<script type="application/json" id="knowledge-index-metadata">` block in its head with `title`, `description`, `primary_topic`, `theorists`, `related_concepts`, and `tags`. The build indexes nested folders and reports invalid metadata with the file path.

## GitHub Pages

In Settings → Pages, select GitHub Actions as the source. Pushes to `main` rebuild the catalog from the guides and deploy the site.
