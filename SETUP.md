# Set up Thumbnail Studio

About 5 minutes, once. You need a Windows computer or a Mac, and a Google account. No terminal, no files to edit.

## 1. Install Node.js

Go to [nodejs.org](https://nodejs.org), download the **LTS** version and install it (keep the default options).

## 2. Download the studio

On this page on GitHub, click the green **Code** button, then **Download ZIP**. Unzip it somewhere easy to find, like
your Desktop:

- **Windows:** right-click the ZIP, choose **Properties**, tick **Unblock** at the bottom and press **OK**. Then
  right-click the ZIP again and choose **Extract All**. (Unblocking first stops Windows asking "The publisher could not
  be verified" every time you start the studio.)
- **Mac:** double-click the ZIP.

## 3. Start it

Open the unzipped folder (`roblox-thumbnail-studio-main`) and double-click:

- **Windows:** `Start-Windows`
- **Mac:** `Start-Mac`

The studio opens in your browser. Keep the small black window open while you use it: closing it stops the studio.

The first time, your computer checks with you, because the file came from the internet:

- **Windows:** if it says "The publisher could not be verified", untick **Always ask before opening this file** and
  click **Run**. (If you see "Windows protected your PC" instead, click **More info**, then **Run anyway**.)
- **Mac:** if it says Apple can't check the file, open **System Settings**, then **Privacy & Security**, scroll down
  and click **Open Anyway**. On an older Mac, right-click `Start-Mac` and choose **Open** instead.

The start files are short and plain: open one in Notepad or TextEdit to read exactly what it does. They don't install
or download anything; they only start the studio on your computer.

## 4. Paste your Gemini key

1. In the studio, click **get one here** (above the Gemini key box) and sign in with your Google account.
2. Click **Create API key** and copy the key.
3. Turn on billing for it (the free tier can't make pictures). Each picture costs about 6 cents.
4. Paste the key into the **Gemini key** box and press **Save**.

The key is saved in the `.env` file in the studio folder, on your computer only, and is only ever sent to Google. Keep
it secret: never share it or post it anywhere.

## 5. Make a thumbnail

Type your idea (for example "escape the lava flood"), pick a style and press **Make it**. Your pictures are also saved
in the `output` folder.

## Next time

Double-click `Start-Windows` or `Start-Mac` again.

## If something goes wrong

- **The black window says the studio needs Node.js:** install it (step 1). If you just did, restart your computer and
  double-click the start file again.
- **The page says it can't reach the studio:** the black window was closed. Double-click the start file again.
- **Pictures fail with a billing or quota error:** billing isn't on for your key yet (step 4).
- **You'd rather use a terminal:** open one in the studio folder and run `npm start`.

Optional backup: an OpenAI key from [platform.openai.com](https://platform.openai.com/api-keys), pasted into the
**OpenAI key** box under **AI settings**. Gemini still does the work; OpenAI takes over if there's no Gemini key, and it
adds a free safety check of every picture. More in the [README](README.md).
