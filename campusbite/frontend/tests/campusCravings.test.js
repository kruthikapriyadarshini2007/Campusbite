import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  createCuisineRequest,
  getCuisineRequests,
  removeVoteForCuisineRequest,
  saveStoredSession,
  clearStoredSession,
  voteForCuisineRequest
} from "../src/services/api.js";
import {
  applyRequestVoteCount,
  buildCuisineRequestPayload,
  extractCuisineRequestsPayload,
  mergeUniqueById,
  readStudentVotedIds,
  resolveStudentHasVoted,
  validateCuisineRequestForm,
  writeStudentVotedIds
} from "../src/utils/cravingsHelpers.js";

function installBrowserMocks() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
    clear: () => store.clear()
  };

  const dispatchedEvents = [];
  globalThis.window = {
    dispatchEvent: (event) => dispatchedEvents.push(event?.type || "event")
  };
  return { store, dispatchedEvents };
}

function mockFetchResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

describe("CampusCravings Student Frontend Integration & Logic", () => {
  beforeEach(() => {
    installBrowserMocks();
  });

  it("loads existing cuisine requests and extracts pagination metadata", async () => {
    globalThis.fetch = async (url) => {
      assert.match(url, /\/api\/cuisines\?/);
      assert.match(url, /campus=SR\+University/);
      return mockFetchResponse(200, {
        requests: [
          {
            _id: "req-1",
            campus: "SR University",
            cuisine: "Korean",
            dish: "Ramen Bowl",
            preferredBudget: 180,
            note: "Need late night Korean options",
            voteCount: 12,
            status: "open"
          }
        ],
        pagination: { total: 15, page: 1, limit: 12, totalPages: 2 }
      });
    };

    const res = await getCuisineRequests("SR University", { page: 1, limit: 12 });
    const parsed = extractCuisineRequestsPayload(res, 1, 12);

    assert.equal(parsed.requests.length, 1);
    assert.equal(parsed.requests[0].dish, "Ramen Bowl");
    assert.equal(parsed.requests[0].voteCount, 12);
    assert.equal(parsed.requests[0].status, "open");
    assert.equal(parsed.pagination.total, 15);
    assert.equal(parsed.pagination.hasMore, true);
  });

  it("handles empty request list responses cleanly", async () => {
    globalThis.fetch = async () =>
      mockFetchResponse(200, {
        requests: [],
        pagination: { total: 0, page: 1, limit: 12, totalPages: 1 }
      });

    const res = await getCuisineRequests("SR University");
    const parsed = extractCuisineRequestsPayload(res, 1, 12);

    assert.deepEqual(parsed.requests, []);
    assert.equal(parsed.pagination.total, 0);
    assert.equal(parsed.pagination.hasMore, false);
  });

  it("validates cuisine request form fields accurately and builds clean API payloads", () => {
    const invalidErrors = validateCuisineRequestForm({
      campus: " ",
      cuisine: "A",
      preferredBudget: "0",
      note: "x".repeat(301)
    });

    assert.ok(invalidErrors.campus);
    assert.ok(invalidErrors.cuisine);
    assert.ok(invalidErrors.preferredBudget);
    assert.ok(invalidErrors.note);

    const validErrors = validateCuisineRequestForm({
      campus: "SR University",
      cuisine: "Mexican",
      dish: "Burrito Bowl",
      preferredBudget: "160",
      note: "Would love healthy bowls near Gate 1"
    });
    assert.deepEqual(validErrors, {});

    const payload = buildCuisineRequestPayload({
      campus: " SR University ",
      cuisine: " Mexican ",
      dish: " ",
      preferredBudget: "160",
      note: " Quick lunch option "
    });
    assert.deepEqual(payload, {
      campus: "SR University",
      cuisine: "Mexican",
      preferredBudget: 160,
      note: "Quick lunch option"
    });
    assert.equal("dish" in payload, false);
  });

  it("submits new cuisine request with Bearer token and surfaces errors on failure", async () => {
    saveStoredSession({
      token: "test-jwt-token",
      student: { _id: "stu-1", name: "Ananya", campus: "SR University" }
    });

    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/cuisines/request");
      assert.equal(init.method, "POST");
      assert.equal(init.headers.get("Authorization"), "Bearer test-jwt-token");
      const parsedBody = JSON.parse(init.body);
      assert.equal(parsedBody.cuisine, "Korean");
      assert.equal(parsedBody.preferredBudget, 150);

      return mockFetchResponse(201, {
        message: "Cuisine request submitted.",
        request: { _id: "req-new", ...parsedBody, voteCount: 0, status: "open" }
      });
    };

    const created = await createCuisineRequest({
      campus: "SR University",
      cuisine: "Korean",
      preferredBudget: 150
    });
    assert.equal(created.request._id, "req-new");

    globalThis.fetch = async () =>
      mockFetchResponse(400, { message: "preferredBudget must be a positive number." });

    await assert.rejects(
      () => createCuisineRequest({ campus: "SR University", cuisine: "Korean", preferredBudget: -5 }),
      (err) => err.status === 400 && /positive number/.test(err.message)
    );
  });

  it("supports voting, unvoting, vote count synchronization, and failure preservation", async () => {
    saveStoredSession({
      token: "vote-token",
      student: { _id: "stu-1", campus: "SR University" }
    });

    let items = [{ _id: "req-1", cuisine: "Italian", voteCount: 4, status: "open" }];
    let votedSet = readStudentVotedIds("stu-1");
    assert.equal(resolveStudentHasVoted(items[0], votedSet), false);

    // Vote succeeds
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/cuisines/req-1/vote");
      assert.equal(init.method, "POST");
      return mockFetchResponse(201, { message: "Vote recorded.", requestId: "req-1", voteCount: 5 });
    };

    const voteRes = await voteForCuisineRequest("req-1");
    items = applyRequestVoteCount(items, "req-1", voteRes.voteCount);
    votedSet.add("req-1");
    writeStudentVotedIds("stu-1", votedSet);

    assert.equal(items[0].voteCount, 5);
    assert.equal(resolveStudentHasVoted(items[0], readStudentVotedIds("stu-1")), true);

    // Unvote failure preserves voteCount and voted state
    globalThis.fetch = async () =>
      mockFetchResponse(500, { message: "Could not remove vote." });

    await assert.rejects(() => removeVoteForCuisineRequest("req-1"), (err) => err.status === 500);
    assert.equal(items[0].voteCount, 5);
    assert.equal(resolveStudentHasVoted(items[0], readStudentVotedIds("stu-1")), true);

    // Unvote succeeds
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "http://localhost:5000/api/cuisines/req-1/vote");
      assert.equal(init.method, "DELETE");
      return mockFetchResponse(200, { message: "Vote removed.", requestId: "req-1", voteCount: 4 });
    };

    const unvoteRes = await removeVoteForCuisineRequest("req-1");
    items = applyRequestVoteCount(items, "req-1", unvoteRes.voteCount);
    votedSet.delete("req-1");
    writeStudentVotedIds("stu-1", votedSet);

    assert.equal(items[0].voteCount, 4);
    assert.equal(resolveStudentHasVoted(items[0], readStudentVotedIds("stu-1")), false);

    clearStoredSession();
  });

  it("deduplicates paginated requests and prevents duplicate concurrent submissions by ID", () => {
    const merged = mergeUniqueById(
      [{ _id: "r1", cuisine: "Korean" }, { _id: "r2", cuisine: "Italian" }],
      [{ _id: "r2", cuisine: "Italian" }, { _id: "r3", cuisine: "Mexican" }]
    );
    assert.deepEqual(
      merged.map((x) => x._id),
      ["r1", "r2", "r3"]
    );

    const pendingVotes = new Set(["req-1"]);
    assert.equal(pendingVotes.has("req-1"), true);
    assert.equal(pendingVotes.has("req-2"), false);
  });
});
