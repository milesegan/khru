// Apply the stored scheme before the browser paints the page.
try {
  const storedScheme = localStorage.getItem("color-scheme");
  const colorScheme = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  );
  const themeColor = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (colorScheme && themeColor) {
    if (storedScheme === "light" || storedScheme === "dark") {
      colorScheme.content = storedScheme;
      themeColor.content = storedScheme === "light" ? "#f3f4f6" : "#0b0c10";
    } else if (storedScheme === "system") {
      colorScheme.content = "light dark";
      themeColor.content = window.matchMedia("(prefers-color-scheme: dark)")
        .matches
        ? "#0b0c10"
        : "#f3f4f6";
    }
  }
} catch {
  // Keep the default dark theme if storage is unavailable.
}
