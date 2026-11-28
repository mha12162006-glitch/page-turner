import { describe, expect, it, vi } from "vitest";
import {
  anilistIdOrNull,
  reviewSaveErrorMessage,
  reviewUpdatePayload,
  saveErrorMessage,
  seriesWritePayload,
  SERIES_WRITE_FIELDS
} from "./seriesRow";

describe("series write payload", () => {
  it("sends valid defaults for a WEBTOON pick with no AniList id", () => {
    const row = seriesWritePayload(
      {
        title: "Don't Enter the House Pool",
        format: "Webtoon",
        anilist_id: null,
        chapter: 0,
        genres: ["Horror"],
        tags: [],
        warnings: "",
        _source_id: "7580",
        _ageRating: "",
        year: 2026
      },
      "11111111-1111-1111-1111-111111111111",
      { position: 4 }
    );

    expect(row.user_id).toBe("11111111-1111-1111-1111-111111111111");
    expect(row.anilist_id).toBe(null);
    expect(row.chapter).toBe(0);
    expect(row.status).toBe("want");
    expect(row.format).toBe("Webtoon");
    expect(row.title).toBe("Don't Enter the House Pool");
    expect(row.genres).toEqual(["Horror"]);
    expect(row).not.toHaveProperty("_source_id");
    expect(row).not.toHaveProperty("year");
    expect(Object.keys(row).every((key) => SERIES_WRITE_FIELDS.includes(key))).toBe(true);
  });

  it("normalizes bad ids and numeric fields instead of sending them raw", () => {
    expect(anilistIdOrNull("")).toBe(null);
    expect(anilistIdOrNull("0")).toBe(null);
    expect(anilistIdOrNull(0)).toBe(null);
    expect(anilistIdOrNull("42")).toBe(42);

    const row = seriesWritePayload(
      {
        title: "City of Light",
        format: "Unknown format",
        status: "not-a-status",
        anilist_id: "",
        chapter: "",
        total_chapters: "0",
        excitement: 99,
        rating: 12
      },
      "u1"
    );
    expect(row.format).toBe("Manhwa");
    expect(row.status).toBe("want");
    expect(row.anilist_id).toBe(null);
    expect(row.chapter).toBe(0);
    expect(row.total_chapters).toBe(null);
    expect(row.excitement).toBe(5);
    expect(row.rating).toBe(null);
  });

  it("writes only the review column when a review is auto-saved", () => {
    expect(reviewUpdatePayload("  Great story  ")).toEqual({
      review: "Great story"
    });
    expect(reviewUpdatePayload("   ")).toEqual({ review: null });
    expect(Object.keys(reviewUpdatePayload("x"))).toEqual(["review"]);
  });

  it("shows the exact Supabase message for a rejected review write", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = { message: "check constraint review_length" };
    expect(reviewSaveErrorMessage(error)).toBe(
      "Save error: check constraint review_length"
    );
    expect(errorSpy).toHaveBeenCalledWith("Supabase save error:", error);
    errorSpy.mockRestore();
  });

  it("logs the database error and includes its message in the toast", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const message = saveErrorMessage({ message: "permission denied for table series" });
    expect(errorSpy).toHaveBeenCalledWith("Supabase save error:", {
      message: "permission denied for table series"
    });
    expect(message).toBe("Save error: permission denied for table series");
    errorSpy.mockRestore();
  });

  it("normalizes a manual add with no optional fields", () => {
    const row = seriesWritePayload({ title: "Manual entry" }, "user-uuid");
    expect(row).toMatchObject({
      user_id: "user-uuid",
      title: "Manual entry",
      format: "Manhwa",
      genres: [],
      media: [],
      tags: [],
      warnings: "",
      status: "want",
      excitement: 0,
      priority: false,
      position: 0,
      anilist_id: null,
      chapter: 0,
      total_chapters: null,
      rating: null,
      is_hidden: false
    });
    expect(Object.values(row)).not.toContain(undefined);
    expect(Object.values(row)).not.toContain(NaN);
  });

  it("normalizes an edit payload without leaking row ids or joined fields", () => {
    const row = seriesWritePayload(
      {
        id: "series-uuid",
        user_id: "old-user",
        created_at: "2020-01-01T00:00:00.000Z",
        updated_at: "2020-01-01T00:00:00.000Z",
        title: "Edited title",
        status: "done",
        chapter: 42,
        total_chapters: 100,
        review: "Great",
        synopsis: "New synopsis",
        genres: ["Action", "  Fantasy  ", ""],
        tags: ["Regression"],
        warnings: "Violence, Gore / Torture",
        note: "private footnote",
        footnotes: "joined",
        recommendations: [],
        _source: "AniList",
        _source_id: "123"
      },
      "user-uuid"
    );

    expect(row.status).toBe("done");
    expect(row.chapter).toBe(42);
    expect(row.total_chapters).toBe(100);
    expect(row.review).toBe("Great");
    expect(row.synopsis).toBe("New synopsis");
    expect(row.genres).toEqual(["Action", "Fantasy"]);
    expect(row.tags).toEqual(["Regression"]);
    expect(row.warnings).toBe("Violence, Gore / Torture");
    expect(row).not.toHaveProperty("id");
    expect(row).not.toHaveProperty("created_at");
    expect(row).not.toHaveProperty("updated_at");
    expect(row).not.toHaveProperty("note");
    expect(row).not.toHaveProperty("footnotes");
    expect(row).not.toHaveProperty("recommendations");
    expect(row).not.toHaveProperty("_source");
    expect(row).not.toHaveProperty("_source_id");
  });

  it("treats a cleared rating as null instead of zero", () => {
    expect(seriesWritePayload({ title: "Blank rating", rating: "" }, "u1").rating).toBe(null);
    expect(seriesWritePayload({ title: "Null rating", rating: null }, "u1").rating).toBe(null);
    expect(seriesWritePayload({ title: "Zero rating", rating: 0 }, "u1").rating).toBe(0);
  });

  it("drops joined, UI-only and unknown fields from the write payload", () => {
    const row = seriesWritePayload(
      {
        title: "Only real columns",
        source: "TikTok",
        footnotes: "not a series column",
        recommendations: [{ id: 1 }],
        _source_id: "7580",
        _detail_url: "https://example.com",
        _webtoon_type: "canvas",
        _ageRating: "18+",
        note: "private footnote",
        updated_at: "2000-01-01T00:00:00.000Z",
        somethingElse: true
      },
      "11111111-1111-1111-1111-111111111111"
    );

    expect(row.source).toBe("TikTok");
    expect(row).not.toHaveProperty("footnotes");
    expect(row).not.toHaveProperty("recommendations");
    expect(row).not.toHaveProperty("_source_id");
    expect(row).not.toHaveProperty("_detail_url");
    expect(row).not.toHaveProperty("_webtoon_type");
    expect(row).not.toHaveProperty("_ageRating");
    expect(row).not.toHaveProperty("note");
    expect(row).not.toHaveProperty("updated_at");
    expect(row).not.toHaveProperty("somethingElse");
    expect(Object.keys(row).every((key) => SERIES_WRITE_FIELDS.includes(key))).toBe(true);
  });
});
