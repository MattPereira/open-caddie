import { vi } from "vitest";

vi.mock("@vercel/blob", () => import("./blob"));
vi.mock("@/auth", () => import("./auth"));
