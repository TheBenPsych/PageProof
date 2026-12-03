# Update PageProof with one double-click (Mac)

`Update-PageProof.command` installs or updates PageProof for whoever runs it, the same way
`Update-PageProof.cmd` does on Windows ([tools/windows](../windows/README.md)). It is on the
[PageProof downloads](https://github.com/happyfuntimeapps/downloads) page inside
**Update-PageProof-Mac.zip** (the zip keeps the file's "can run" mark; a `.command` file
downloaded on its own would not open):
https://github.com/happyfuntimeapps/downloads/raw/main/Update-PageProof-Mac.zip

## First time

1. Download **Update-PageProof-Mac.zip** and double-click it in Downloads. You get
   **Update-PageProof.command**.
2. Move it into **Documents › PageProof** (make that folder if it isn't there yet). Never put it
   inside `Install`.
3. Double-click it. The Mac blocks it the first time, because it isn't from the App Store:
   - **macOS 15 (Sequoia) or newer:** press **Done**, open **Apple menu › System Settings ›
     Privacy & Security**, scroll down to the message about Update-PageProof.command, press
     **Open Anyway**, then type your Mac password.
   - **Older macOS:** right-click (or Control-click) the file, choose **Open**, then **Open** again.
   
   After that, a double-click is enough.
4. If the Mac asks whether **Terminal** may use files in your **Documents** folder, press **Allow**.
5. A Terminal window shows what it does. When it says **Done**, open `chrome://extensions`
   (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick
   **Documents › PageProof › Install** (in that window, Shift+⌘G and `~/Documents/PageProof/Install`
   goes straight there).

## Every update after that

Double-click **Update-PageProof.command**, then press the round arrow (**Reload**) on
PageProof's card in `chrome://extensions` or `edge://extensions`.

**If double-clicking ever won't work:** open the **Terminal** app and paste this, then press
Return: `bash ~/Documents/PageProof/Update-PageProof.command`

## What it does

It downloads `PageProof.zip` from the PageProof downloads page (two addresses, in case one
hiccups), checks it is PageProof, and makes `~/Documents/PageProof/Install` an exact copy of it.
If you already have the newest version it does nothing. If anything goes wrong it stops and
changes nothing. If `Install` holds anything that is not PageProof, it refuses to touch it.
Your saved work is not in `Install`, so it is not touched. It only uses tools built into every
Mac (`curl`, `unzip`, `rsync`), and you can open it in TextEdit to read exactly what it does.
PageProof itself has no self-updater and never will.
