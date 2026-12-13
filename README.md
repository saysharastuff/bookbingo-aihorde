# Book Bingo Generator

Create reading challenges with community-powered AI, using a small app that runs in your browser. There is no paid inference subscription, required personal API key, server setup, or GPU to manage.

Created by **[Jaelle Scheuerman (Sayshara)](https://github.com/jaelle)**, the project began in December 2023 as an experiment in making generative AI useful and accessible through a playful, customizable interface. It uses **[AI Horde](https://aihorde.net/)**, where volunteers provide the computing resources for generation.

**The interface runs on your device; the language model runs on a volunteer worker.** The prompt is sent over the internet through AI Horde. This project demonstrates community-supported remote inference rather than on-device model execution.

![Book Bingo Generator displaying a card produced by a real anonymous AI Horde request.](docs/images/book-bingo.png)

## Try it

1. [Download the project ZIP](https://github.com/saysharastuff/bookbingo-aihorde/archive/refs/heads/master.zip) and unzip it, or clone this repository.
2. Open `index.html` in a browser with internet access.
3. Click **Generate a bingo card**. Queue position and progress appear while a volunteer worker processes the request.
4. Review the card, then choose **Save or print card** to print it or save a PDF through your browser.

The card contains 24 generated challenges and a **Reader’s Choice** center square. Model availability and queue times vary. Anonymous access has lower priority; an optional personal AI Horde key can be entered in the page and is kept only in that page session.

The prompt requests family-friendly, middle-grade challenges, but generated content still needs human review. JSON validation checks the card’s structure, not its suitability for a particular reader.

## Learn how it works

**[Read the tutorial: Building an accessible AI-powered reading challenge](docs/tutorial.md)**

The tutorial combines and updates the original three posts. It explains community-supported inference, asynchronous API requests, validation and retries, custom reading themes, styling, and the tradeoffs of volunteer infrastructure.

The app discovers online text workers with sufficient advertised capacity, submits a prompt, polls the generation status, and validates the result before drawing the card. Invalid cards can trigger up to three attempts. Individual requests time out after 20 seconds; the overall wait is limited to five minutes. Cancel stops local waiting and attempts to remove an outstanding remote job.

| File | Purpose |
| --- | --- |
| `index.html` | Interface, controls, and optional session-only API key input. |
| `script.js` | Reading-challenge prompt, card rendering, and page behavior. |
| `horde.js` | Worker discovery, AI Horde requests, response validation, retries, and cancellation. |
| `style.css` | The original dark-page/light-card design, responsive layout, and print styles. |
| `docs/tutorial.md` | The guided explanation and customization examples. |

## Original posts

- [Book Bingo Generator](https://sayshara.com/blog/posts/post-generate-book-bingo/) — December 2, 2023: the reading problem and accessibility goals.
- [Generative Models with AI Horde](https://sayshara.com/blog/posts/post-book-bingo-behind-the-scenes-part-one/) — December 9, 2023: community compute, anonymous access, and practical limitations.
- [Customizing Book Bingo Challenges](https://sayshara.com/blog/posts/post-book-bingo-behind-the-scenes-part-two/) — January 6, 2024: prompts, personal keys, and styling.

The posts remain unchanged as records of the original project. Follow this repository’s tutorial for the refreshed implementation. The original deployment at `bingo.booksfor.life` returned 404 during this refresh; use the local instructions above.

## Development and validation

No packages or build step are required to run the app. For development, you can optionally serve the directory with `python3 -m http.server 8000` and open `http://localhost:8000`.

With Node.js 18 or later:

```bash
npm test
```

The automated checks cover strict card validation, current worker discovery, bounded retries, service errors, cancellation, and timeouts. They use simulated responses and do not submit jobs to AI Horde.

Optional browser checks (install the development dependencies first):

```bash
npm ci
npx playwright install chromium
npm run test:browser
```

These checks exercise rendering, retries, cancellation, error recovery, mobile layout, and printing using simulated requests and a recorded card. They do not submit live jobs.

The December 2026 refresh was also checked with live anonymous AI Horde generation and browser rendering. The screenshot above shows a real generated card. See the tutorial’s validation notes for the distinction between live-service checks and deterministic tests.
