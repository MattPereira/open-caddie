import { vi } from "vitest";

// The only place integration tests mock modules: see src/test/README.md.
vi.mock("@vercel/blob", () => import("./blob"));
vi.mock("@/auth", () => import("./auth"));
