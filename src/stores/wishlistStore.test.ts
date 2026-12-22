// The wishlist is kept separately for Furmony and Starfire, so a shared listing id never borrows
// the other studio's heart and a mode switch restores the favourites saved in that mode.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setRebellionMode } from "./displayStore";
import {
  cleanStaleWishlist,
  loadWishlist,
  setWishlist,
  toggleWishlist,
  wishlist,
} from "./wishlistStore";

const listing = (adoptId: number) => ({
  adoptId,
  paintersId: 1,
  productId: 1,
});

beforeEach(() => {
  localStorage.clear();
  setRebellionMode(false);
  setWishlist(new Map());
});

afterEach(() => {
  localStorage.clear();
  setRebellionMode(false);
});

describe("wishlistStore per mode", () => {
  it("loads the Furmony list when rebellion mode is off", () => {
    localStorage.setItem("furmony_wishlist", JSON.stringify({ 5: 10 }));
    localStorage.setItem(
      "furmony_wishlist_starfire",
      JSON.stringify({ 7: 20 }),
    );
    loadWishlist();
    expect([...wishlist().entries()]).toEqual([[5, 10]]);
  });

  it("loads the Starfire list when rebellion mode is on", () => {
    localStorage.setItem("furmony_wishlist", JSON.stringify({ 5: 10 }));
    localStorage.setItem(
      "furmony_wishlist_starfire",
      JSON.stringify({ 7: 20 }),
    );
    setRebellionMode(true);
    loadWishlist();
    expect([...wishlist().entries()]).toEqual([[7, 20]]);
  });

  it("writes a save to the active mode's key only", () => {
    setRebellionMode(true);
    loadWishlist();
    toggleWishlist(listing(9));
    expect(
      JSON.parse(localStorage.getItem("furmony_wishlist_starfire")!),
    ).toHaveProperty("9");
    expect(localStorage.getItem("furmony_wishlist")).toBeNull();
  });

  it("switching back restores the Furmony favourites", () => {
    localStorage.setItem("furmony_wishlist", JSON.stringify({ 5: 10 }));
    localStorage.setItem(
      "furmony_wishlist_starfire",
      JSON.stringify({ 7: 20 }),
    );

    setRebellionMode(true);
    loadWishlist();
    expect([...wishlist().entries()]).toEqual([[7, 20]]);

    setRebellionMode(false);
    loadWishlist();
    expect([...wishlist().entries()]).toEqual([[5, 10]]);
  });

  it("cleans stale entries in the active mode's list", () => {
    localStorage.setItem("furmony_wishlist", JSON.stringify({ 5: 10 }));
    localStorage.setItem(
      "furmony_wishlist_starfire",
      JSON.stringify({ 7: 20 }),
    );
    setRebellionMode(true);
    loadWishlist();
    cleanStaleWishlist(new Set([7, 8]));
    expect([...wishlist().keys()]).toEqual([7]);
    expect(
      JSON.parse(localStorage.getItem("furmony_wishlist")!),
    ).toHaveProperty("5");
  });
});
