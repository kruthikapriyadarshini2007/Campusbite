import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { getFoods, getFoodsByBudget, getRestaurants } from "../src/services/foodService.js";
import { mergeUniqueById, resolveLoadMorePage } from "../src/utils/cravingsHelpers.js";
import {
  filterFoods,
  filterRestaurants,
  mergeDiscoveryCuisines,
  resolveBudgetLoadFailure,
  resolveUrlCuisineSelection
} from "../src/utils/foodFilters.js";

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

  it("preserves backend imageUrl, keeps exact verified mappings, and returns null for unmapped dishes", async () => {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        foods: [
          { _id: "f-1", name: "Masala Dosa", cuisine: "South Indian", price: 60, imageUrl: "" },
          { _id: "f-2", name: "Idli Sambar Plate", cuisine: "South Indian", price: 45, imageUrl: "" },
          { _id: "f-3", name: "Veg Hakka Noodles", cuisine: "Chinese", price: 120, imageUrl: "" },
          { _id: "f-4", name: "Masala Dosa", cuisine: "South Indian", price: 65, imageUrl: "https://cdn.example.com/custom-dosa.jpg" },
          { _id: "f-5", name: "Paneer Dum Biryani", cuisine: "Biryani", price: 135, imageUrl: "" },
          { _id: "f-6", name: "Filter Coffee", cuisine: "Beverages", price: 25, imageUrl: "" },
          { _id: "f-7", name: "Grilled Paneer Sandwich", cuisine: "Fast Food", price: 95, imageUrl: "   " }
        ],
        page: 1,
        limit: 100,
        total: 7,
        totalPages: 1
      })
    });

    const res = await getFoods({ page: 1 });
    assert.equal(res.source, "api");
    assert.match(res.items[0].image, /masala-dosa\.jpg/);
    assert.match(res.items[1].image, /idli-sambar\.jpg/);
    assert.match(res.items[2].image, /veg-hakka-noodles\.jpg/);
    assert.equal(res.items[3].image, "https://cdn.example.com/custom-dosa.jpg");
    assert.equal(res.items[4].image, null);
    assert.equal(res.items[5].image, null);
    assert.equal(res.items[6].image, null);
  });

  it("preserves loaded BudgetFinder meals on Load More failure and retries the exact failed page", async () => {
    const requestedPages = [];
    let failPage2Once = true;

    globalThis.fetch = async (url) => {
      const parsedUrl = new URL(url);
      const page = parsedUrl.searchParams.get("page");
      requestedPages.push(page);

      if (page === "2" && failPage2Once) {
        failPage2Once = false;
        return {
          ok: false,
          status: 500,
          json: async () => ({ message: "Temporary database timeout on page 2." })
        };
      }

      if (page === "2") {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            foods: [
              { _id: "b-2", name: "Idli Sambar", cuisine: "South Indian", price: 45, dietaryType: "vegan" },
              { _id: "b-3", name: "Veg Roll", cuisine: "Fast Food", price: 85, dietaryType: "vegetarian" }
            ],
            page: 2,
            limit: 100,
            total: 3,
            totalPages: 2
          })
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          foods: [
            { _id: "b-1", name: "Masala Dosa", cuisine: "South Indian", price: 60, dietaryType: "vegetarian" },
            { _id: "b-2", name: "Idli Sambar", cuisine: "South Indian", price: 45, dietaryType: "vegan" }
          ],
          page: 1,
          limit: 100,
          total: 3,
          totalPages: 2
        })
      };
    };

    const page1 = await getFoodsByBudget({ maxPrice: "150", page: 1 });
    let loadedFoods = page1.items;
    assert.equal(loadedFoods.length, 2);
    assert.equal(page1.pagination.hasMore, true);

    let failureState = null;
    try {
      await getFoodsByBudget({ maxPrice: "150", page: resolveLoadMorePage(page1.pagination, null) });
    } catch (error) {
      failureState = resolveBudgetLoadFailure({ append: true, page: 2, message: error.message });
    }

    assert.equal(failureState.preserveFoods, true);
    assert.equal(failureState.failedLoadMorePage, 2);
    assert.match(failureState.loadMoreError, /page 2/i);
    assert.deepEqual(loadedFoods.map((f) => f._id), ["b-1", "b-2"]);

    const retryPage = resolveLoadMorePage(page1.pagination, failureState.failedLoadMorePage);
    assert.equal(retryPage, 2);

    const page2 = await getFoodsByBudget({ maxPrice: "150", page: retryPage });
    loadedFoods = mergeUniqueById(loadedFoods, page2.items);
    assert.deepEqual(loadedFoods.map((f) => f._id), ["b-1", "b-2", "b-3"]);
    assert.equal(page2.pagination.hasMore, false);
    assert.deepEqual(requestedPages, ["1", "2", "2"]);
  });

  it("preserves URL cuisine params before options load and hides unfiltered results on negative budgets", () => {
    // Valid unlisted or not-yet-loaded URL cuisine is preserved instead of resetting to All
    assert.equal(resolveUrlCuisineSelection("Ethiopian", []), "Ethiopian");
    assert.equal(resolveUrlCuisineSelection("south indian", ["South Indian", "Chinese"]), "South Indian");
    assert.equal(resolveUrlCuisineSelection("", ["South Indian"]), "All");

    const mergedCuisines = mergeDiscoveryCuisines(["South Indian", "Chinese"], "Ethiopian");
    assert.deepEqual(mergedCuisines, ["South Indian", "Chinese", "Ethiopian"]);
    assert.deepEqual(mergeDiscoveryCuisines(mergedCuisines, "ethiopian"), mergedCuisines);

    const sampleFoods = [
      { _id: "f1", name: "Masala Dosa", cuisine: "South Indian", price: 60, dietaryType: "vegetarian", restaurant: { _id: "r1", name: "SRU Canteen" } },
      { _id: "f2", name: "Chicken Rice", cuisine: "Chinese", price: 140, dietaryType: "non-vegetarian", restaurant: { _id: "r2", name: "Spice Hub" } }
    ];
    const sampleRestaurants = [
      { _id: "r1", name: "SRU Canteen", cuisines: ["South Indian"], campus: "SR University" },
      { _id: "r2", name: "Spice Hub", cuisines: ["Chinese"], campus: "SR University" }
    ];

    // Negative or non-numeric budget returns no misleading unfiltered items
    assert.deepEqual(filterFoods(sampleFoods, { maxPrice: "-10" }), []);
    assert.deepEqual(filterRestaurants(sampleRestaurants, sampleFoods, { maxPrice: "-10" }), []);
    assert.deepEqual(filterFoods(sampleFoods, { maxPrice: "abc" }), []);

    // Valid budgets continue filtering normally
    assert.deepEqual(filterFoods(sampleFoods, { maxPrice: "100" }).map((f) => f._id), ["f1"]);
    assert.deepEqual(filterRestaurants(sampleRestaurants, sampleFoods, { maxPrice: "100" }).map((r) => r._id), ["r1"]);
  });
});
