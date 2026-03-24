# RockYou Explorer

**Search, browse, and analyze 14.3 million passwords from the 2009 RockYou data breach.**

A free, educational cybersecurity tool for exploring the most widely used password wordlist in security research. Test password strength with real-time crack time estimates.

**[Live Demo](https://vincentpeters.github.io/rock-you-dict/)**

![RockYou Explorer](og-image.png)

## Features

- **Password Statistics** — Length distribution, character class breakdown, and top 50 most common passwords
- **Search** — Full-text search across 14.3M passwords with contains, starts-with, and exact match filters. Parallel Web Worker search (20 batches) for fast results
- **Browse** — Paginated browsing with 5,000 passwords per page, keyboard navigation, and jump-to-rank
- **Password Strength Tester** — Powered by [zxcvbn](https://github.com/dropbox/zxcvbn) (Dropbox/OWASP recommended). Shows crack time estimates for 4 attack scenarios:
  - Brute force (rate limited)
  - Brute force (unlimited)
  - Dehashed (bcrypt)
  - Dehashed (MD5/SHA1)
- **RockYou Lookup** — Check if a password appears in the breached dataset
- **Dark/Light Mode** — Respects system preference with manual toggle

## Tech Stack

- **Zero dependencies** — Pure vanilla HTML, CSS, and JavaScript (no frameworks, no build tools)
- **Client-side only** — All processing happens in the browser, no server required
- **Web Workers** — Parallel chunk processing for 20x faster search
- **Static hosting** — Runs on GitHub Pages

## How It Works

The 14.3M password dataset is pre-processed into 500 chunks (~28,700 lines each). The browser lazily loads chunks on demand for browsing and uses parallel Web Workers for searching. Statistics are pre-computed and served from a JSON file.

## Setup

1. Clone the repo
2. Download `rockyou.txt` and place it in the project root
3. Generate the data chunks:

```bash
node scripts/process.mjs
```

4. Serve with any static HTTP server:

```bash
npx serve .
```

## About the RockYou Breach

The RockYou data breach occurred in December 2009 when hackers exploited a SQL injection vulnerability in the RockYou social application platform, exposing ~32 million user accounts. The passwords were stored in plaintext. The resulting wordlist (`rockyou.txt`) is included by default in Kali Linux and is the standard dictionary for penetration testing.

This tool is built for **educational purposes** — understanding password patterns helps security professionals design better policies and educate users.

## License

MIT

---

Made for KDG by [Studio Vinnie](https://vinnie.studio)
