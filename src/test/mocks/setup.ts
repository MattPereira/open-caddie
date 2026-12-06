import { vi } from "vitest";

// Integration files share a worker's module cache (isolate: false), so a mock
// one file declares can't take effect once an earlier file loaded the real
// module. Mocks live here instead, in place before any file runs; tests
// import the handles from src/test/mocks/ to configure and assert on them,
// and the project config resets them before each test.
vi.mock("@vercel/blob", () => import("./blob"));
vi.mock("@/auth", () => import("./auth"));
