type: fix
title: Pages that answer "not found" are no longer kept as copies
news: When PageProof reads a website's page to check a match and the page answers "not found" (404) or "gone" (410), the match is now thrown out instead of being kept as a Maybe.
feature 9: **A page that answers "not found" is not a copy.** A 404 or 410 page found during a search is thrown out instead of kept as a Maybe.
