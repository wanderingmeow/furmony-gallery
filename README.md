<div align="center">
  <img src="public/icon-192.png" width="72" height="72" alt="" />

# Furmony Gallery

Furmony's adoption listings, all in one place.

What's open, what it costs, and when it changes. All in one optimized experience.
</div>

<p align="center">
  <a href="https://wanderingmeow.github.io/furmony-gallery/"><strong>Open the gallery</strong></a> •
  <a href="https://wanderingmeow.github.io/furmony-gallery/stats"><strong>Market stats</strong></a> •
  <a href="https://wanderingmeow.github.io/furmony-gallery/official/"><strong>The studio</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/license-MIT-orange?style=flat-square" alt="MIT license" />
</p>

## About

_Furmony Gallery_ is a **static site** that reads the public listings of [Furmony](https://furmony.com) and puts every listing into one feed that loads fast on a phone.

- **One feed.** Built with the best-in-class **SolidJS** framework: only the cards actually on screen are rendered, and there is no virtual DOM tree to maintain or diff. The official site uses full-size pictures as thumbnails, so the 22 covers above the fold cost 14.05 MB there and 1.01 MB here.
- **Search by meaning, or by picture.** **Enhanced search** is off by default and still beta. It turns the search box into a sentence: type `a small dragon that loves meat` and it finds listings that show one, even if those words never appear. You can also upload a convention snapshot or a design draft and get listings that look similar. Both run on an embedding model and are turned on in the panel.
- **Market stats.** `/stats` shows price distribution, colors, species, and new listings per month.
- **Similar listings.** See covers close to the listing you are reading and open any of them for details. When you are done, you can keep browsing along the path you just took instead of scrolling back to the top of the list.
- **Owner accounts.** Like a listing and want to find its owner? Public X, Bilibili, TikTok, Douyin, and Xiaohongshu accounts are listed here, so you do not have to check platform after platform.
- **Debut photos.** The day a suit first appeared, read from the studio's own Bilibili album or its finished-commission post on X, and matched to the listing it later became. Seen next to the design sheet, they show what the studio does between a flat design and a suit you can wear.
- **Five languages.** Whether you read 简体中文, 繁體中文, 日本語, English, or Korean, you can browse in the language you are comfortable with and compare the original whenever you want.
- **Notifications.** Web Push tells you when a listing appears, a lock changes, or the full price moves. Tap a notice to open that listing, or check the bell in the corner for the same list. Subscribing is opt-in; the push service lives outside this repository.
- **Official site rebuild.** The official Furmony homepage is rebuilt as a fast static page at `/official/`, with the same sections and content. A high-performance, secure backend service and admin panel are under construction.

Furmony Gallery does not collect any data by default. Enhanced search is opt-in: when you turn it on, only the text or image you provide is sent to the search service, and that service keeps nothing (Zero Data Retention, ZDR). It needs no account and opens in Safari, Chrome, and other modern browsers as it is. You can add it to your Home Screen for quick access and notifications. Web Push works in supported browsers; on iPhone and iPad, install the site to your Home Screen first.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173/furmony-gallery/
npm test           # offline: mocked APIs, happy-dom, fake-indexeddb
npm run build      # dist/, plus dist/404.html for GitHub Pages SPA fallback
npm run lint       # eslint
npm run format     # prettier
```

## Data and privacy

- Owner accounts and debut photos both use the same collection pipeline: DeepSeek V4.1 Flash 1214 and a Computer Use Agent (CUA), followed by human review.
- Listing and image data live in IndexedDB. Filters, likes, price display mode, and scroll position live in localStorage. A storage warning appears when the browser refuses to keep them.
- With enhanced search off, no queries leave the device. Turning it on sends only what you type or pick.
- The search service keeps nothing: no logs of queries, no images retained.

## Stack

[SolidJS](https://solidjs.com) and TypeScript, with [@solid-primitives/i18n](https://github.com/solid-primitives/solid-primitives) and [@solidjs/router](https://github.com/solidjs/router) · [Vite](https://vite.dev) · [Tailwind CSS](https://tailwindcss.com) v4 · [@panzoom/panzoom](https://github.com/anvaka/panzoom) for full-screen zoom · [uPlot](https://github.com/leeoniya/uPlot) for the charts · [Ant Design icons](https://ant.design) · [Vitest](https://vitest.dev) with happy-dom and fake-indexeddb.

## Credits and license

[MIT](LICENSE). All furry assets belong to Furmony (furmony.com) and their original authors.

Sources for the backend services and the official-site rebuild are not included in this repository. If you are interested in a deployment or partnership, feel free to reach out.

Built by a long-horizon coding agent on a local machine, along with a human who cares about user experience and privacy.
