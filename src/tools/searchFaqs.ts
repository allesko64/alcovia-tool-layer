import { canSeeInternal } from "../access";
import { searchFaqs as findFaqs } from "../faqSearch";
import { toFaqView } from "../views";
import { defineTool } from "./define";
import { searchFaqsArgs } from "./schemas";

export const searchFaqs = defineTool({
  name: "search_faqs",
  schema: searchFaqsArgs,
  handler: ({ store, caller }, args) => {
    // Internal FAQs are for coaches only (D7). The query text can never change this.
    const results = findFaqs(store.data.faqs, args.query, { includeInternal: canSeeInternal(caller) });
    return { results: results.map(toFaqView) };
  },
});
