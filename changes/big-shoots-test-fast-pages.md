type: fix
title: Big shoots test: "All tests" works and pages stay quick while a test reads its folder
news: While a Big shoots test read its folder, the whole page was redrawn about twice a second, so clicks could get lost and other pages felt slow, and "‹ All tests" did nothing. Now only the progress line and bar change, other pages are never redrawn by the test, and "All tests" and the test links go where they say. The test keeps reading while you use other PageProof pages.
timeline: Big shoots test: All tests link fixed, no redraws while reading
