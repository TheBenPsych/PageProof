type: fix
title: No more "inline event handler" errors
news: When PageProof reads a website's page to look for your photo, some pages hid click and load code without a space in front of it, and Chrome listed that as an error on the extensions page. Nothing ever ran, but now that code is renamed before the page is read, so the errors are gone.
timeline: No more "inline event handler" errors on the extensions page
feature 9: **Outside pages can never run code.** Every click or load code in a page PageProof reads is renamed first, including code written without a space.
