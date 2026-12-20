import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { getFoods, getRestaurants } from "../src/services/foodService.js";
import { mergeUniqueById } from "../src/utils/cravingsHelpers.js";
import { filterFoods, filterRestaurants } from "../src/utils/foodFilters.js";

function installStorageMock() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key)
  };
  globalThis.window = { dispatchEvent: () => {} };
}

describe("Food Discovery Pagination, Deduplication, and Error Handling", () => {
  beforeEach(() => {
    installStorageMock();
  });

  it("returns pagination metadata and loads additional pages without duplicate entries", async () => {
    const requestedUrls = [];
    globalThis.fetch = async (url) => {
      requestedUrls.push(url);
      if (url.includes("page=2")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            foods: [
              { _id: "food-2", name: "Idli Sambar", cuisine: "South Indian", price: 50, dietaryType: "vegan" },
              { _id: "food-3", name: "Hakka Noodles", cuisine: "Chinese", price: 120, dietaryType: "vegetarian" }
            ],
            page: 2,
            limit: 100,
            total: 102,
            totalPages: 2
          })
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          foods: [
            { _id: "food-1", name: "Masala Dosa", cuisine: "South Indian", price: 60, dietaryType: "vegetarian" },
            { _id: "food-2", name: "Idli Sambar", cuisine: "South Indian", price: 50, dietaryType: "vegan" }
          ],
          page: 1,
          limit: 100,
          total: 102,
          totalPages: 2
        })
      };
    };

    const page1 = await getFoods({ page: 1 });
    assert.equal(page1.source, "api");
    assert.equal(page1.pagination.page, 1);
    assert.equal(page1.pagination.total, 102);
    assert.equal(page1.pagination.hasMore, true);

    const page2 = await getFoods({ page: 2 });
    assert.equal(page2.pagination.page, 2);
    assert.equal(page2.pagination.hasMore, false);

    const combinedFoods = mergeUniqueById(page1.items, page2.items);
    assert.deepEqual(
      combinedFoods.map((f) => f._id),
      ["food-1", "food-2", "food-3"]
    );
    assert.equal(requestedUrls.length, 2);
  });

  it("supports restaurant pagination and deduplication", async () => {
    globalThis.fetch = async (url) => ({
      ok: true,
      status: 200,
      json: async () => ({
        restaurants: url.includes("page=2")
          ? [{ _id: "rest-2", name: "Spice Route", cuisines: ["Chinese"], campus: "SR University" }]
          : [{ _id: "rest-1", name: "SRU Canteen", cuisines: ["South Indian"], campus: "SR University" }],
        page: url.includes("page=2") ? 2 : 1,
        limit: 100,
        total: 101,
        totalPages: 2
      })
    });

    const p1 = await getRestaurants({ page: 1 });
    const p2 = await getRestaurants({ page: 2 });
    const merged = mergeUniqueById(p1.items, p2.items);

    assert.equal(p1.pagination.hasMore, true);
    assert.equal(p2.pagination.hasMore, false);
    assert.equal(merged.length, 2);
    assert.equal(
      filterRestaurants(merged, [], { cuisine: "Chinese" }).map((r) => r._id)[0],
      "rest-2"
    );
  });

  it("propagates server 500 errors and rethrows AbortError without falling back to demo data", async () => {
    globalThis.fetch = async () => ({
      ok: false,
      status: 500,
      json: async () => ({ message: "Database failure" })
    });

    await assert.rejects(
      () => getFoods({ page: 1 }),
      (err) => err.status === 500 && err.message === "Database failure"
    );

    const abortErr = new DOMException("Aborted", "AbortError");
    globalThis.fetch = async () => {
      throw abortErr;
    };

    await assert.rejects(
      () => getFoods({ page: 1 }),
      (err) => err.name === "AbortError"
    );
  });

  it("falls back cleanly to demo data with hasMore=false on 404 or network failure", async () => {
    globalThis.fetch = async () => {
      throw new TypeError("Failed to fetch");
    };

    const res = await getFoods({ page: 1 });
    assert.equal(res.source, "demo");
    assert.ok(res.items.length > 0);
    assert.equal(res.pagination.hasMore, false);

    const southVeg = filterFoods(res.items, { cuisine: "South Indian", dietFilter: "vegetarian" });
    assert.ok(southVeg.every((f) => f.cuisine === "South Indian" && f.dietaryType !== "non-vegetarian"));
  });
});
