import { describe, expect, it } from "vitest";
import {
  BRAND_LOGO_MARK,
  BRAND_TITLE,
  BRAND_WORDMARK,
  brandMetadata,
} from "@/lib/brand";

describe("FlexBox brand metadata", () => {
  it("uses the existing mark as favicon and apple touch icon", () => {
    expect(BRAND_LOGO_MARK).toBe("/images/flexbox-logo-mark.png");
    expect(brandMetadata.icons).toMatchObject({
      icon: [{ url: BRAND_LOGO_MARK, type: "image/png" }],
      shortcut: BRAND_LOGO_MARK,
      apple: [{ url: BRAND_LOGO_MARK }],
    });
  });

  it("keeps the FlexBox tab title and Open Graph wordmark", () => {
    expect(brandMetadata.title).toBe(BRAND_TITLE);
    expect(BRAND_TITLE).toContain("FlexBox");
    expect(brandMetadata.openGraph).toMatchObject({
      title: BRAND_TITLE,
      siteName: "FlexBox",
      images: [{ url: BRAND_WORDMARK }],
    });
    expect(BRAND_WORDMARK).toBe("/images/flexbox-wordmark.png");
  });
});
