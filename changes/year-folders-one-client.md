type: fix
title: Year folders straight inside a client folder are one client
news: Some clients keep their years (2023, 2024, 2025…) straight inside their own folder, with no Registered images folder. Ticking those year folders used to list each year as its own client called "2025", "2026". Now every ticked year of one client folder is ONE client, named by that folder (or its client_info.txt). Clients already saved as a year are joined into it by themselves: on/off, priority, approved sites, photos, search history and copies all move over. A whole client folder with no Registered images folder no longer searches its Case Evidence folder. Nothing in Google Drive is changed.
timeline: Ticked year folders join their client; Case Evidence left out
feature 9: **Year folders join their client.** A ticked year folder ("…/Client/2025") is read as part of the client folder above it, and clients saved as "2025" / "2026" are joined into that client.
