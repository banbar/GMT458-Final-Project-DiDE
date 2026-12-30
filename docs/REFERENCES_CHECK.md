# Reference metadata checks

Checked on 31 December 2026. Bibliographic content and Scopus linkage are separate checks.
The subscriber-only Scopus interface was not accessed and no citation-count claim is made.

Two works have a matching DOI plus Scopus EID in the author's public ORCID metadata, with
`source-name` explicitly `Scopus - Elsevier`:

| Reference | DOI | Scopus EID | Public primary metadata |
| --- | --- | --- | --- |
| Mair & Ruete (2016), recording effort across taxa | `10.1371/journal.pone.0147796` | `2-s2.0-84958225519` | [ORCID work 43788704](https://pub.orcid.org/v3.0/0000-0002-7419-7200/work/43788704) |
| Mair et al. (2017), evaluating citizen-science forecasts | `10.1002/ece3.2601` | `2-s2.0-85007358868` | [ORCID work 43788703](https://pub.orcid.org/v3.0/0000-0002-7419-7200/work/43788703) |

The exact selected work summaries are saved in [source records](REFERENCE_SOURCE_RECORDS.json).
Metadata was read from the [ORCID public works API](https://pub.orcid.org/v3.0/0000-0002-7419-7200/works)
with `Accept: application/json`. Each corresponding work summary contains the DOI, EID, title,
journal/year and the Scopus source. This is stronger than assuming that an article is indexed
because its journal is indexed, but is not a claim of checking the current subscription interface.

Scopus record links from that metadata:

- https://www.scopus.com/inward/record.url?eid=2-s2.0-84958225519&partnerID=MN8TOARS
- https://www.scopus.com/inward/record.url?eid=2-s2.0-85007358868&partnerID=MN8TOARS

## Why these studies support the design

Mair & Ruete examine uneven volunteer recording effort. BlindSpot's explicit topic/time observation
record helps distinguish no recorded effort from a reported negative observation. It does not
estimate the study's ignorance score or reproduce its statistical model.

Mair et al. evaluate citizen-science forecasts against an independent systematic-data model.
This motivates the distinction between a submitted observation and an independently validated claim.
BlindSpot performs input validation; it does not independently verify field conditions or perform
their ecological forecasting. Bibliography: *Ecology and Evolution* 7(1), 368–378 (2017), online
publication in December 2016; the issue/citation year used here is 2017.

Primary bibliographic/abstract checks:

- https://research.slu.se/en/publications/explaining-spatial-variation-in-the-recording-effort-of-citizen-s/
- https://pubmed.ncbi.nlm.nih.gov/28070299/
- https://eprints.ncl.ac.uk/233414
- https://api.crossref.org/works/10.1002/ece3.2601 (publisher-deposited abstract/bibliography)

Some browser retrievals of the institutional/PubMed pages were unavailable or presented a browser
check. The deposited Crossref abstract was read successfully; no access check was bypassed.

Padilla-Pozo et al. (2024), DOI `10.1038/s41598-024-73416-6`, remains an additional reference about
participation-related sampling bias. Its publisher/author metadata was checked, but the ORCID entries
examined for this paper were author-asserted and did not provide a Scopus EID. It is therefore **not**
counted as one of the two independently identified Scopus-source records above.

- https://www.nature.com/articles/s41598-024-73416-6
- https://apadillapozo.com/published/

These studies motivate transparent observation effort and validation limits, not a conclusion
that a colored urban cell is clean, safe, surveyed in full or representative of all residents.
