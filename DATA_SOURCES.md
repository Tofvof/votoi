# VOTOI vocabulary data sources

## English v1.0.0 release catalog

The local PostgreSQL release check found **20,000 public English headwords and 20,000 distinct normalized headwords**. All 20,000 have Vietnamese meanings and parts of speech. IPA is available for 17,545, with 2,455 missing. Five have source examples and 19,995 have none. Among the dictionary imports, 13,368 headwords have multiple senses. The original five seed records, 10,000 imported records and their IDs were retained. Older counts below describe the earlier 10k release.

The build used the pinned thichhoc dictionary and official word lists documented below. The 9,995 additions require a lowercase headword, a part of speech, pronunciation, and at least one Vietnamese sense with aligned source English text. Selection excludes entries with a sense identical to the headword and prioritizes curriculum-reference headwords, multiple senses and short spellings. These are selection criteria. CEFR assignment independently requires matching lexical evidence. The Vietnamese sense text in this source is machine-generated and unreviewed.

The read-only preview reported 155,139 source records, 82,790 grouped candidate headwords after filtering, 10,000 already imported source keys and 9,995 pending inserts. The release has 44,098 imported Vietnamese sense rows. PostgreSQL found zero duplicate public normalized keys after applying. A second apply found zero pending inserts. Verified CEFR labels cover 6,758 headwords and 7,679 word/POS combinations. The remaining 13,242 headwords have no verified label. Conflicting or missing evidence remains unclassified.

The checksum-pinned release subset is bundled in `backend/data/english/v1.json.gz` (3,450,659 bytes, SHA-256 `112416f8651bd6dc95fe5e7821bc1d42a514c0b2e906b821a846a61d2e7e3dca`). This file is backend import input. Deployments can reproduce the release without downloading raw sources. Keep the attribution and licensing notices with the data. See [data attribution](DATA_ATTRIBUTION.md), [upstream notices](THICHHOC-LICENSE-DATA.txt), and [learner-facing attribution](ATTRIBUTION.txt).

From the backend directory, after migrations and seed:

```sh
npm run db:vocabulary
npm run db:vocabulary -- --apply
npm run db:classify
npm run db:classify -- --apply
```

Both preview commands are read-only. The importer writes additive batches, preserves occupied public keys, and verifies the immutable release file before parsing. The classifier preserves previous assignments and records a release-specific checkpoint. Private vocabulary and learner progress are outside these writes. To reproduce the packaged subset from the exact original file bytes, execute `npx tsx src/scripts/prepare-english-release.ts <entries-directory> <official-wordlist-directory>` from the backend directory. The packager checks the original raw-input fingerprint and 10k manifest before building the expanded subset.

## Selected dictionary source

VOTOI uses the English–Vietnamese data in [thichhoc-dict](https://github.com/thichhoc-org/thichhoc-dict), pinned to commit `4d6e92e8bcf8e3e762410c2b0a9f98fea8e62e5b`. The project has a data-specific `dict-en-vi/LICENSE-DATA` declaring CC BY-SA 4.0; the repository's MIT license covers its code, not the dictionary data. The source's full license and upstream notices are summarized in [DATA_ATTRIBUTION.md](./DATA_ATTRIBUTION.md) and [ATTRIBUTION.txt](./ATTRIBUTION.txt).

The pinned data contains 155,139 entry records and 147,192 unique headwords. Direct inspection found:

- 182,138 Vietnamese sense strings across the records.
- IPA on 90,718 entry records (58.5%); coverage varies by headword.
- An English `senses_en` array on 48,560 records. It is only mapped to a Vietnamese sense when array lengths match; otherwise the source arrays are preserved as unaligned metadata.
- No example-sentence records.
- The project README says the Vietnamese translations are LLM-generated and none have been human-reviewed. The provider/model is not recorded per translation. VOTOI therefore stores `translationProvider` as null and `reviewStatus` as `unreviewed`.

No source frequency values, generated inflections, or example content are imported. Existing English definitions are preserved in sense metadata when alignment is not explicit. Empty IPA, glosses, and examples remain absent rather than being fabricated. The source does not provide verified proficiency levels, so imported levels remain null instead of being labeled Beginner.

## Classification lists

Only list membership from these official word lists is used for classification. Each list's publisher states it is licensed under CC BY-SA 4.0 and permits commercial use; the attribution/share-alike requirements still apply.

| List | Version and official page | Downloaded file rows | SHA-256 |
| --- | --- | ---: | --- |
| New General Service List | [NGSL 1.2](https://www.newgeneralservicelist.com/new-general-service-list) | 2,809 | `2098bab8955a120a9766c6282a51d7d578c6cb0a7d946600d2ffb73ba25a0b44` |
| New General Service List - Graded Reader | [NGSL-GR 1.0](https://www.newgeneralservicelist.com/ngsl-graded-reader) | 5,050 | `5c4f7bb84b5d74d7481d43483b811f1591bd667b86a6131f1566fdf07cade91e` |
| Business Service List | [BSL 1.2](https://www.newgeneralservicelist.com/business-service-list) | 1,744 | `45055265eb4e74c65f5d26edabbc1a0da38c45bbb924cd9bd01fd391b74ff157` |
| TOEIC Service List | [TSL 1.2](https://www.newgeneralservicelist.com/toeic-service-list) | 1,250 | `2259df25a1077b04067ef0c0e9e4c98b46c91e4d539741dfaceba88651ff486d` |
| New Academic Word List | [NAWL 1.2](https://www.newgeneralservicelist.com/new-academic-word-list) | 959 | `c28ef95623d79c08a4060d6d6d51d3331115e75a18ee247caa4cc3ae5506b92e` |

Downloaded file row counts do not always match the publisher's page headline counts (notably NGSL-GR, BSL and NAWL). Classification is based on actual downloaded rows, normalized headword matches, and the pinned dictionary; the row-count differences are documented rather than silently corrected.

Matching unique dictionary headwords:

- General/Everyday: 4,980 across NGSL and NGSL-GR.
- Business/TOEIC: 2,381 across BSL and TSL.
- Academic: 947 from NAWL. This is academic-list membership, not verified IELTS-list membership.
- The union contains 6,127 unique classified headwords. Lists overlap, so membership totals are not additive.

The requested 6,000 General, 2,500 Business/TOEIC, and 1,500 Academic/IELTS primary-category quotas cannot be met from verified list matches. The importer assigns only source-supported classifications and labels all remaining selected records `Unclassified`. It does not infer IELTS membership.

Ranks from the official NGSL, NGSL-GR, BSL, and TSL files are preserved with their source name and URL when available. The downloaded NAWL research list does not include ranks.

## CEFR reference lists

CEFR labels are added only for exact normalized English headword and part-of-speech matches. They are stored at headword/POS scope; a word-list label is not treated as evidence for every individual sense. Conflicting labels, missing POS matches, and unmatched words remain unclassified. No frequency-based CEFR estimates are generated.

| Reference | Coverage and version | Reuse terms | Local file SHA-256 |
| --- | --- | --- | --- |
| [CEFR-J Wordlist](https://www.cefr-j.org/download.html) | Version 1.6; 7,801 headword/POS rows across A1–B2 | Copyright remains with Tono Laboratory at TUFS; its published terms permit research and commercial use with citation. This is a source-specific permission, not a CC license. | `f09c31b46952cd472f061a07ad305affbe4ce2e05ad0577e74c6d14e68e0ab2d` |
| [Octanove Vocabulary Profile C1/C2](https://github.com/openlanguageprofiles/olp-en-cefrj/blob/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/octanove-vocabulary-profile-c1c2-1.0.csv) | Version 1.0; 2,136 headword/POS rows across C1–C2 | CC BY-SA 4.0; retain attribution, identify changes, and distribute adapted data under the same license. | `18c33a407f2f89f7b8de9671c6d45fe3ea0bce45e7d2d7dcaab48d73e0f7b380` |

These source datasets provide word/POS labels, not sense-level labels. The database separately supports sense-level CEFR evidence for future references that genuinely identify a particular sense; the current import does not assign any such labels.

## Professional-domain estimates and learning tags

Professional domains are attached to individual senses only when an aligned English gloss matches a narrow, documented local rule or a conservative exact Vietnamese translation rule matches. For example, the Vietnamese translation `máy chủ` can support an estimated IT/networking label even when the source has no English gloss. Some general-topic evidence also requires a matching CEFR-J category. These assignments are stored as `ESTIMATED`, with the matched field/text, category when used, rule ID, source provenance, and a rule-specificity score explicitly marked as **not a calibrated probability**. Missing or ambiguous evidence produces no assignment. The pipeline does not infer unobserved technical meanings from a headword alone.

Exam and learning tags are a separate dimension from CEFR. They reflect only existing, provenance-bearing membership in the NGSL, NGSL-GR, BSL, TSL, or NAWL lists above. TSL membership is not an official ETS endorsement; NAWL membership does not establish IELTS or TOEFL relevance. IELTS and TOEFL tags are available in the taxonomy but receive no assignments because no authoritative source was selected.

The source files are pinned by version and SHA-256 in the classifier. Updates require an explicit source/version/checksum change and produce a different import manifest; existing classifications are not silently overwritten.

### Business and IT enrichment

The additive professional-domain migration extends the existing taxonomy with requested Business & Office and IT & Technology subdomains. Existing domain IDs and assignments are retained; several existing display names were clarified without changing their slugs. The incremental classifier only inserts new sense/domain pairs, always as `ESTIMATED`, never changes translations, CEFR rows, or an existing primary domain, and records the O*NET source/version/license with each inserted assignment.

O*NET 31.0 was selected as supplementary occupational evidence, not as a sense-labelled vocabulary list. The official files contain 31,821 Software Skills rows and 60,060 Knowledge rows. `software_skills.csv` provides workplace tool examples and categories; `knowledge.csv` gives occupational ratings for broad knowledge elements. The source does not identify English lexical senses, so only a local match to an existing English gloss or a conservative Vietnamese translation can produce an estimate. Ambiguous forms such as weather `cloud`, generic `network`, unrelated `charge`, and non-technical `port` senses remain unclassified by this enrichment.

| O*NET 31.0 file | Rows | SHA-256 |
| --- | ---: | --- |
| `software_skills.csv` | 31,821 | `6aabb96b464288db849580e6510530efff3f80e25dde2bb23f1fc36bb526b016` |
| `knowledge.csv` | 60,060 | `88092e17d16096cdebe292fee4389deb460edda24ae8b4637212c69c71562f55` |

O*NET is licensed under CC BY 4.0, which permits commercial reuse subject to attribution, a license link, and notice of modifications. See [DATA_ATTRIBUTION.md](./DATA_ATTRIBUTION.md) for the required attribution and trademark notice. The files are downloaded locally for the repeatable classifier and are not committed to the repository.

## Applied classification coverage

Measured after applying migrations `20261121120000_vocabulary_classification`, `20261122120000_professional_domain_enrichment`, and `20261122130000_domain_label_refinements`; the initial classifier checkpoint `votoi-vocabulary-classification-v1` and incremental checkpoint `votoi-professional-domain-enrichment-v1` are complete. The initial report is reproducible with `npm run db:classify -- --apply --report-output <path>`; the O*NET enrichment command is documented in the backend package script and requires the pinned O*NET 31.0 CSV files. Both commands are idempotent and only insert missing rows.

- **Catalog:** 10,005 public English headwords, all unique (the imported 10,000 plus five pre-existing public words).
- **CEFR:** 13,027 headword/POS rows; 5,600 `VERIFIED`, 0 `ESTIMATED`, and 7,427 `UNCLASSIFIED`. Verified labels occur on 4,766 headwords; the remaining 5,239 have no verified level. Word/POS counts are A1 885, A2 1,093, B1 1,756, B2 1,432, C1 302, C2 132. There are 58 conflicting word/POS rows (5 within-source only, 52 across-source only, 1 with both); all remain unclassified. One Octanove source row has no POS and is excluded from matching. No sense-level CEFR labels were assigned because neither accepted list identifies the target senses.
- **Professional domains:** 449 of 20,578 senses (estimated) have at least one label; 482 sense/domain assignments, all `ESTIMATED`, and 20,129 senses have no domain label. No domain assignments are marked `VERIFIED`. Overlapping domains mean assignment counts are not additive.
- **Exam/learning tags:** 11,619 source-list assignments. Unique headwords: TOEIC 1,229; Workplace English 1,721; Academic English 947; General Communication 4,978; IELTS 0; TOEFL 0. General Communication assignments can exceed unique headwords because NGSL and NGSL-GR are separate sources.
- **Persistence checks:** 13,027 word/POS CEFR rows, 0 sense-level CEFR rows, 482 sense-domain assignments, and 11,619 exam/learning assignments are present. The O*NET enrichment inserted 70 new rows; 3 candidate pairs already existed and were preserved without overwrite. No classification rows link to private vocabulary. Repeat apply inserted 0 additional rows.

Domain coverage by root (unique classified senses / headwords): General English 94/81; Business & Office 85/72; IT & Technology 6/5; Finance & Accounting 69/64; Marketing & Sales 5/5; HR & Recruitment 0/0; Education & Academic 50/47; Healthcare & Medicine 45/44; Engineering & Industry 4/4; Other Professional Areas 118/115.

IT subdomains (senses/headwords): Programming 1/1; Networking 4/3; Database and SQL 1/1; Systems Administration 2/1; Linux, Windows Server, AWS / Azure, DevOps, CI/CD, Docker and Containers, Kubernetes, Virtualization, Monitoring and Observability, Software Engineering, and the remaining IT subdomains 0/0. Business & Office subdomains: Meetings and Presentations 1/1; Management and Leadership 6/6; Office Administration 2/2; Contracts and Legal 1/1; Office Operations 3/3; Human Resources 4/3; Recruitment 3/3; Finance and Accounting 46/37; Marketing and Sales 1/1; Procurement 2/2; Logistics and Supply Chain 4/3; Business Communication, Negotiation, Project Management, Customer Service, and Business Strategy 0/0. Counts are unique senses/headwords per subdomain, overlap across labels, and describe this source/catalog only—not total professional vocabulary in English. New estimates remain separate from any verified classification; no new verified domain label was added.

## Reproducible offline preview

The importer was run in offline mode against the pinned dictionary and the five files above. Five pre-existing public English headwords (`concession`, `eloquent`, `itinerary`, `negotiate`, and `persuasive`) were reserved from the earlier read-only database check. No database collision query ran during this offline preview; the reservation list was supplied locally and must be rechecked immediately before import.

The resulting deterministic 10,000-headword manifest contains 10,000 unique headwords, Vietnamese translations on all 10,000, IPA on 7,545 (75.45%), no examples, 20,578 Vietnamese sense rows, and 4,769 headwords with multiple senses. Primary categories are 2,379 Business & TOEIC, 388 Academic, 3,357 General & Everyday, and 3,876 Unclassified. Verified memberships in this collision-adjusted selection are 1,721 business-list, 1,229 TOEIC-list, 947 academic-list, and 4,978 general-list headwords; memberships overlap.

- Input SHA-256: `03bcc3990bb3e72434aa8723fbe1fe081bab8936e765898dcb21ccce288d17ac`
- Selected manifest SHA-256: `6f2ab52a97925413e5f8c75e5a24c8088ba637d31d8245a3440a319ce4d60f1d`
- A UTF-8 check of the temporary pilot confirmed 100 unique headwords and 209 non-empty sense rows with provenance fields intact. Representative terms include equity, dividend, portfolio, sponsorship, and inventory. The translations remain machine-generated and unreviewed, as the source discloses. The pilot export and detailed preview report are in the system temporary directory only; they are not committed.

## PostgreSQL import verification

The additive `20261121000000_vocabulary_catalog` migration was applied with the existing migrator connection. The idempotent importer completed all 100 batches. Direct read-only PostgreSQL checks confirmed 10,000 imported public headwords, 10,000 unique normalized headwords, 10,000 headwords with translations, 20,578 non-empty senses, 7,545 headwords with IPA, and zero examples. All sense rows have source/license provenance, `translationProvider = null`, `translationStatus = machine-generated`, and `reviewStatus = unreviewed`.

The database category counts match the preview. The completed checkpoint records the 10,000 target and 20,578 senses. No duplicate public English headwords were found. All five pre-existing public words remained present; the import created no user-owned vocabulary or progress rows. A live API smoke test confirmed registration, dictionary search, learning progress, flashcards, and a quiz attempt against the imported vocabulary; its temporary account and records were removed afterward.

## Source comparison and exclusions

| Source | Strengths observed | License/provenance concerns | Decision |
| --- | --- | --- | --- |
| thichhoc-dict | 100% Vietnamese translation strings by entry; multiple POS and senses; IPA on many entries; explicit data-specific license and upstream notices. | Translations are LLM-generated and unreviewed; translation provider/model is not recorded per entry; no examples. The upstream license is explicit, but the missing model/provider details remain a commercial distribution diligence item. | Selected, with full provenance and unreviewed status preserved. |
| [Skypediacode English-Vietnamese Dictionary](https://github.com/skypediacode/english-vietnamese-dictionary) | Inspected SQLite database had 104,829 unique English headwords, 158,307 definition rows, 175,735 word-definition pairs, IPA and examples. | Although the repository claims CC BY-SA 4.0, its notices describe GPLv2 OVDP corrections and aggregation from GPL and CC BY-SA sources without per-record licensing sufficient to clear every upstream obligation. | Excluded; no records imported. |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords) | Has an English 50k frequency list. | The inspected repository's MIT license covers software, but no separate data license was found for the list; its corpus provenance also needs independent clearance. | Excluded; no ranks or headwords from it are used. |

## Commercial-use and ShareAlike limitation

CC BY-SA 4.0 allows commercial reuse, subject to attribution, indication of changes, ShareAlike for adapted data, and no additional legal or technical restrictions. VOTOI treats the imported dictionary and derived classifications as CC BY-SA 4.0 data. This does not resolve the source's missing per-translation LLM provider/model provenance. A legal review is still prudent before commercial distribution; this document is a source audit, not legal advice.

No Google Translate, Google Cloud Translation, paid dictionary API, paid AI API, translation endpoint, or billing-enabled service was used.

## Mandarin v1.0.0 release catalog

147 Simplified Chinese headwords with Vietnamese glosses, tone-marked Mandarin Pinyin, traditional spelling and HSK 2.0 levels. The catalog has 221 senses, 45 multisense headwords and 43 usage examples, including phrases. For 85 words the traditional and simplified spellings differ. The example script is preserved as published.

Vietnamese Wiktionary contributors supply the glosses and examples under CC BY-SA 4.0, extracted using Wiktextract by Tatu Ylonen and collaborators. Each imported sense records its source page and the SHA-256 of the compressed source. The changes are selection, structured formatting, spelling matching and addition of HSK metadata. Adapted glosses and examples remain under CC BY-SA 4.0. [Kaikki download and extraction notes](https://kaikki.org/viwiktionary/rawdata.html) · [License](https://creativecommons.org/licenses/by-sa/4.0/).

The HSK spelling and level list is the MIT-licensed **Complete HSK Vocabulary**, commit `7ac65bf1a6387d35f1ade478906172a19311c7f9`. Entries must have a unique reading, a legacy HSK level and a usable Vietnamese sense. The list is a limited teaching catalog. [Pinned source](https://github.com/drkameleon/complete-hsk-vocabulary/tree/7ac65bf1a6387d35f1ade478906172a19311c7f9) · [MIT notice](backend/data/mandarin/HSK-LICENSE.txt).

The bundled JSON contains both raw file digests. To regenerate from the matching snapshots, run `python backend/scripts/prepare-mandarin.py <viwiktionary.jsonl.gz> <complete.min.json> backend/data/mandarin/v1.json`. A later source snapshot may produce a different catalog. From backend, run `npm run db:mandarin` for a read-only preview and `npm run db:mandarin -- --apply` to import. It preserves existing public words and user progress and creates the published introductory quiz in the same transaction.
