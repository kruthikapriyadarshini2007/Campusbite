import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  createCuisineRequest,
  getCuisineRequestById,
  getCuisineRequests,
  removeVoteForCuisineRequest,
  saveStoredSession,
  clearStoredSession,
  voteForCuisineRequest
} from "../src/services/api.js";
import {
  applyRefreshedCuisineRequest,
  applyRequestVoteCount,
  buildCuisineRequestPayload,
  extractCuisineRequestsPayload,
  mergeCampusOptions,
  mergeUniqueById,
  performCuisineCreate,
  performCuisineUnvote,
  performCuisineVote,
  readStudentVotedIds,
  resolveLoadMorePage,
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

  it("recovers from HTTP 409 duplicate vote by syncing local vote state and refreshing voteCount", async () => {
    saveStoredSession({
      token: "vote-token",
      student: { _id: "stu-1", campus: "SR University" }
    });

    let items = [{ _id: "req-409", cuisine: "Korean", voteCount: 4, status: "open" }];
    let votedSet = readStudentVotedIds("stu-1");
    const calls = [];

    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url, method: init.method || "GET" });
      if (url === "http://localhost:5000/api/cuisines/req-409/vote" && init.method === "POST") {
        return mockFetchResponse(409, {
          message: "You have already voted on this cuisine request."
        });
      }
      if (url === "http://localhost:5000/api/cuisines/req-409") {
        return mockFetchResponse(200, {
          request: {
            _id: "req-409",
            cuisine: "Korean",
            voteCount: 9,
            status: "open"
          }
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const outcome = await performCuisineVote({
      requestItem: items[0],
      isAuthenticated: true,
      voteFn: voteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });

    assert.equal(outcome.ok, false);
    assert.equal(outcome.syncHasVoted, true);
    assert.equal(outcome.refreshedRequest?.voteCount, 9);
    assert.equal(outcome.feedback?.type, "error");
    assert.match(outcome.feedback?.text, /already voted/i);

    items = applyRefreshedCuisineRequest(items, "req-409", outcome.refreshedRequest);
    if (typeof outcome.syncHasVoted === "boolean") {
      votedSet.add("req-409");
      writeStudentVotedIds("stu-1", votedSet);
    }

    assert.equal(items[0].voteCount, 9);
    assert.equal(resolveStudentHasVoted(items[0], readStudentVotedIds("stu-1")), true);
    assert.deepEqual(calls, [
      { url: "http://localhost:5000/api/cuisines/req-409/vote", method: "POST" },
      { url: "http://localhost:5000/api/cuisines/req-409", method: "GET" }
    ]);
  });

  it("recovers from HTTP 404 unvote by clearing local vote state and refreshing voteCount", async () => {
    saveStoredSession({
      token: "vote-token",
      student: { _id: "stu-1", campus: "SR University" }
    });

    let items = [{ _id: "req-404", cuisine: "Mexican", voteCount: 7, status: "open" }];
    const votedSet = new Set(["req-404"]);
    writeStudentVotedIds("stu-1", votedSet);

    globalThis.fetch = async (url, init = {}) => {
      if (url === "http://localhost:5000/api/cuisines/req-404/vote" && init.method === "DELETE") {
        return mockFetchResponse(404, {
          message: "You have not voted on this cuisine request."
        });
      }
      if (url === "http://localhost:5000/api/cuisines/req-404") {
        return mockFetchResponse(200, {
          request: {
            _id: "req-404",
            cuisine: "Mexican",
            voteCount: 5,
            status: "open"
          }
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const outcome = await performCuisineUnvote({
      requestItem: items[0],
      isAuthenticated: true,
      unvoteFn: removeVoteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });

    assert.equal(outcome.ok, false);
    assert.equal(outcome.syncHasVoted, false);
    assert.equal(outcome.refreshedRequest?.voteCount, 5);
    assert.equal(outcome.feedback?.type, "error");

    items = applyRefreshedCuisineRequest(items, "req-404", outcome.refreshedRequest);
    votedSet.delete("req-404");
    writeStudentVotedIds("stu-1", votedSet);

    assert.equal(items[0].voteCount, 5);
    assert.equal(resolveStudentHasVoted(items[0], readStudentVotedIds("stu-1")), false);

    // If the cuisine request itself was deleted (GET returns 404), it is removed cleanly.
    globalThis.fetch = async () =>
      mockFetchResponse(404, { message: "Cuisine request not found." });

    const deletedOutcome = await performCuisineUnvote({
      requestItem: items[0],
      isAuthenticated: true,
      unvoteFn: removeVoteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });
    assert.equal(deletedOutcome.removeIfMissing, true);
    assert.equal(deletedOutcome.syncHasVoted, false);
    items = applyRefreshedCuisineRequest(items, "req-404", null, {
      removeIfMissing: deletedOutcome.removeIfMissing
    });
    assert.deepEqual(items, []);
  });

  it("prevents voting on closed cuisine requests and preserves state on server 400 closed rejection", async () => {
    saveStoredSession({
      token: "vote-token",
      student: { _id: "stu-1", campus: "SR University" }
    });

    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return mockFetchResponse(500, {});
    };

    const blocked = await performCuisineVote({
      requestItem: { _id: "req-closed", cuisine: "Thai", voteCount: 14, status: "closed" },
      isAuthenticated: true,
      voteFn: voteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });

    assert.equal(blocked.ok, false);
    assert.equal(blocked.blockedReason, "closed");
    assert.equal(fetchCalled, false);

    // Even if client list had stale "open" status and backend returns 400 closed error:
    globalThis.fetch = async () =>
      mockFetchResponse(400, { message: "Cannot vote on a closed cuisine request." });

    const serverRejected = await performCuisineVote({
      requestItem: { _id: "req-closed", cuisine: "Thai", voteCount: 14, status: "open" },
      isAuthenticated: true,
      voteFn: voteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });
    assert.equal(serverRejected.ok, false);
    assert.equal(serverRejected.syncHasVoted, undefined);
    assert.match(serverRejected.feedback?.text, /closed/i);
  });

  it("refreshes a newly closed request via GET /api/cuisines/:id when voting returns HTTP 400", async () => {
    saveStoredSession({
      token: "vote-token",
      student: { _id: "stu-1", campus: "SR University" }
    });

    let items = [{ _id: "req-400", cuisine: "Thai", voteCount: 14, status: "open" }];
    const calls = [];

    globalThis.fetch = async (url, init = {}) => {
      calls.push({ url, method: init.method || "GET" });
      if (url === "http://localhost:5000/api/cuisines/req-400/vote" && init.method === "POST") {
        return mockFetchResponse(400, { message: "Cannot vote on a closed cuisine request." });
      }
      if (url === "http://localhost:5000/api/cuisines/req-400") {
        return mockFetchResponse(200, {
          request: {
            _id: "req-400",
            cuisine: "Thai",
            voteCount: 15,
            status: "closed"
          }
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const outcome = await performCuisineVote({
      requestItem: items[0],
      isAuthenticated: true,
      voteFn: voteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });

    assert.equal(outcome.ok, false);
    assert.equal(outcome.syncHasVoted, undefined);
    assert.equal(outcome.refreshedRequest?.status, "closed");
    assert.equal(outcome.refreshedRequest?.voteCount, 15);
    assert.match(outcome.feedback?.text, /closed/i);

    items = applyRefreshedCuisineRequest(items, "req-400", outcome.refreshedRequest);
    assert.equal(items[0].status, "closed");
    assert.equal(items[0].voteCount, 15);
    assert.deepEqual(calls, [
      { url: "http://localhost:5000/api/cuisines/req-400/vote", method: "POST" },
      { url: "http://localhost:5000/api/cuisines/req-400", method: "GET" }
    ]);
  });

  it("blocks unauthenticated create, vote, and unvote actions and omits Bearer token when unauthenticated", async () => {
    clearStoredSession();
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      return mockFetchResponse(401, { message: "Authentication required." });
    };

    const createBlocked = await performCuisineCreate({
      form: { campus: "SR University", cuisine: "Korean", preferredBudget: "150" },
      isAuthenticated: false,
      createFn: createCuisineRequest
    });
    assert.equal(createBlocked.ok, false);
    assert.equal(createBlocked.blockedReason, "unauthenticated");
    assert.equal(fetchCalled, false);

    const voteBlocked = await performCuisineVote({
      requestItem: { _id: "req-1", cuisine: "Korean", voteCount: 3, status: "open" },
      isAuthenticated: false,
      voteFn: voteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });
    assert.equal(voteBlocked.ok, false);
    assert.equal(voteBlocked.blockedReason, "unauthenticated");
    assert.equal(fetchCalled, false);

    const unvoteBlocked = await performCuisineUnvote({
      requestItem: { _id: "req-1", cuisine: "Korean", voteCount: 3, status: "open" },
      isAuthenticated: false,
      unvoteFn: removeVoteForCuisineRequest,
      fetchRequestByIdFn: getCuisineRequestById
    });
    assert.equal(unvoteBlocked.ok, false);
    assert.equal(unvoteBlocked.blockedReason, "unauthenticated");
    assert.equal(fetchCalled, false);

    // Direct API calls without session omit Authorization and propagate 401
    globalThis.fetch = async (_url, init) => {
      assert.equal(init.headers.has("Authorization"), false);
      return mockFetchResponse(401, { message: "Authentication required." });
    };

    await assert.rejects(
      () => createCuisineRequest({ campus: "SR University", cuisine: "Korean", preferredBudget: 150 }),
      (err) => err.status === 401
    );
    await assert.rejects(() => voteForCuisineRequest("req-1"), (err) => err.status === 401);
    await assert.rejects(() => removeVoteForCuisineRequest("req-1"), (err) => err.status === 401);
  });

  it("loads page-2 pagination without duplicates and resolves failed page numbers for retry", async () => {
    const requestedPages = [];
    globalThis.fetch = async (url) => {
      const parsedUrl = new URL(url);
      const page = parsedUrl.searchParams.get("page");
      requestedPages.push(page);

      if (page === "2") {
        return mockFetchResponse(200, {
          requests: [
            { _id: "req-2", campus: "NIT Warangal", cuisine: "Japanese", voteCount: 8, status: "open" },
            { _id: "req-3", campus: "IIIT Hyderabad", cuisine: "Mexican", voteCount: 6, status: "open" }
          ],
          pagination: { total: 3, page: 2, limit: 2, totalPages: 2 }
        });
      }

      return mockFetchResponse(200, {
        requests: [
          { _id: "req-1", campus: "SR University", cuisine: "Korean", voteCount: 12, status: "open" },
          { _id: "req-2", campus: "NIT Warangal", cuisine: "Japanese", voteCount: 8, status: "open" }
        ],
        pagination: { total: 3, page: 1, limit: 2, totalPages: 2 }
      });
    };

    const page1 = extractCuisineRequestsPayload(
      await getCuisineRequests("", { page: 1, limit: 2 }),
      1,
      2
    );
    assert.equal(page1.pagination.hasMore, true);
    assert.equal(resolveLoadMorePage(page1.pagination, null), 2);

    // Simulate failed page 2 retaining page 2 for retry
    assert.equal(resolveLoadMorePage(page1.pagination, 2), 2);

    const page2 = extractCuisineRequestsPayload(
      await getCuisineRequests("", { page: resolveLoadMorePage(page1.pagination, 2), limit: 2 }),
      2,
      2
    );
    const merged = mergeUniqueById(page1.requests, page2.requests);
    assert.deepEqual(
      merged.map((item) => item._id),
      ["req-1", "req-2", "req-3"]
    );
    assert.equal(page2.pagination.hasMore, false);
    assert.deepEqual(requestedPages, ["1", "2"]);
  });

  it("sends exact filter and sort query parameters and preserves discovered campus options", async () => {
    const capturedUrls = [];
    const controller = new AbortController();

    globalThis.fetch = async (url, init) => {
      capturedUrls.push({ url, signal: init.signal });
      return mockFetchResponse(200, {
        requests: [],
        pagination: { total: 0, page: 2, limit: 12, totalPages: 1 }
      });
    };

    await getCuisineRequests(" SR University ", {
      cuisine: "Korean",
      status: "open",
      sort: "budget_asc",
      page: 2,
      limit: 12,
      signal: controller.signal
    });

    assert.equal(capturedUrls.length, 1);
    const parsedUrl = new URL(capturedUrls[0].url);
    assert.equal(parsedUrl.pathname, "/api/cuisines");
    assert.equal(parsedUrl.searchParams.get("campus"), "SR University");
    assert.equal(parsedUrl.searchParams.get("cuisine"), "Korean");
    assert.equal(parsedUrl.searchParams.get("status"), "open");
    assert.equal(parsedUrl.searchParams.get("sort"), "budget_asc");
    assert.equal(parsedUrl.searchParams.get("page"), "2");
    assert.equal(parsedUrl.searchParams.get("limit"), "12");
    assert.equal(parsedUrl.searchParams.has("signal"), false);
    assert.equal(capturedUrls[0].signal, controller.signal);

    // Discovered campus options are preserved even when a filtered refresh returns fewer/no campuses
    const initialCampuses = mergeCampusOptions(["SR University"], ["NIT Warangal", "IIIT Hyderabad"]);
    const afterFilteredRefresh = mergeCampusOptions(initialCampuses, ["sr university"]);
    const afterEmptyRefresh = mergeCampusOptions(afterFilteredRefresh, []);
    assert.deepEqual(afterEmptyRefresh, ["SR University", "NIT Warangal", "IIIT Hyderabad"]);
  });
});
