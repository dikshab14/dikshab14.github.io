# dikshabhandari.de

Personal website of Diksha Bhandari. Built with Jekyll and hosted on GitHub Pages. No theme and no JavaScript libraries: one stylesheet, two small scripts, self-hosted fonts.

## Where things live

| To change | Edit |
| --- | --- |
| Name, role, links, contact form address | `_config.yml` |
| Menu | `_data/nav.yml` |
| Projects | `_data/projects.yml` |
| Research areas | `_data/research.yml` |
| Publications and talks | `_data/publications.yml`, `_data/talks.yml` |
| Page text | `index.html`, `research.html`, `projects.html`, `about.html`, `cv.html`, `contact.html`, `writing.html` |
| Blog posts | `_posts/` (Markdown; add `math: true` to a post to load MathJax) |
| Colours, fonts, spacing | the tokens at the top of `assets/css/site.css` |
| Hero animation | `assets/js/ensemble.js` |

## Preview locally

```bash
bundle install
bundle exec jekyll serve
```

Then open http://localhost:4000.
