# Vocabulary data attribution and license

## Required end-user attribution

The English–Vietnamese dictionary data is adapted by selecting a release subset of headwords, preserving and structuring its senses, and adding independently sourced classification metadata. Keep the following notice visible to users and include [ATTRIBUTION.txt](./ATTRIBUTION.txt) with releases:

> Dữ liệu từ điển: Từ điển Anh–Việt thichhoc.com (thichhoc-dict),  
> giấy phép CC BY-SA 4.0.  
> https://github.com/thichhoc-org/thichhoc-dict  
> Nguồn gốc: WordNet 3.1 (Princeton), CMUdict (CMU), Wiktionary.  
> [Đã chỉnh sửa dữ liệu.]

The upstream data-specific license requires attribution in a user-readable location, a notice that the data was modified, preservation of upstream notices, and distribution of adapted dictionary data under CC BY-SA 4.0. Do not apply additional restrictions that prevent reuse permitted by that license. The pinned checkout did not contain a separate `ATTRIBUTION.txt`, so VOTOI's [ATTRIBUTION.txt](./ATTRIBUTION.txt) enumerates the complete source list from the upstream license. The upstream `LICENSE-DATA` is retained verbatim in [THICHHOC-LICENSE-DATA.txt](./THICHHOC-LICENSE-DATA.txt).

## Upstream notices

- **thichhoc-dict dictionary data** — CC BY-SA 4.0, pinned to commit `4d6e92e8bcf8e3e762410c2b0a9f98fea8e62e5b`: <https://github.com/thichhoc-org/thichhoc-dict/tree/4d6e92e8bcf8e3e762410c2b0a9f98fea8e62e5b/dict-en-vi>.
- **Princeton WordNet 3.1** — WordNet License (BSD-style attribution): “WordNet 3.1 Copyright 2011 The Trustees of Princeton University. All rights reserved.” <https://wordnet.princeton.edu/>.
- **CMUdict** — Carnegie Mellon University, BSD 2-Clause; retain the copyright, conditions, and disclaimer: <https://github.com/cmusphinx/cmudict>.
- **Wiktionary EN** — CC BY-SA; this is the upstream ShareAlike source identified by thichhoc-dict: <https://www.wiktionary.org/>.

The upstream license also lists three components beyond the attribution block:

- **wordfreq** — used upstream for frequency tiers; its repository license describes MIT-licensed code and aggregated open sources, but the inspected notice does not establish a separate license for frequency data. VOTOI omits the source frequency tiers and uses only ranks from the separately licensed official NGSL/NGSL-GR/BSL/TSL lists.
- **LemmInflect** — used upstream to generate inflections; its code is MIT-licensed. VOTOI does not import generated forms.
- **Hunspell en_US** — used upstream as a validation-only wordlist, described as tri-licensed LGPL/MPL/BSD. VOTOI does not redistribute or use the wordlist.

These are disclosed to preserve the upstream source list; the associated fields and wordlist are not included in VOTOI's imported dataset. This does not resolve any upstream data-license ambiguity for wordfreq outside the fields VOTOI excludes.

## Upstream data-provenance restriction

The source `LICENSE-DATA` explicitly says not to use commercial dictionary or MDX content in the data or generation pipeline, including paraphrases or LLM prompts, while permitting benchmark-only comparison. VOTOI used the pinned thichhoc dataset and the separately licensed wordlists only; it did not use commercial dictionaries, MDX files, benchmark content, or any translation/AI endpoint.

The category-list attributions are:

- New General Service List by Browne, Culligan, and Phillips, CC BY-SA 4.0: <https://www.newgeneralservicelist.com/new-general-service-list>.
- New General Service List - Graded Reader by Browne and Culligan, CC BY-SA 4.0: <https://www.newgeneralservicelist.com/ngsl-graded-reader>.
- Business Service List by Browne and Culligan, CC BY-SA 4.0: <https://www.newgeneralservicelist.com/business-service-list>.
- TOEIC Service List by Browne and Culligan, CC BY-SA 4.0: <https://www.newgeneralservicelist.com/toeic-service-list>.
- New Academic Word List by Browne, Culligan, and Phillips, CC BY-SA 4.0: <https://www.newgeneralservicelist.com/new-academic-word-list>.

## CEFR classification source notices

- **CEFR-J Wordlist 1.6** — Tono Laboratory, Tokyo University of Foreign Studies (TUFS): <https://www.cefr-j.org/download.html>. The published terms permit research and commercial use with citation; this is not a Creative Commons license, and copyright remains with its publisher. Cite the CEFR-J project and its published wordlist when redistributing derived labels.
- **Octanove Vocabulary Profile C1/C2 1.0** — Open Language Profiles, pinned to commit `d4e45b75b38f27b30dfc5c44d8c571aec7e7092f`: <https://github.com/openlanguageprofiles/olp-en-cefrj/blob/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/octanove-vocabulary-profile-c1c2-1.0.csv>. Licensed under CC BY-SA 4.0. Attribute the source, link the license, identify modifications, and keep adapted Octanove-derived data under CC BY-SA 4.0.

CEFR-J labels are matched on exact normalized headword and part of speech; Octanove labels are handled the same way. Conflicts are retained as evidence but left unclassified. The list labels are not treated as sense-level classifications. Local professional-domain rule matches based on aligned English glosses or conservative Vietnamese-translation evidence are estimates, not source-verified subject labels; their matched field/text, rule evidence, and dictionary/list provenance are retained on each sense. Exam tags represent source-list membership only. In particular, TOEIC Service List membership is not an ETS endorsement, and NAWL membership is not IELTS or TOEFL evidence.

## Professional-domain enrichment source

The incremental business and IT taxonomy enrichment uses selected terminology categories and occupational context from the official [O*NET 31.0 Database](https://www.onetcenter.org/database.html), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribute the O*NET 31.0 Database and the U.S. Department of Labor, Employment and Training Administration, link the license, and identify modifications. The O*NET name is a trademark and must be used as an adjective; the U.S. Department of Labor has not approved or endorsed VOTOI's changes.

O*NET 31.0's `software_skills.csv` lists workplace software examples and categories; `knowledge.csv` records occupational ratings for broad knowledge elements. Neither file assigns dictionary headwords or lexical senses to meanings. VOTOI uses these files only as occupational-context support combined with a matched dictionary sense gloss or translation. Every resulting domain row remains `ESTIMATED`; no result is reported as an O*NET-verified sense label.

The [Kaikki/Wiktextract raw English extraction](https://kaikki.org/dictionary/rawdata.html) was evaluated but not used for this enrichment. The published compressed raw file is about 2.9 GB and derives from the 2026-10-01 English Wiktionary dump; the extraction page reports an extraction date of 2026-10-30. Wiktextract's MIT license covers extractor code, not Wiktionary content. Wiktionary's copyright page describes entries as dual-licensed CC BY-SA 4.0/GFDL and is itself marked outdated/draft, so attribution, ShareAlike, and GFDL compliance would need separate review before redistributing extracted text. No Wiktionary raw dump or Kaikki post-processed data was imported for this enrichment.

## Translation and field provenance

The source README describes the Vietnamese translations as LLM-generated and unreviewed. It does not identify a provider/model for each translation. VOTOI stores `translationProvider = null`, `translationStatus = machine-generated`, and `reviewStatus = unreviewed`; no provider is inferred. Examples are not present in the selected dataset and are not generated.

## Distribution obligations

Redistributed copies of the thichhoc-derived dictionary data and Octanove-derived classifications must retain their applicable attribution, identify changes, and use CC BY-SA 4.0 for the adapted data. CEFR-J-derived labels remain subject to the separate CEFR-J citation permission and copyright; do not describe them as CC BY-SA. Other listed NGSL-family sources have their own CC BY-SA 4.0 obligations. These data obligations do not by themselves change the license of independent application code. Preserve source and per-sense provenance in database exports and application distributions.

## Mandarin

Vietnamese Wiktionary contributors, CC BY-SA 4.0, via Kaikki/Wiktextract. VOTOI selected and formatted definitions and examples. Complete HSK Vocabulary, copyright 2026 Yanis Zafirópulos, MIT. See [Mandarin sources and license notices](DATA_SOURCES.md#mandarin-v100-release-catalog).
