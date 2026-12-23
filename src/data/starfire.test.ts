// The Starfire adapter turns the shop's rows into the gallery's listing model. The official
// species tag stays on the row; stats and filters fold it through the mapping in domain.ts.
import { describe, expect, it } from "vitest";
import { countedRaceName } from "../model/domain";
import {
  htmlToPlainText,
  mapStarfireListing,
  type StarfireShopRow,
} from "./starfire";

const raw = (over: Partial<StarfireShopRow> = {}): StarfireShopRow => ({
  id: 121,
  images: "/profile/upload/a.jpg",
  characterId: 108,
  character: {
    name: "哈尔德",
    fid: "FID.000108",
    description: "<p>来自海边的一只小家伙</p><p>嫌弃拍照</p>",
  },
  speciesId: 34,
  species: { id: 34, name: "恶魔龙" },
  artistId: 12,
  artist: {
    id: 12,
    name: "TiMowViks",
    avatar: "/profile/upload/artist.jpg",
  },
  estimatedCost: 27000,
  status: "1",
  createTime: "2026-11-10 15:59:00",
  updateTime: null,
  remark: null,
  ...over,
});

describe("mapStarfireListing", () => {
  it("maps the listing, artist, species tag and price", () => {
    const mapped = mapStarfireListing(raw());
    expect(mapped.adoptId).toBe(121);
    expect(mapped.fid).toBe("FID.000108");
    expect(mapped.adoptName).toBe("哈尔德");
    expect(mapped.paintersId).toBe(12);
    expect(mapped.productId).toBe(108);
    expect(mapped.adoptPicture).toBe(
      "https://fur-starfire.com/prod-api/profile/upload/a.jpg",
    );
    expect(mapped.adoptHeadPicture).toBe(mapped.adoptPicture);
    expect(mapped.harmonyPainterVo).toEqual({
      painterid: 12,
      painterName: "TiMowViks",
      avatarPhoto:
        "https://fur-starfire.com/prod-api/profile/upload/artist.jpg",
    });
    // The tag keeps Starfire's official species name.
    expect(mapped.harmonyRace).toEqual({ raceName: "恶魔龙" });
    expect(mapped.raceId).toBeUndefined();
    expect(mapped.nonrecurringExpense).toBe(27000);
    expect(mapped.allcost).toBe(27000);
    expect(mapped.status).toBe(0);
    expect(mapped.isLock).toBe(0);
    expect(mapped.source).toBe("starfire");
    expect(mapped.remark).toBeUndefined();
    expect(mapped.detailDescription).toBe("来自海边的一只小家伙\n嫌弃拍照");
  });

  it("maps an adopted listing to gallery status 1", () => {
    expect(mapStarfireListing(raw({ status: "2" })).status).toBe(1);
    expect(mapStarfireListing(raw({ status: 2 })).status).toBe(1);
  });

  it("maps the adoption time and commission type", () => {
    const mapped = mapStarfireListing(
      raw({
        adoptionTime: "2026-11-11 10:00:00",
        commissionType: "2",
      }),
    );
    expect(mapped.openTime).toBe("2026-11-11 10:00:00");
    expect(mapped.commissionType).toBe("2");
  });

  it("reads a numeric commission type as the dict value string", () => {
    expect(mapStarfireListing(raw({ commissionType: 5 })).commissionType).toBe(
      "5",
    );
  });

  it("splits comma-separated images and keeps them in detail order", () => {
    const mapped = mapStarfireListing(
      raw({
        images: "/profile/upload/a.jpg,/profile/upload/b c.jpg",
      }),
    );
    expect(mapped.harmonyAdoptDetails).toEqual([
      {
        detailPicture: "https://fur-starfire.com/prod-api/profile/upload/a.jpg",
      },
      {
        detailPicture:
          "https://fur-starfire.com/prod-api/profile/upload/b c.jpg",
      },
    ]);
  });

  it("leaves an unknown species as its official name", () => {
    const mapped = mapStarfireListing(raw({ species: { name: "测试物种" } }));
    expect(mapped.harmonyRace).toEqual({ raceName: "测试物种" });
    expect(mapped.raceId).toBeUndefined();
  });

  it("keeps the official tag on the row while the counting name is folded", () => {
    const mapped = mapStarfireListing(raw());
    expect(mapped.harmonyRace?.raceName).toBe("恶魔龙");
    expect(countedRaceName(mapped)).toBe("龙");
  });

  it("rejects a row without a finite numeric id", () => {
    expect(() => mapStarfireListing({ id: "125" })).toThrow(
      "invalid Starfire listing row",
    );
    expect(() => mapStarfireListing({ id: NaN })).toThrow(
      "invalid Starfire listing row",
    );
    expect(() => mapStarfireListing({ id: Infinity })).toThrow(
      "invalid Starfire listing row",
    );
    expect(() => mapStarfireListing(null)).toThrow(
      "invalid Starfire listing row",
    );
  });

  it("ignores non-string fields instead of throwing", () => {
    const mapped = mapStarfireListing({
      id: 7,
      images: 123,
      character: { fid: 99, name: null, description: { html: true } },
      artist: { id: "bad", name: 5, avatar: 42 },
      species: { name: false },
      estimatedCost: "free",
      status: null,
      adoptionTime: 123,
      commissionType: { value: 1 },
      createTime: 123,
      updateTime: {},
      remark: [],
    });
    expect(mapped.adoptId).toBe(7);
    expect(mapped.productId).toBe(7);
    expect(mapped.fid).toBeUndefined();
    expect(mapped.adoptName).toBeUndefined();
    expect(mapped.adoptPicture).toBeUndefined();
    expect(mapped.harmonyAdoptDetails).toBeUndefined();
    expect(mapped.harmonyPainterVo).toEqual({
      painterid: 0,
      painterName: undefined,
      avatarPhoto: undefined,
    });
    expect(mapped.harmonyRace).toBeUndefined();
    expect(mapped.nonrecurringExpense).toBe(0);
    expect(mapped.status).toBe(0);
    expect(mapped.detailDescription).toBeUndefined();
    expect(mapped.createTime).toBeUndefined();
    expect(mapped.updateTime).toBeUndefined();
    expect(mapped.openTime).toBeUndefined();
    expect(mapped.commissionType).toBeUndefined();
    expect(mapped.remark).toBeUndefined();
  });
});

describe("htmlToPlainText", () => {
  it("removes tags and block markup, keeping line breaks", () => {
    expect(htmlToPlainText("<p>A</p><p>B</p>")).toBe("A\nB");
    expect(htmlToPlainText("<p>A<br>B</p>")).toBe("A\nB");
  });

  it("drops scripts, styles and event-bearing markup", () => {
    const html =
      "<p>Hello</p><script>alert(1)</script><img src=x onerror=alert(1)>";
    const text = htmlToPlainText(html);
    expect(text).toBe("Hello");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("onerror");
  });

  it("decodes entities and keeps nested block breaks", () => {
    expect(
      htmlToPlainText("<p>A &amp; B</p><ul><li>One</li><li>Two</li></ul>"),
    ).toBe("A & B\nOne\nTwo");
    expect(htmlToPlainText("<p>Hi<p>There")).toBe("Hi\nThere");
  });

  it("treats escaped markup as text", () => {
    expect(htmlToPlainText("<p>&lt;b&gt;safe&lt;/b&gt;</p>")).toBe(
      "<b>safe</b>",
    );
  });

  it("answers undefined for empty input", () => {
    expect(htmlToPlainText("")).toBeUndefined();
    expect(htmlToPlainText("<p><br></p>")).toBeUndefined();
  });

  it("does not overflow on deeply nested markup", () => {
    const depth = 5000;
    const html = "<div>".repeat(depth) + "text" + "</div>".repeat(depth);
    expect(htmlToPlainText(html)).toBe("text");
  });
});
