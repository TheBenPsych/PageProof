type: fix
title: Searching a photo no longer re-reads your whole library each time
news: From the fourth speed check. Each photo search checked its results against every photo in your library ("Found while searching another photo"), and to do that it read every photo again, about 2 seconds of work per photo searched on a library of 100,000 photos. That list is now kept and shared by every search, so it takes about 0.06 seconds. Keep searching with a goal no longer re-counts every photo after each search (once every 10 minutes is enough), and stopping a search no longer reads every saved item, like the whole capture log.
timeline: Photo searches stop re-reading the whole library
feature 9: **Searches stay light on big libraries.** Each photo search uses one shared list of your photos' looks, so it no longer reads your whole library again.
