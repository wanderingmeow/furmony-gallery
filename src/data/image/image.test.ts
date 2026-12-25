// Functional tests for the picture module: the signed URL map, the sizes, and the probe. No
// network, no rendering. fake-indexeddb provides a real-ish IndexedDB; localStorage comes from
// the testSetup shim.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type ImageModule = typeof import("./index");

// One module per test, because the map and the dirty set live at module level.
let img: ImageModule;
beforeEach(async () => {
  vi.resetModules();
  img = await import("./index");
});

// The write is reached the way the page reaches it: register for the exit, then let one arrive.
const flushOnExit = async (): Promise<void> => {
  img.flushUrlMapOnExit();
  window.dispatchEvent(new Event("pagehide"));
  await new Promise((done) => setTimeout(done, 10));
};

describe("stableImageUrl (img_url_map)", () => {
  it("maps a signed URL (with ?) and remembers the first-seen URL", () => {
    const first = img.stableImageUrl("https://a.jpg?sig=1");
    // same path with a different signature returns the remembered one
    expect(img.stableImageUrl("https://a.jpg?sig=999")).toBe(
      "https://a.jpg?sig=1",
    );
    expect(first).toBe("https://a.jpg?sig=1");
  });

  it("bypasses no-query URLs entirely (nothing stored, raw returned)", () => {
    expect(img.stableImageUrl("https://plain.jpg")).toBe("https://plain.jpg");
  });

  it("passes undefined through", () => {
    expect(img.stableImageUrl(undefined)).toBeUndefined();
  });

  it("persists dirty entries to IndexedDB and reloads them on a fresh module", async () => {
    img.stableImageUrl("https://a.jpg?x=1");
    await flushOnExit();

    vi.resetModules();
    img = await import("./index");
    await img.initImageUrlMap();

    // remembered URL from DB wins over the fresh signature
    expect(img.stableImageUrl("https://a.jpg?y=2")).toBe("https://a.jpg?x=1");
  });

  it("a load that failed leaves the dead address out of the map", () => {
    const dead = img.stableImageUrl("https://cdn.example/1.jpg?sig=old");
    // The API signs again. The map still answers the address it already has.
    img.stableImageUrl("https://cdn.example/1.jpg?sig=new");

    const el = { src: dead, dataset: {} } as unknown as HTMLImageElement;
    img.onImageError({ target: el } as unknown as Event);

    expect(img.stableImageUrl("https://cdn.example/1.jpg?sig=again")).toBe(
      "https://cdn.example/1.jpg?sig=new",
    );
  });

  it("the address a failed load corrected is what the next visit reads", async () => {
    const dead = img.stableImageUrl("https://cdn.example/2.jpg?sig=old");
    img.stableImageUrl("https://cdn.example/2.jpg?sig=new");

    const el = { src: dead, dataset: {} } as unknown as HTMLImageElement;
    img.onImageError({ target: el } as unknown as Event);
    await flushOnExit();

    vi.resetModules();
    img = await import("./index");
    await img.initImageUrlMap();
    expect(img.stableImageUrl("https://cdn.example/2.jpg?sig=later")).toBe(
      "https://cdn.example/2.jpg?sig=new",
    );
  });
});

describe("fallback cover mirrors", () => {
  const RAW = "covers/55.webp";
  const FIRST =
    "https://testingcf.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/covers/55.webp";

  it("maps a relative cover to the first CDN mirror", () => {
    expect(img.stableImageUrl(RAW), "the first mirror is used").toBe(FIRST);
  });

  it("keeps the official provider's covers as given", async () => {
    const { coverCandidates } = await import("../listingProviders");
    expect(
      coverCandidates(RAW, "official"),
      "official covers stay as given",
    ).toEqual([RAW]);
  });

  it("builds the raw mirror with the repository path", async () => {
    const { coverCandidates } = await import("../listingProviders");
    const candidates = coverCandidates(RAW, "fallback");
    expect(
      candidates[candidates.length - 1],
      "the raw mirror uses repo/branch, not repo@branch",
    ).toBe(
      "https://raw.githubusercontent.com/wanderingmeow/furmony-gallery/static/covers/55.webp",
    );
  });

  it("rotates through every CDN mirror on error and then stops", async () => {
    const { coverCandidates } = await import("../listingProviders");
    const expected = coverCandidates(RAW, "fallback");
    const el = {
      src: img.stableImageUrl(RAW),
      dataset: {},
    } as unknown as HTMLImageElement;
    const seen = [el.src];
    while (img.onImageError({ target: el } as unknown as Event))
      seen.push(el.src);
    expect(seen, "every mirror is tried once").toEqual(expected);
    expect(el.src, "the last mirror is left on the element").toBe(
      expected[expected.length - 1],
    );
  });

  it("updates the remembered address so a later read skips the failed host", () => {
    const first = img.stableImageUrl(RAW);
    const el = { src: first, dataset: {} } as unknown as HTMLImageElement;
    expect(
      img.onImageError({ target: el } as unknown as Event),
      "the retry moved to the next mirror",
    ).toBe(true);
    expect(img.stableImageUrl(RAW), "the map remembers the retry target").toBe(
      el.src,
    );
    expect(el.src, "the retry target differs from the first mirror").not.toBe(
      first,
    );
  });

  it("persists the rotated mirror for the next visit", async () => {
    const el = {
      src: img.stableImageUrl(RAW),
      dataset: {},
    } as unknown as HTMLImageElement;
    img.onImageError({ target: el } as unknown as Event);
    await flushOnExit();

    vi.resetModules();
    img = await import("./index");
    await img.initImageUrlMap();
    expect(
      img.stableImageUrl(RAW),
      "the saved mirror survives a module reset",
    ).toBe(el.src);
  });

  it("starts the retry count again when the element shows a different cover", () => {
    const el = {
      src: img.stableImageUrl("covers/1.webp"),
      dataset: {},
    } as unknown as HTMLImageElement;
    expect(
      img.onImageError({ target: el } as unknown as Event),
      "first retry on the first cover",
    ).toBe(true);
    expect(
      img.onImageError({ target: el } as unknown as Event),
      "second retry on the first cover",
    ).toBe(true);
    el.src = img.stableImageUrl("covers/2.webp")!;
    expect(
      img.onImageError({ target: el } as unknown as Event),
      "the new cover starts its own retry count",
    ).toBe(true);
    expect(el.src, "the new cover is on the element").toContain(
      "covers/2.webp",
    );
    expect(el.src, "the new cover starts at the first mirror").not.toContain(
      "testingcf.jsdelivr.net",
    );
  });

  it("leaves an official signed cover on its signed-address retry", () => {
    const signed = "https://cdn.example/1.jpg?sig=old";
    const el = {
      src: img.stableImageUrl(signed),
      dataset: {},
    } as unknown as HTMLImageElement;
    img.stableImageUrl("https://cdn.example/1.jpg?sig=new");
    expect(
      img.onImageError({ target: el } as unknown as Event),
      "the signed retry swaps to the newer signature",
    ).toBe(true);
    expect(el.src, "the newer signature is on the element").toBe(
      "https://cdn.example/1.jpg?sig=new",
    );
  });

  it("compares mirror and signed addresses by picture identity", () => {
    expect(
      img.imageKey(
        "https://gcore.jsdelivr.net/gh/wanderingmeow/furmony-gallery@static/covers/55.webp",
      ),
      "mirror hosts share the cover key",
    ).toBe("covers/55.webp");
    expect(
      img.imageKey("https://cdn.example/1.jpg?sig=old"),
      "signatures share the picture key",
    ).toBe("https://cdn.example/1.jpg");
  });
});

describe("flushUrlMapOnExit", () => {
  // Mobile Safari fires pagehide and often skips beforeunload, so both are registered and the
  // first one alone writes. A second write would put whatever the reader loaded in the last
  // moments on disk, and that is not what the exit flush is for.
  it("writes once, on whichever exit event arrives first", async () => {
    img.stableImageUrl("https://a.jpg?x=1");
    img.flushUrlMapOnExit();
    window.dispatchEvent(new Event("pagehide"));
    img.stableImageUrl("https://b.jpg?x=2");
    window.dispatchEvent(new Event("beforeunload"));
    await new Promise((done) => setTimeout(done, 10));

    vi.resetModules();
    img = await import("./index");
    await img.initImageUrlMap();
    expect(img.stableImageUrl("https://a.jpg?y=9")).toBe("https://a.jpg?x=1");
    expect(img.stableImageUrl("https://b.jpg?z=9")).toBe("https://b.jpg?z=9");
  });
});

describe("urlPath (the part that identifies an image)", () => {
  it("drops the signature", () => {
    expect(img.urlPath("https://cdn.example/1.jpg?q-signature=abc")).toBe(
      "https://cdn.example/1.jpg",
    );
  });

  it("leaves an unsigned URL alone", () => {
    expect(img.urlPath("https://cdn.example/1.jpg")).toBe(
      "https://cdn.example/1.jpg",
    );
  });

  // The compare also looks at text fields, and a name can end in a question mark.
  it("leaves text alone, question mark and all", () => {
    expect(img.urlPath("这是什么?")).toBe("这是什么?");
    expect(img.urlPath("/relative/path.png?x=1")).toBe(
      "/relative/path.png?x=1",
    );
  });
});

describe("sizedUrl", () => {
  const signed =
    "https://bucket.cos.ap-guangzhou.myqcloud.com/cover/2839.png" +
    "?sign=abc&q-sign-time=1700000000;1700003600";

  it("appends the card preset to a signed address", () => {
    expect(img.sizedUrl(signed, "card")).toBe(
      `${signed}&imageMogr2/thumbnail/600x%3E/quality/80/format/webp/strip`,
    );
  });

  it("appends the detail preset at 1300 and q85", () => {
    expect(img.sizedUrl(signed, "detail")).toBe(
      `${signed}&imageMogr2/thumbnail/1300x%3E/quality/85/format/webp/strip`,
    );
  });

  it("appends the badge preset for the 60 px and 36 px thumbnails", () => {
    expect(img.sizedUrl(signed, "badge")).toBe(
      `${signed}&imageMogr2/thumbnail/180x%3E/quality/80/format/webp/strip`,
    );
  });

  it("starts the parameter with ? when the address has no query yet", () => {
    expect(img.sizedUrl("https://x.cos.myqcloud.com/a.jpg", "card")).toBe(
      "https://x.cos.myqcloud.com/a.jpg?imageMogr2/thumbnail/600x%3E/quality/80/format/webp/strip",
    );
  });

  // A rewritten query is a 403, so the signed text has to come through whole.
  it("leaves the signed address intact in front of the parameter", () => {
    expect(img.sizedUrl(signed, "card")!.startsWith(signed)).toBe(true);
  });

  // 885 kB of one cover was XMP the source carried and the bucket copied into every output.
  it("drops the metadata the source drags along", () => {
    for (const preset of ["card", "detail", "badge"] as const) {
      expect(img.sizedUrl(signed, preset)).toMatch(/\/strip$/);
    }
  });

  // Measured here: for a PNG source the bucket answers AVIF with a lossless file 8x the size.
  it("stays on webp", () => {
    for (const preset of ["card", "detail", "badge"] as const) {
      expect(img.sizedUrl(signed, preset)).not.toMatch(/avif/i);
    }
  });

  // The image cache is keyed by urlPath, which ignores the query, so resizing must not add an entry.
  it("keeps the same cache key as the address it came from", () => {
    for (const preset of ["card", "detail", "badge"] as const) {
      expect(img.urlPath(img.sizedUrl(signed, preset)!)).toBe(
        img.urlPath(signed),
      );
    }
  });

  it("asking twice adds the parameter once", () => {
    const once = img.sizedUrl(signed, "card")!;
    expect(img.sizedUrl(once, "card")).toBe(once);
  });

  // A bucket that stops answering the parameter is retried at the plain address.
  it("an error on a sized address retries with the original address", () => {
    const raw = img.stableImageUrl(signed);
    const el = {
      src: img.sizedUrl(raw, "card"),
      dataset: {},
    } as unknown as HTMLImageElement;
    img.onImageError({ target: el } as unknown as Event);
    expect(el.src).toBe(raw);
    expect(el.src).not.toMatch(/imageMogr2/);
  });

  it("writes the size on the path for a Bilibili address", () => {
    const bili = "https://i0.hdslb.com/bfs/new_dyn/7519fd93.jpg";
    expect(img.sizedUrl(bili, "detail")).toBe(`${bili}@1300w.webp`);
    expect(img.sizedUrl(bili, "card")).toBe(`${bili}@600w.webp`);
    expect(img.sizedUrl(bili, "badge")).toBe(`${bili}@180w.webp`);
  });

  it("writes the size on the path for an album Bilibili address", () => {
    const album = "https://album.biliimg.com/bfs/new_dyn/7519fd93.jpg";
    expect(img.sizedUrl(album, "detail")).toBe(`${album}@1300w.webp`);
    expect(img.sizedUrl(album, "card")).toBe(`${album}@600w.webp`);
    expect(img.sizedUrl(album, "badge")).toBe(`${album}@180w.webp`);
    expect(img.sizedUrl(album, "full")).toBe(album);
  });

  it("asks Bilibili for a format only after the browser says it can", () => {
    const bili = "https://i1.hdslb.com/bfs/new_dyn/a.jpg";
    expect(img.sizedUrl(bili, "detail")).toMatch(/\.webp$/);
  });

  it("asking Bilibili twice writes the size once", () => {
    const once = img.sizedUrl(
      "https://i0.hdslb.com/bfs/new_dyn/a.jpg",
      "detail",
    )!;
    expect(img.sizedUrl(once, "detail")).toBe(once);
  });

  it("leaves anything the bucket cannot resize alone", () => {
    expect(img.sizedUrl("https://other.example.com/a.jpg?x=1", "card")).toBe(
      "https://other.example.com/a.jpg?x=1",
    );
    expect(img.sizedUrl("data:image/jpeg;base64,AAAA", "card")).toBe(
      "data:image/jpeg;base64,AAAA",
    );
    expect(img.sizedUrl("/local/a.jpg", "detail")).toBe("/local/a.jpg");
    expect(img.sizedUrl(undefined, "card")).toBeUndefined();
  });

  it("asks X for the original step and no format", () => {
    const x = "https://pbs.twimg.com/media/Ab1CdEfXyZ0.jpg";
    const medium = img.sizedUrl(x, "detail")!;
    expect(img.sizedUrl(x, "full")).toBe(`${x}?name=orig`);
    expect(img.sizedUrl(medium, "full")).toBe(`${x}?name=orig`);
  });

  it("asks Bilibili for the path without the size suffix", () => {
    const bili = "https://i0.hdslb.com/bfs/new_dyn/7519fd93.jpg";
    expect(img.sizedUrl(bili, "full")).toBe(bili);
    expect(img.sizedUrl(img.sizedUrl(bili, "card")!, "full")).toBe(bili);
  });

  it("asks the bucket with the address it is given", () => {
    const signed = "https://x.cos.myqcloud.com/a.jpg?sign=1";
    const card = img.sizedUrl(signed, "card")!;
    expect(img.sizedUrl(signed, "full")).toBe(signed);
    expect(img.sizedUrl(card, "full")).toBe(card);
  });

  it("takes the original letter off a Qzone address", () => {
    expect(
      img.sizedUrl("https://m.qpic.cn/psc?/TOKEN0/SECRET1!/c", "full"),
    ).toBe("https://m.qpic.cn/psc?/TOKEN0/SECRET1!/b");
  });
});

/** Stands in for the browser's image loader: nothing is fetched, and the test decides when the
 *  download finishes. */
class FakeImage {
  static last: FakeImage | undefined;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  complete = false;
  naturalWidth = 0;
  src = "";
  referrerPolicy = "";
  constructor() {
    FakeImage.last = this;
  }
  arrive(): void {
    this.complete = true;
    this.onload?.();
  }
  broken(): void {
    this.complete = true;
    this.onerror?.();
  }
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("preloadImage", () => {
  beforeEach(() => {
    FakeImage.last = undefined;
    vi.stubGlobal("Image", FakeImage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("settles with the picture once the download finishes", async () => {
    let pic: unknown;
    const job = img.preloadImage("https://a.jpg");
    job.ready.then((p) => {
      pic = p;
    });
    const el = FakeImage.last!;
    el.arrive();
    await flush();
    expect(pic).toBe(el);
  });

  it("settles on a failed load too, so the caller can still show something", async () => {
    let pic: unknown;
    const job = img.preloadImage("https://a.jpg");
    job.ready.then((p) => {
      pic = p;
    });
    FakeImage.last!.broken();
    await flush();
    expect(pic).toBe(FakeImage.last);
  });

  it("names no page, because a host with a referrer rule reads that as the answer", () => {
    img.preloadImage("https://a.jpg");
    expect(FakeImage.last!.referrerPolicy).toBe("no-referrer");
  });

  it("cancel clears an address that is still pending", () => {
    const job = img.preloadImage("https://a.jpg");
    job.cancel();
    expect(FakeImage.last!.src).toBe("");
  });

  it("leaves a load that already finished alone", () => {
    const job = img.preloadImage("https://a.jpg");
    FakeImage.last!.arrive();
    job.cancel();
    expect(FakeImage.last!.src).toBe("https://a.jpg");
  });

  it("a canceled job ignores the answer that arrives later", async () => {
    let settled = false;
    const job = img.preloadImage("https://a.jpg");
    job.ready.then(() => {
      settled = true;
    });
    job.cancel();
    FakeImage.last!.broken();
    await flush();
    expect(settled).toBe(false);
  });
});

describe("the format Bilibili is asked for", () => {
  const bili = "https://i0.hdslb.com/bfs/new_dyn/a.jpg";
  beforeEach(() => {
    FakeImage.last = undefined;
    vi.stubGlobal("Image", FakeImage);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("is webp while the browser has not answered", () => {
    expect(img.sizedUrl(bili, "badge")).toBe(`${bili}@180w.webp`);
  });

  it("is AVIF once the probe draws", () => {
    img.probeAvif();
    FakeImage.last!.naturalWidth = 1;
    FakeImage.last!.arrive();
    expect(img.sizedUrl(bili, "badge")).toBe(`${bili}@180w.avif`);
  });

  it("is webp again when the probe cannot draw", () => {
    img.probeAvif();
    FakeImage.last!.broken();
    expect(img.sizedUrl(bili, "badge")).toBe(`${bili}@180w.webp`);
  });

  it("the probe names no page and carries no download", () => {
    img.probeAvif();
    const el = FakeImage.last!;
    expect(el.referrerPolicy).toBe("no-referrer");
    expect(el.src.startsWith("data:image/avif;base64,")).toBe(true);
  });
});

describe("the size Qzone is asked for", () => {
  // The host writes the size as the last letter of the path: `!/m` is 200x300, `!/c` 640 wide, and
  // `!/b` the original. The token and the tail here are invented; the shape is the host's.
  const psc =
    "https://m.qpic.cn/psc?/V51ExampleAlbumToken/an-invented-path-tail!/b";
  const at = (letter: string): string =>
    psc.replace(/!\/[a-z]$/, `!/${letter}`);

  it("asks the small boxes for a drawn size", () => {
    expect(img.sizedUrl(psc, "badge")).toBe(at("m"));
    expect(img.sizedUrl(psc, "card")).toBe(at("c"));
  });

  // The biggest view opens on the original, and the original is what the album file holds.
  it("leaves the big view on the original", () => {
    expect(img.sizedUrl(psc, "detail")).toBe(psc);
  });

  // The same picture arrives from three hosts, and they answer the same.
  it("answers for the hosts the picture arrives on", () => {
    for (const host of ["a1.qpic.cn", "a.qpic.cn", "photo.store.qq.com"]) {
      const one = psc.replace("m.qpic.cn", host);
      expect(img.sizedUrl(one, "badge"), one).toBe(
        one.replace(/!\/[a-z]$/, "!/m"),
      );
    }
  });

  // An address that already carries a letter was written by a hand that chose it, and a second
  // letter would overwrite that choice.
  it("leaves an address that already asks for less", () => {
    const small = at("l");
    expect(img.sizedUrl(small, "card")).toBe(small);
  });

  it("passes a picture from another host", () => {
    const other = "https://example.com/a.jpg";
    expect(img.sizedUrl(other, "card")).toBe(other);
  });
});
