# Building an accessible AI-powered reading challenge

By **Jaelle Scheuerman (Sayshara)**. Adapted from the Book Bingo series published in December 2023 and January 2024; updated for the repository in December 2026.

This tutorial uses a small reading-challenge generator to show how a browser app can use community-supported AI infrastructure. You can run and customize it without operating a server, owning a GPU, or buying access to a proprietary inference API.

## 1. Start with a useful question

Book bingo makes a long to-be-read list easier to explore: each square suggests a different kind of book to choose. A language model can propose varied challenges, while a small interface turns them into a printable card.

The original project explored a custom GPT before moving to AI Horde to make the experience available without the paid subscription required by that earlier implementation. That is historical context from 2023, rather than a statement about current subscription rules.

The design goal is straightforward: provide a useful application that people can inspect, adapt, and run themselves.

## 2. Understand where the work happens

The app has two parts:

- **Your browser** displays the page, submits requests, checks responses, and draws the bingo card.
- **AI Horde and its volunteer workers** provide the remote language-model inference.

No model weights are downloaded to the reader’s device. The prompt leaves the browser and is processed through the community service. This is an accessible way to use shared compute; it is a different arrangement from running a model on your own hardware.

AI Horde coordinates a distributed pool of workers. Available models, capacity, and response times change as volunteers connect and disconnect. Its kudos system helps manage priority and reward contributions. Consult [AI Horde](https://aihorde.net/) for current account and participation information.

The refreshed app uses the service’s shared anonymous key, `0000000000`, by default. It is a public anonymous-access value, not a private credential. A personal key is optional and can affect queue priority.

## 3. Run the generator

Download the [repository ZIP](https://github.com/saysharastuff/bookbingo-aihorde/archive/refs/heads/master.zip), unzip it, and open `index.html`. Click **Generate a bingo card**.

A browser with internet access is sufficient. The page’s scripts and styles are included in the repository; there is no CDN dependency or package installation for normal use.

For a development server, run:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

### Optional personal key

Expand **Optional AI Horde key** and enter your key in the page. It is held in memory for that page session, sent to AI Horde with requests, and cleared when the page is reloaded. It is not written to browser storage or saved in the repository.

Keep personal keys out of files that you publish. The original post described editing a source-code variable for local use; the refreshed interface gives you an input field instead.

## 4. Discover workers and submit a request

Open `horde.js` to follow the service interaction. The API base used by this implementation is:

```text
https://stablehorde.net/api/v2
```

The client requests `/workers?type=text` and looks for online workers outside maintenance mode that advertise at least 512 output tokens and a 1,024-token context. It ranks advertised performance and prefers instruction/chat model families when available, with other capable models as a fallback. This replaces the original fixed list of model-name fragments.

The client submits a job to `/generate/text/async`. A simplified payload looks like:

```json
{
  "prompt": "Generate 24 unique reading challenges as a JSON object...",
  "models": ["an-available-model-name"],
  "params": {
    "n": 1,
    "max_context_length": 1024,
    "max_length": 512,
    "temperature": 0.7,
    "top_k": 40,
    "top_p": 0.92,
    "rep_pen": 1.1
  },
  "use_default_badwordsids": true
}
```

The model name above is illustrative. The running app selects one from current worker discovery. The API key goes in the `Apikey` header, and a `Client-Agent` header identifies the app using its public repository URL.

The request returns a job ID. That means the request has been accepted; the generated card may not be ready yet.

## 5. Wait without losing the user

The browser polls `/generate/text/status/{id}` every two seconds until the job completes. When available, it shows queue position and the service’s wait estimate. Estimates can change as workers and other jobs change.

The refreshed client includes recovery paths:

- A 20-second timeout for each network request.
- A five-minute overall generation wait limit.
- Up to three generation attempts when completed output is not a valid card.
- Clear messages for unavailable workers, rate limits, failed jobs, and exhausted attempts.
- A Cancel control that stops local waiting and attempts a `DELETE` on the outstanding job’s status endpoint. Remote cancellation is best effort when the network is unavailable.

An existing card stays visible while a replacement is being requested. Cancelling or failing a new request does not discard the previous card.

## 6. Treat model output as input to validate

The prompt in `script.js` asks for a JSON object with the keys `"1"` through `"24"`. The refreshed prompt uses double-quoted JSON examples; the original example used single quotes.

`parseChallenges` in `horde.js` checks that the output contains:

- Exactly 24 numbered entries with the expected keys.
- A nonempty string for every challenge.
- Short values, with an 80-character limit.
- Unique challenges after whitespace normalization and case-insensitive comparison.

It accepts an enclosing Markdown JSON code fence, but otherwise requires parseable JSON. It never evaluates the model’s response as code.

The renderer inserts challenge text with `textContent`, shuffles the validated list, and places **Reader’s Choice** in the center of the 5 × 5 card. Validation makes the response usable by the interface. It does not establish that the challenges are age-appropriate, factually meaningful, or good reading recommendations.

## 7. Make the challenge your own

Near the beginning of `script.js`, find `const prompt`. Preserve the instructions about 24 unique entries and numbered JSON keys, then change the theme or audience.

For example, replace:

```text
Use family-friendly challenges suitable for middle-grade readers.
```

with:

```text
Use family-friendly science-fiction reading challenges suitable for middle-grade readers.
```

Other themes could include a library summer-reading challenge, translated fiction, nature writing, or a book club’s interests. Change one part at a time, then inspect the resulting cards.

If a model repeatedly produces invalid cards, simplify the theme, keep the format instructions explicit, and try again later. A worker being available does not guarantee that its model will reliably follow this particular request.

To change the appearance, edit `style.css`. The `.bingo-cell` rule controls the challenge squares, and `.readers-choice` styles the center. The print rules keep the card usable when saved as a PDF. You can change the design without changing the inference service.

## 8. Understand the tradeoffs

The original posts discussed both the possibilities and the rough edges of community-supported AI. These remain part of the project’s story:

- **Access:** readers can use donated compute without buying their own GPU or a paid inference subscription.
- **Availability:** workers are volunteered, and queue times and model availability vary.
- **Control:** the interface and prompts are editable, while inference is performed on remote infrastructure.
- **Model variation:** instruction following and content behavior vary between models; licensing also depends on the model.
- **Content review:** the original experiments sometimes produced unsuitable categories for children. Asking for family-friendly output and enabling the API’s default bad-word IDs are limited measures. Review cards before using them with a group.

These are useful design considerations when adapting the pattern to another application. The project illustrates how to make an AI-powered interaction easier to access and customize, alongside the work needed to handle imperfect responses and shared infrastructure.

## Validation notes

The December 2026 refresh included a successful anonymous request through AI Horde that returned 24 validated challenges. The browser flow was also checked from a directly opened `index.html`, with a real request, card rendering, and desktop/mobile layouts. The README screenshot comes from that browser check.

Automated tests use simulated API responses to exercise validation, discovery, retries, service errors, timeout behavior, and cancellation. They do not require volunteer compute and do not establish continuing service availability.

## Original series and API reference

1. [Book Bingo Generator](https://sayshara.com/blog/posts/post-generate-book-bingo/) — December 2, 2023.
2. [Generative Models with AI Horde](https://sayshara.com/blog/posts/post-book-bingo-behind-the-scenes-part-one/) — December 9, 2023.
3. [Customizing Book Bingo Challenges](https://sayshara.com/blog/posts/post-book-bingo-behind-the-scenes-part-two/) — January 6, 2024.

The articles remain unchanged. Code examples and setup directions here describe the refreshed repository. The original site at `bingo.booksfor.life` returned 404 during this check; the project can be run using the local instructions above.

For current endpoint definitions, consult the [AI Horde API](https://aihorde.net/api/) and [upstream source](https://github.com/Haidra-Org/AI-Horde).
