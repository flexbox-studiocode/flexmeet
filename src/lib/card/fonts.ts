/**
 * Font loading utility for canvas text rendering.
 * Ensures fonts are loaded before export to avoid rendering differences.
 */
export async function waitForFonts(
  fontFamilies: string[] = ["sans-serif", "serif", "monospace"]
): Promise<void> {
  if (typeof document === "undefined") return;

  const fontPromises = fontFamilies.map((family) => {
    return new Promise<void>((resolve) => {
      const testSpan = document.createElement("span");
      testSpan.style.fontFamily = family;
      testSpan.style.position = "absolute";
      testSpan.style.left = "-9999px";
      testSpan.style.top = "-9999px";
      testSpan.style.fontSize = "100px";
      document.body.appendChild(testSpan);

      const check = setInterval(() => {
        const computed = window.getComputedStyle(testSpan).fontFamily;
        if (computed && computed !== "initial") {
          clearInterval(check);
          document.body.removeChild(testSpan);
          resolve();
        }
      }, 50);

      setTimeout(() => {
        clearInterval(check);
        document.body.removeChild(testSpan);
        resolve();
      }, 2000);
    });
  });

  await Promise.all(fontPromises);
}

export function getFontFallback(family: string): string {
  const fallbacks: Record<string, string> = {
    serif: "Georgia, Times New Roman, serif",
    "sans-serif": "Arial, Helvetica, sans-serif",
    monospace: "Consolas, monospace",
  };

  const lower = family.toLowerCase().trim();
  return fallbacks[lower] || family;
}