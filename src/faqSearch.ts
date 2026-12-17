import type { Faq } from "./data/types";

/**
 * FAQ search by words. Deliberately strict: a FAQ is returned only if it matches
 * most of what was asked. A loosely related answer is a wrong answer shown as right.
 */

const MAX_RESULTS = 5;
/** A FAQ must contain at least this share of the query's meaningful words (in its question or answer). */
const REQUIRED_SHARE_NUM = 3;
const REQUIRED_SHARE_DEN = 5; // 60%

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "am", "do", "does", "did",
  "i", "we", "you", "my", "me", "our", "your", "it", "its", "of", "to", "in", "on", "at",
  "for", "and", "or", "how", "what", "when", "where", "who", "why", "which", "can", "could",
  "should", "would", "will", "if", "there", "this", "that", "about", "please", "tell", "with",
  "by", "from", "as", "any", "all", "have", "has", "get",
]);

/** Very light word-ending trimming so "rescheduled", "rescheduling" and "reschedule" match. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 3 && w.endsWith("ed")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("es")) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 0);
}

function stemmedSet(text: string): Set<string> {
  return new Set(words(text).map(stem));
}

/** The meaningful words of a query, stemmed and without repeats. */
export function queryTerms(query: string): string[] {
  const terms = words(query)
    .filter((w) => !STOP_WORDS.has(w))
    .map(stem);
  return [...new Set(terms)];
}

function sameQuestionKey(question: string): string {
  return words(question).join(" ");
}

/** When the same question appears twice, only the most recently updated version is kept. */
function newestPerQuestion(faqs: Faq[]): Faq[] {
  const newest = new Map<string, Faq>();
  for (const faq of faqs) {
    const key = sameQuestionKey(faq.question);
    const current = newest.get(key);
    if (current === undefined || faq.updated_at > current.updated_at) newest.set(key, faq);
  }
  return [...newest.values()];
}

export function searchFaqs(faqs: Faq[], query: string, options: { includeInternal: boolean }): Faq[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const required = Math.ceil((terms.length * REQUIRED_SHARE_NUM) / REQUIRED_SHARE_DEN);

  // Order matters: hide internal FAQs first, so they can never win a "newest version" contest either.
  const allowed = faqs.filter((faq) => faq.audience === "all" || options.includeInternal);

  const scored = newestPerQuestion(allowed).flatMap((faq) => {
    const inQuestion = stemmedSet(faq.question);
    const inAnswer = stemmedSet(faq.answer);
    let matched = 0;
    let score = 0;
    for (const term of terms) {
      if (inQuestion.has(term)) {
        matched += 1;
        score += 2; // a match in the question counts double
      } else if (inAnswer.has(term)) {
        matched += 1;
        score += 1;
      }
    }
    return matched >= required ? [{ faq, score }] : [];
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (a.faq.updated_at < b.faq.updated_at ? 1 : a.faq.updated_at > b.faq.updated_at ? -1 : 0) ||
      a.faq.faq_id.localeCompare(b.faq.faq_id),
  );
  return scored.slice(0, MAX_RESULTS).map((entry) => entry.faq);
}
