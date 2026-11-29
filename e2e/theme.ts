import type { Page } from "@playwright/test";

// Both take effect on the next navigation, so call them before page.goto.

export async function setOsColorScheme(
  page: Page,
  colorScheme: "light" | "dark",
) {
  await page.emulateMedia({ colorScheme });
}

// next-themes reads its choice from localStorage["theme"] before hydration.
export async function setAppTheme(
  page: Page,
  theme: "light" | "dark" | "system",
) {
  await page.addInitScript((value) => {
    localStorage.setItem("theme", value);
  }, theme);
}
