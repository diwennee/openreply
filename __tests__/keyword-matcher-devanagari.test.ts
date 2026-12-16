/**
 * Keyword Matcher: whole-word boundaries in Devanagari (Hindi, Marathi).
 *
 * Vowel signs, anusvara and virama are combining marks, not letters. A word
 * that goes on with one of them has not ended, so a keyword followed by a mark
 * is only part of a longer word.
 */

import { describe, it, expect } from "vitest";
import { matchKeywords } from "../lib/utils/keyword-matcher";

const matches = (comment: string, keyword: string, wholeWord = true) =>
  matchKeywords(comment, [keyword], wholeWord).matched;

describe("matchKeywords: Devanagari whole words", () => {
  it("does not match a keyword that continues with a vowel sign", () => {
    // "book" must not fire on "booking", as in English.
    expect(matches("बुकिंग कैसे करें", "बुक")).toBe(false);
    expect(matches("booking kaise kare", "book")).toBe(false);
  });

  it("does not match a keyword that continues with a virama or anusvara", () => {
    expect(matches("सत्य", "सत")).toBe(false);
    expect(matches("रंग", "र")).toBe(false);
  });

  it("does not match a keyword that starts after a vowel sign", () => {
    expect(matches("फेसबुक", "बुक")).toBe(false);
    expect(matches("कॉपीबुक", "बुक")).toBe(false);
  });

  it("still matches the keyword as a standalone word", () => {
    expect(matches("बुक", "बुक")).toBe(true);
    expect(matches("मुझे बुक करना है", "बुक")).toBe(true);
    expect(matches("बुक!", "बुक")).toBe(true);
    expect(matches("बुक।", "बुक")).toBe(true);
    expect(matches("लिंक भेजो", "लिंक")).toBe(true);
  });

  it("still matches when only the comment types the optional nukta", () => {
    // "चीज" and "चीज़" are two common spellings of the same word.
    expect(matches("वो चीज़ भेजो", "चीज")).toBe(true);
    expect(matches("चीज\u093C", "चीज")).toBe(true);
    expect(matches("चीज़ें भेजो", "चीज")).toBe(false);
  });

  it("leaves partial matching as it was", () => {
    expect(matches("बुकिंग कैसे करें", "बुक", false)).toBe(true);
  });
});
