import type { Page } from "@playwright/test";

export async function setOsColorScheme(
  page: Page,
  colorScheme: "light" | "dark",
) {
  await page.emulateMedia({ colorScheme });
}

export async function setAppTheme(
  page: Page,
  theme: "light" | "dark" | "system",
) {
  await page.addInitScript((value) => {
    localStorage.setItem("theme", value);
  }, theme);
}
